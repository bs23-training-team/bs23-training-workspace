import {
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { SupabaseStorageService } from './supabase-storage.service.js';
import { CourseService, lessonFilePath } from './course.service.js';
import { YoutubeService } from './youtube.service.js';
import { isSafeUrl } from './url-address.js';

/** How many generations one PM may start in an hour. Per API instance, in memory. */
const GENERATIONS_PER_PM_PER_HOUR = 3;
/** How long the rate limit window lasts. */
const GENERATION_WINDOW_MS = 60 * 60 * 1000;
/** How many redirects a reference link may follow. */
const MAX_REDIRECTS = 3;
/** How long a reference link may take to answer. */
const REACHABLE_TIMEOUT_MS = 5000;

/** The generations that are running right now, per workspace and title. */
const runningGenerations = new Set<string>();
/** The generations one PM started in the current window: PM id -> timestamps. */
const generationTimestamps = new Map<string, number[]>();

@Injectable()
export class AiCourseService {
  private client?: OpenAI;
  private readonly logger = new Logger(AiCourseService.name);

  private readonly model: string;
  private readonly dev: boolean;

  constructor(
    private readonly config: ConfigService,
    private readonly storageService: SupabaseStorageService,
    private readonly courseService: CourseService,
    private readonly youtube: YoutubeService,
  ) {
    this.model = this.config.get<string>('AI_MODEL') ?? 'openai/gpt-4o-mini';
    this.dev = this.config.get('AI_DEV_SMALL') === 'true';
  }

  /** The client is created on first use, so the API still starts without the key. */
  private get openai(): OpenAI {
    if (!this.client) {
      const apiKey = this.config.get<string>('OPENROUTER_API_KEY');
      if (!apiKey) {
        throw new ServiceUnavailableException('AI provider is not configured.');
      }
      this.client = new OpenAI({
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey,
      });
    }
    return this.client;
  }

  /** Asks for a short JSON answer (the outline). */
  private async askJson(prompt: string, maxTokens: number): Promise<unknown> {
    const res = await this.openai.chat.completions.create({
      model: this.model,
      messages: [{ role: 'user', content: prompt }],
      // response_format: { type: 'json_object' },
      max_tokens: maxTokens,
      reasoning: { effort: 'low', exclude: true },
    } as never);

    const choice = res.choices[0];
    if (choice?.finish_reason === 'length') {
      throw new InternalServerErrorException(
        'AI output truncated (token limit)',
      );
    }

    const raw = choice?.message?.content ?? '';
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
    try {
      return JSON.parse(cleaned) as unknown;
    } catch {
      throw new InternalServerErrorException('AI returned invalid JSON');
    }
  }

  /** Asks for a lesson: not JSON, plain markdown. */
  private async askMarkdown(prompt: string): Promise<string> {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    let lastInfo = '';

    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await this.openai.chat.completions.create({
          model: this.model,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 3000,
          reasoning: { effort: 'low', exclude: true },
        } as never);

        const choice = res.choices?.[0];
        const raw = (choice?.message?.content ?? '').trim();
        lastInfo = `finish_reason=${choice?.finish_reason}, len=${raw.length}`;

        // Less than 200 characters is nearly empty, so try again.
        if (raw.length >= 200) {
          let md = raw.replace(/^```(?:markdown|md)?\n([\s\S]*?)\n```$/i, '$1');
          if ((md.match(/^```/gm) ?? []).length % 2 === 1) md += '\n```';
          return md;
        }
        this.logger.warn(`Empty lesson (attempt ${attempt + 1}): ${lastInfo}`);
      } catch (e: unknown) {
        lastInfo = `error ${messageOf(e)}`;
        this.logger.warn(
          `askMarkdown failed (attempt ${attempt + 1}): ${lastInfo}`,
        );
      }
      await sleep(3000 * (attempt + 1)); // 3s, 6s, 9s
    }

    throw new InternalServerErrorException(
      `AI returned empty lesson (${lastInfo})`,
    );
  }

  /** Turns the ```lang ... ``` blocks of a lesson into [{ lang, code }]. */
  private extractCodeExamples(md: string): { lang: string; code: string }[] {
    const out: { lang: string; code: string }[] = [];
    const re = /```(\w+)?\n([\s\S]*?)```/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(md)) !== null) {
      if (m[2].trim()) out.push({ lang: m[1] ?? 'text', code: m[2].trim() });
    }
    return out;
  }

  /**
   * Checks that a reference link really exists.
   *
   * The link comes from the model, so it is untrusted: only https, no
   * credentials, and a host that does not resolve to a private address. Every
   * redirect target is checked again.
   */
  private async isReachable(url: string): Promise<boolean> {
    let current = url;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const safe = await isSafeUrl(current, resolveAddresses);
      if (!safe) return false;

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), REACHABLE_TIMEOUT_MS);
      try {
        const res = await fetch(current, {
          method: 'HEAD',
          signal: ctrl.signal,
          redirect: 'manual',
        });

        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location');
          if (!location) return false;
          current = new URL(location, current).toString();
          continue;
        }

        // 403 and 429 mean the site blocks the request, but the page exists.
        return (
          res.ok ||
          res.status === 403 ||
          res.status === 405 ||
          res.status === 429
        );
      } catch {
        return false;
      } finally {
        clearTimeout(timer);
      }
    }

    return false;
  }

  /** Searches the web for real references: [{ source, url }]. */
  private async findReferences(
    courseTitle: string,
    moduleTitle: string,
    lessonTitle: string,
  ): Promise<{ source: string; url: string }[]> {
    if (this.config.get('AI_SKIP_REFERENCES') === 'true') return [];
    try {
      const res = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: 'user',
            content: `Find official documentation or reputable tutorials for the lesson "${lessonTitle}" (module: "${moduleTitle}", course: "${courseTitle}"). Briefly list the best sources.`,
          },
        ],
        max_tokens: 500,
        plugins: [{ id: 'web', max_results: 5 }],
      } as never);

      const annotations = res.choices?.[0]?.message?.annotations ?? [];

      // Drop the duplicate URLs.
      const seen = new Set<string>();
      const candidates = annotations
        .filter(
          (
            a: unknown,
          ): a is {
            type: string;
            url_citation?: { url?: string; title?: string };
          } =>
            typeof a === 'object' &&
            a !== null &&
            (a as { type?: unknown }).type === 'url_citation' &&
            !!(a as { url_citation?: { url?: string } }).url_citation?.url,
        )
        .map((a) => ({
          source: String(
            a.url_citation?.title ||
              new URL(a.url_citation?.url as string).hostname,
          ),
          url: String(a.url_citation?.url),
        }))
        .filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true)));

      // Check that the link is reachable, then keep at most 3.
      const checked = await Promise.all(
        candidates.map(async (r) =>
          (await this.isReachable(r.url)) ? r : null,
        ),
      );
      return checked
        .filter((r): r is { source: string; url: string } => r !== null)
        .slice(0, 3);
    } catch (e: unknown) {
      // Without references the course is still built.
      this.logger.warn(
        `References failed for "${lessonTitle}": ${messageOf(e)}`,
      );
      return [];
    }
  }

  /**
   * Writes a whole course with the AI and saves it.
   *
   * Only one generation of the same title runs at a time in a workspace, and a
   * PM may start a few generations an hour. Both limits live in the memory of
   * this instance, so they are per instance.
   */
  async generateAndSaveCourse(
    workspaceId: string,
    courseTitle: string,
    pmId?: string,
  ) {
    const title = courseTitle.trim();
    const key = `${workspaceId}::${title.toLowerCase()}`;

    this.assertWithinRateLimit(pmId);

    if (runningGenerations.has(key)) {
      throw new ConflictException('This course is already being generated.');
    }
    runningGenerations.add(key);

    try {
      // Return the existing course if it is already there.
      const existing = await this.courseService.findByTitle(workspaceId, title);
      if (existing) return this.courseService.findOne(workspaceId, existing.id);

      const nMod = this.dev ? 2 : 5;
      const nLes = this.dev ? 2 : 4;

      // STEP 1: outline (module + lesson titles)
      const outline = (await this.askJson(
        `Create a course outline for "${title}".
Return ONLY JSON in this exact structure:
{"description":"string","targetSkills":["string"],
 "modules":[{"title":"string","description":"string","lessons":["lesson title"]}]}
Use ${nMod} modules, each with ${nLes} lessons. Order them from beginner to advanced like a learning roadmap.`,
        2000,
      )) as {
        description?: string;
        targetSkills?: string[];
        modules?: OutlineModule[];
      };

      if (!Array.isArray(outline?.modules) || outline.modules.length === 0) {
        throw new InternalServerErrorException(
          `AI returned no modules. Keys: ${Object.keys(outline ?? {}).join(', ')}`,
        );
      }

      const base = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const uniqueSlug = `${base}-${Date.now().toString().slice(-4)}`;

      // The course id is generated on the server, before anything is saved,
      // so the lesson files of two workspaces can never overwrite each other.
      const courseId = randomUUID();

      // STEP 2: the content and the references of each lesson
      // The modules are built one by one, the lessons of a module in
      // sequence (rate limit safe).
      const modules: {
        title: string;
        description: string;
        order: number;
        videos: string[];
        lessons: {
          id: string;
          title: string;
          order: number;
          filePath: string;
          codeExamples: { lang: string; code: string }[];
          references: { source: string; url: string }[];
        }[];
      }[] = [];

      for (const [modIdx, mod] of outline.modules.entries()) {
        const lessons: {
          id: string;
          title: string;
          order: number;
          filePath: string;
          codeExamples: { lang: string; code: string }[];
          references: { source: string; url: string }[];
        }[] = [];

        for (const [lessonIdx, lessonTitle] of (mod.lessons ?? []).entries()) {
          if (this.dev) await new Promise((r) => setTimeout(r, 2000));
          const markdown = await this.askMarkdown(
            `Write a documentation-style lesson in Markdown.
Course: "${title}" | Module: "${mod.title}" | Lesson: "${lessonTitle}"

STRICT LENGTH RULE: the whole lesson must be 600-700 words total, code included. Never exceed 700 words.

Use exactly these sections, in this order:
# ${lessonTitle}
## Overview (2-3 sentences)
## Theory (short, clear explanation of the key concepts)
## Why It Matters in Real Projects (3-4 sentences)
## Step-by-Step Guide (4-5 short steps with ### headings)
## Practical Example (ONE code example only, max 15 lines, in a fenced code block)
## Summary (3 bullet points)

Rules: at most 2 code blocks in the whole lesson, each under 15 lines. Do not add extra sections.
Return only the Markdown.`,
          );
          const references = await this.findReferences(
            title,
            mod.title,
            lessonTitle,
          );

          const lessonId = randomUUID();
          const filePath = lessonFilePath(workspaceId, courseId, lessonId);

          await this.storageService.uploadLessonMarkdown(filePath, markdown);

          lessons.push({
            id: lessonId,
            title: lessonTitle,
            order: lessonIdx + 1,
            filePath,
            codeExamples: this.extractCodeExamples(markdown),
            references,
          });
        }

        let picks = await this.youtube.findBestVideos(
          `${mod.title} ${title} tutorial`,
          4,
        );

        if (picks.length < 4) {
          const more = await this.youtube.findBestVideos(
            `${title} tutorial`,
            4,
          );
          const have = new Set(picks.map((p) => p.videoId));
          picks = [...picks, ...more.filter((m) => !have.has(m.videoId))].slice(
            0,
            4,
          );
        }

        const videos = picks.map((v) => v.videoUrl);

        modules.push({
          title: mod.title,
          description: mod.description ?? '',
          order: modIdx + 1,
          videos,
          lessons,
        });
      }

      return await this.courseService.createCourse(workspaceId, {
        courseId,
        title,
        slug: uniqueSlug,
        description: outline.description ?? '',
        targetSkills: outline.targetSkills ?? [],
        modules,
      });
    } finally {
      runningGenerations.delete(key);
    }
  }

  /** Refuses a PM that started too many generations in the current window. */
  private assertWithinRateLimit(pmId: string | undefined): void {
    if (!pmId) return;

    const now = Date.now();
    const windowStart = now - GENERATION_WINDOW_MS;
    const stamps = (generationTimestamps.get(pmId) ?? []).filter(
      (at) => at > windowStart,
    );

    if (stamps.length >= GENERATIONS_PER_PM_PER_HOUR) {
      throw new HttpException(
        'Too many courses generated in the last hour. Try again later.',
        429,
      );
    }

    stamps.push(now);
    generationTimestamps.set(pmId, stamps);
  }
}

/** One module of the outline the AI returns. */
type OutlineModule = {
  title: string;
  description?: string;
  lessons?: string[];
};

/** Every address a hostname resolves to. */
async function resolveAddresses(hostname: string): Promise<string[]> {
  const result = await lookup(hostname, { all: true });
  return result.map((entry) => entry.address);
}

/** The message of an unknown error, for the log line. */
function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
