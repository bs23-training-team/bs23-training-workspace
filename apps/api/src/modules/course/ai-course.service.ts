import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { SupabaseStorageService } from './supabase-storage.service.js';
import { CourseService } from './course.service.js';
import { YoutubeService } from './youtube.service.js';

@Injectable()
export class AiCourseService {
  private client?: OpenAI;
  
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

    // Prothom use e toiri hoy, tai key chara-o app start hoy
  private get openai(): OpenAI {
    this.client ??= new OpenAI({
      baseURL: 'https://openrouter.ai/api/v1',
      apiKey: this.config.getOrThrow<string>('OPENROUTER_API_KEY'),
    });
    return this.client;
  }

  // Chhoto JSON response (outline) er jonno
  private async askJson(prompt: string, maxTokens: number) {
    const res = await this.openai.chat.completions.create({
      model: this.model,
      messages: [{ role: 'user', content: prompt }],
      // response_format: { type: 'json_object' },
      max_tokens: maxTokens,
      reasoning: { effort: 'low', exclude: true },
    }as any);

    const choice = res.choices[0];
    if (choice?.finish_reason === 'length') {
      throw new InternalServerErrorException('AI output truncated (token limit)');
    }

    const raw = choice?.message?.content ?? '';
const cleaned = raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
try {
  return JSON.parse(cleaned);
} catch {
  throw new InternalServerErrorException('AI returned invalid JSON');
}
  }

  // Lesson content: JSON na, plain markdown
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
      } as any);

      const choice = res.choices?.[0];
      const raw = (choice?.message?.content ?? '').trim();
      lastInfo = `finish_reason=${choice?.finish_reason}, len=${raw.length}`;

      // ২০০ অক্ষরের কম = প্রায় খালি, আবার চেষ্টা
      if (raw.length >= 200) {
        let md = raw.replace(/^```(?:markdown|md)?\n([\s\S]*?)\n```$/i, '$1');
        if ((md.match(/^```/gm) ?? []).length % 2 === 1) md += '\n```';
        return md;
      }
      console.warn(`Empty lesson (attempt ${attempt + 1}): ${lastInfo}`);
    } catch (e: any) {
      lastInfo = `error ${e?.status ?? ''} ${e?.message}`;
      console.warn(`askMarkdown failed (attempt ${attempt + 1}): ${lastInfo}`);
    }
    await sleep(3000 * (attempt + 1)); // 3s, 6s, 9s
  }

  throw new InternalServerErrorException(`AI returned empty lesson (${lastInfo})`);
}

  // Markdown er ```lang ... ``` block theke [{ lang, code }] banay
  private extractCodeExamples(md: string) {
    const out: { lang: string; code: string }[] = [];
    const re = /```(\w+)?\n([\s\S]*?)```/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(md)) !== null) {
      if (m[2].trim()) out.push({ lang: m[1] ?? 'text', code: m[2].trim() });
    }
    return out;
  }

  // URL ta sotti reachable kina check kore
  private async isReachable(url: string): Promise<boolean> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(url, {
        method: 'GET',
        signal: ctrl.signal,
        redirect: 'follow',
      });
      // 403/429 mane site bot block kortese, kintu page ashole ache
      return res.ok || res.status === 403 || res.status === 429;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  // Web search kore real reference ane: [{ source, url }]
  private async findReferences(
    courseTitle: string,
    moduleTitle: string,
    lessonTitle: string,
  ): Promise<{ source: string; url: string }[]> {
    if (this.config.get('AI_SKIP_REFERENCES') === 'true') return [];
    try {
      const res: any = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: 'user',
            content: `Find official documentation or reputable tutorials for the lesson "${lessonTitle}" (module: "${moduleTitle}", course: "${courseTitle}"). Briefly list the best sources.`,
          },
        ],
        max_tokens: 500,
        plugins: [{ id: 'web', max_results: 5 }],
      } as any);

      const annotations: any[] = res.choices?.[0]?.message?.annotations ?? [];

      // duplicate URL bad dao
      const seen = new Set<string>();
      const candidates = annotations
        .filter((a) => a?.type === 'url_citation' && a.url_citation?.url)
        .map((a) => ({
          source: String(
            a.url_citation.title || new URL(a.url_citation.url).hostname,
          ),
          url: String(a.url_citation.url),
        }))
        .filter((r) => (seen.has(r.url) ? false : (seen.add(r.url), true)));

      // reachable check, tarpor max 3 ta
      const checked = await Promise.all(
        candidates.map(async (r) => ((await this.isReachable(r.url)) ? r : null)),
      );
      return checked
        .filter((r): r is { source: string; url: string } => r !== null)
        .slice(0, 3);
    } catch (e: any) {
      // reference na paleo course toiri atkabe na
      console.warn(`References failed for "${lessonTitle}": ${e?.message}`);
      return [];
    }
  }

  async generateAndSaveCourse(workspaceId: string, courseTitle: string) {
    //returing existing course if suggested course exist
    const existing = await this.courseService.findByTitle(workspaceId,courseTitle);
  if (existing) return this.courseService.findOne(existing.id);
  const nMod = this.dev ? 2 : 5;
const nLes = this.dev ? 2 : 4;


    // STEP 1: Outline (module + lesson title)
    const outline = await this.askJson(
      `Create a course outline for "${courseTitle}".
Return ONLY JSON in this exact structure:
{"description":"string","targetSkills":["string"],
 "modules":[{"title":"string","description":"string","lessons":["lesson title"]}]}
Use ${nMod} modules, each with ${nLes} lessons. Order them from beginner to advanced like a learning roadmap.`,
      2000,
    );

    if (!Array.isArray(outline.modules) || outline.modules.length === 0) {
      throw new InternalServerErrorException(
        `AI returned no modules. Keys: ${Object.keys(outline).join(', ')}`,
      );
    }

    const base = courseTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const uniqueSlug = `${base}-${Date.now().toString().slice(-4)}`;

    // STEP 2: each lesson content + references generate
    // Module gulo ek ek kore, ek module er lesson gulo parallel (rate limit safe)
    const modules: any[] = [];

    for (const [modIdx, mod] of outline.modules.entries()) {
//       const lessons = await Promise.all(
//         (mod.lessons ?? []).map(async (lessonTitle: string, lessonIdx: number) => {
//           // markdown ar references ek sathe parallel e ane
//           const [markdown, references] = await Promise.all([
//             this.askMarkdown(
//               `Write a detailed documentation-style lesson in Markdown.
// Course: "${courseTitle}" | Module: "${mod.title}" | Lesson: "${lessonTitle}"
// Include: clear theory, why it is used in real projects, a step-by-step guide with headings (#, ##, ###), and practical code examples in fenced code blocks.
// Return only the Markdown.`,
//             ),
//             this.findReferences(courseTitle, mod.title, lessonTitle),
//           ]);

//           const filePath = await this.storageService.uploadLessonMarkdown(
//             `${uniqueSlug}/mod-${modIdx + 1}-lesson-${lessonIdx + 1}.md`,
//             markdown,
//           );

//           return {
//             workspaceId,
//             title: lessonTitle,
//             order: lessonIdx + 1,
//             filePath,
//             codeExamples: this.extractCodeExamples(markdown),
//             references, // real, verified link
//           };
//         }),
//       );

const lessons: any[] = [];

for (const [lessonIdx, lessonTitle] of (mod.lessons ?? []).entries()) {
  if (this.dev) await new Promise((r) => setTimeout(r, 2000));
  const markdown = await this.askMarkdown(
    `Write a documentation-style lesson in Markdown.
Course: "${courseTitle}" | Module: "${mod.title}" | Lesson: "${lessonTitle}"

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
  const references = await this.findReferences(courseTitle, mod.title, lessonTitle);

  const filePath = await this.storageService.uploadLessonMarkdown(
    `${uniqueSlug}/mod-${modIdx + 1}-lesson-${lessonIdx + 1}.md`,
    markdown,
  );

  lessons.push({
    workspaceId,
    title: lessonTitle,
    order: lessonIdx + 1,
    filePath,
    codeExamples: this.extractCodeExamples(markdown),
    references,
  });
}

let picks = await this.youtube.findBestVideos(
  `${mod.title} ${courseTitle} tutorial`,
  4,
);

if (picks.length < 4) {
  const more = await this.youtube.findBestVideos(`${courseTitle} tutorial`, 4);
  const have = new Set(picks.map((p) => p.videoId));
  picks = [...picks, ...more.filter((m) => !have.has(m.videoId))].slice(0, 4);
}

const videos = picks.map((v) => v.videoUrl);

      modules.push({
        workspaceId,
        title: mod.title,
        description: mod.description ?? '',
        order: modIdx + 1,
        lessons,
        videos,
      });
    }

    return await this.courseService.createCourse({
      workspaceId,
      title: courseTitle,
      slug: uniqueSlug,
      description: outline.description ?? '',
      targetSkills: outline.targetSkills ?? [],
      modules,
    });
  }
}