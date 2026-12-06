import { BadGatewayException, HttpException, HttpStatus, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type AiAssessmentPeriod,
  AI_ASSESSMENT_LIMITS,
  MCQ_OPTION_COUNT,
  type AiAssessmentGap,
  type AiAssessmentLessonStep,
  type AiAssessmentQuestion,
  type AiAssessmentQuestionsResponse,
  type AiAssessmentReport,
  type AiAssessmentReportRequest,
  type AiAssessmentSetup,
  type AiAssessmentStart,
  type AiUseLikelihood,
} from '@bs23/contracts';
import { assessmentOpenRouterKey } from '../assessment/assessment-openrouter-config.js';
import { openRouterJson } from '../assessment/openrouter.js';
import { RateLimitStore } from '../identity/rate-limit.js';
import { AiAssessmentEvidenceService } from './ai-assessment-evidence.service.js';
import { AI_USE_DISCLAIMER, AI_USE_PROTECTIONS, combineLikelihood, measureAiUse } from './ai-use-signals.js';
import { questionsPrompt, reportPrompt } from './ai-assessment.prompts.js';

const QUESTION_TYPES = ['MCQ', 'THEORY', 'PSEUDOCODE', 'HANDS_ON', 'CASE_STUDY', 'FDE', 'DEEP_DOMAIN'] as const;
const READY_SCORE = 70;
/** How many question sets one PM may ask the AI for in a minute. Per API instance, in memory (same store the Skill Assessment uses). */
const QUESTION_SETS_PER_PM_PER_MINUTE = 5;
const QUESTION_SET_WINDOW_MS = 60_000;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strings = (v: unknown, n: number, max: number) =>
  Array.isArray(v) ? v.map((x) => str(x, max)).filter((x) => x !== '').slice(0, n) : [];

/** When the AI gives no time for a question: minutes by type. */
const DEFAULT_MINUTES: Record<string, number> = { MCQ: 1, THEORY: 4, PSEUDOCODE: 6, HANDS_ON: 8, CASE_STUDY: 8, FDE: 8, DEEP_DOMAIN: 6 };

/**
 * How many questions to ask: a weekly assessment is shorter than a monthly one, and the more the user did in the period
 * (sprint tasks plus courses), the more questions: one more for every three items. Weekly 3 to 8, monthly 6 to 15.
 */
export function questionCount(period: AiAssessmentPeriod, workItems: number): number {
  const base = period === 'WEEKLY' ? 3 : 6;
  const max = period === 'WEEKLY' ? 8 : 15;
  return Math.min(max, base + Math.floor(Math.max(0, workItems) / 3));
}

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * PM AI Assessment. Writes questions and a post-assessment report with the same OpenRouter call the Skill Assessment uses.
 * It keeps nothing: the web page holds the session and sends it back for the report.
 */
@Injectable()
export class AiAssessmentService {
  private readonly logger = new Logger(AiAssessmentService.name);
  private readonly questionRequests = new RateLimitStore();

  constructor(
    private readonly config: ConfigService,
    private readonly evidence: AiAssessmentEvidenceService,
  ) {}

  /** Reads the user's work of the last week or month, then asks the AI for questions on it. */
  async createQuestionsForUser(pm: { pmId: string; workspaceId: string }, start: AiAssessmentStart): Promise<AiAssessmentQuestionsResponse> {
    const key = this.key();
    if (!this.questionRequests.hit(JSON.stringify([pm.workspaceId, pm.pmId]), QUESTION_SETS_PER_PM_PER_MINUTE, QUESTION_SET_WINDOW_MS).allowed)
      throw new HttpException('Too many question-set requests. Try again in a minute.', HttpStatus.TOO_MANY_REQUESTS);
    const work = await this.evidence.readWork(pm, start.userId, start.period, new Date());
    const count = questionCount(start.period, work.taskCount + work.courseCount);
    const draft: AiAssessmentSetup = { ...work.setup, depth: start.depth, durationMin: count * 5, types: start.types };
    const { durationMin, ...questions } = await this.createQuestions(draft, key, count, start.instruction);
    const setup: AiAssessmentSetup = { ...draft, durationMin };
    return {
      ...questions,
      periodStart: work.periodStart,
      periodEnd: work.periodEnd,
      setup,
      taskCount: work.taskCount,
      courseCount: work.courseCount,
    };
  }

  /**
   * Asks up to three times: a wrong answer from the AI (a broken multiple choice, an unreadable reply) is dropped, and the
   * missing questions are asked for again, so the PM gets the number that was asked for whenever the AI can give it.
   */
  private async createQuestions(
    setup: AiAssessmentSetup,
    key: string,
    count: number,
    instruction?: string,
  ): Promise<Pick<AiAssessmentQuestionsResponse, 'assessmentDate' | 'questions'> & { durationMin: number }> {
    const questions: AiAssessmentQuestion[] = [];
    let minutes = 0;
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3 && questions.length < count; attempt += 1) {
      try {
        for (const q of await this.suggestQuestions(setup, key, count - questions.length, instruction)) {
          const { minutes: m, ...question } = q;
          minutes += m;
          questions.push({ ...question, id: questions.length + 1 });
        }
      } catch (error) {
        lastError = error;
      }
    }
    if (questions.length === 0) {
      if (lastError instanceof ServiceUnavailableException) throw lastError;
      throw new BadGatewayException('The AI did not return readable questions. Try again.');
    }
    // The time is what the AI judged each question needs, added up.
    return { assessmentDate: todayIso(), questions, durationMin: Math.min(240, Math.max(5, Math.round(minutes))) };
  }

  private async suggestQuestions(setup: AiAssessmentSetup, key: string, count: number, instruction?: string): Promise<(AiAssessmentQuestion & { minutes: number })[]> {
    const raw = await this.ask(key, questionsPrompt(setup, count, instruction), 'ai assessment questions');
    const list = isObject(raw) && Array.isArray(raw.questions) ? raw.questions : [];
    const allowed = new Set<string>(setup.types.includes('AUTO') ? QUESTION_TYPES : setup.types);
    const questions: (AiAssessmentQuestion & { minutes: number })[] = [];
    for (const q of list) {
      if (!isObject(q)) continue;
      const text = str(q.text, AI_ASSESSMENT_LIMITS.text);
      const type = str(q.type, 20);
      if (text === '' || !allowed.has(type)) continue;
      const topic = setup.topics.find((t) => t.toLowerCase() === str(q.topic, 200).toLowerCase()) ?? setup.topics[0] ?? '';
      let options: string[] = [];
      let correctOption: number | null = null;
      if (type === 'MCQ') {
        options = strings(q.options, MCQ_OPTION_COUNT, 300);
        const right = q.correctOption;
        // A multiple choice question needs four options and a right one inside them, or it is dropped.
        if (options.length !== MCQ_OPTION_COUNT || typeof right !== 'number' || !Number.isInteger(right) || right < 0 || right >= MCQ_OPTION_COUNT) continue;
        correctOption = right;
      }
      questions.push({
        id: questions.length + 1,
        type: type as AiAssessmentQuestion['type'],
        topic,
        text,
        options,
        correctOption,
        expectedPoints: strings(q.expectedPoints, 8, 400),
        minutes: typeof q.minutes === 'number' && q.minutes >= 1 ? Math.min(20, q.minutes) : (DEFAULT_MINUTES[type] ?? 5),
      });
      if (questions.length === count) break;
    }
    return questions;
  }

  async createReport(input: AiAssessmentReportRequest, awayOutsideQuestions = 0): Promise<AiAssessmentReport> {
    const key = this.key();
    const { setup, questions, answers } = input;
    const answerOf = new Map(answers.map((a) => [a.questionId, a]));
    const items = questions.map((q) => ({
      questionId: q.id,
      type: q.type,
      topic: q.topic,
      question: q.text,
      expectedPoints: q.expectedPoints,
      answer: answerOf.get(q.id)?.answer ?? '',
    }));
    // A multiple choice question is marked here (right or wrong); the AI grades only the written answers.
    const written = items.filter((i) => i.type !== 'MCQ');
    const raw = written.length > 0 ? await this.ask(key, reportPrompt(setup, written), 'ai assessment report') : {};
    const out = isObject(raw) ? raw : {};

    const graded = new Map<number, { score: number; comment: string }>();
    for (const a of Array.isArray(out.answers) ? out.answers : []) {
      if (!isObject(a) || typeof a.questionId !== 'number') continue;
      const score = typeof a.score === 'number' && Number.isFinite(a.score) ? Math.min(100, Math.max(0, Math.round(a.score))) : 0;
      graded.set(a.questionId, { score, comment: str(a.comment, 600) });
    }
    // Every question and the answer given are listed, as asked, even when the model skipped one.
    const transcript = questions.map((q) => {
      if (q.type === 'MCQ') {
        const chosen = answerOf.get(q.id)?.selectedOption ?? null;
        const picked = chosen !== null ? (q.options[chosen] ?? null) : null;
        const right = q.correctOption !== null ? (q.options[q.correctOption] ?? '') : '';
        const correct = chosen !== null && chosen === q.correctOption;
        return {
          questionId: q.id,
          type: q.type,
          topic: q.topic,
          question: q.text,
          answer: picked ?? '',
          options: q.options,
          correctOption: q.correctOption,
          score: correct ? 100 : 0,
          comment: picked === null ? 'No option chosen.' : correct ? 'Correct.' : `Wrong. The right answer: ${right}`,
        };
      }
      const answer = answerOf.get(q.id)?.answer ?? '';
      const g = graded.get(q.id);
      return {
        questionId: q.id,
        type: q.type,
        topic: q.topic,
        question: q.text,
        answer,
        options: [],
        correctOption: null,
        score: answer === '' ? 0 : (g?.score ?? 0),
        comment: answer === '' ? 'No answer given.' : (g?.comment ?? 'Not graded.'),
      };
    });
    const score = transcript.length > 0 ? Math.round(transcript.reduce((s, t) => s + t.score, 0) / transcript.length) : 0;

    const gaps: AiAssessmentGap[] = (Array.isArray(out.gaps) ? out.gaps : []).filter(isObject).slice(0, 12).map((g) => ({
      topic: str(g.topic, 200),
      gap: str(g.gap, 600),
      severity: g.severity === 'HIGH' || g.severity === 'MEDIUM' ? g.severity : 'LOW',
    }));
    const lessonPlan: AiAssessmentLessonStep[] = (Array.isArray(out.lessonPlan) ? out.lessonPlan : []).filter(isObject).slice(0, 12).map((s, i) => ({
      step: i + 1,
      focus: str(s.focus, 300),
      activities: strings(s.activities, 8, 400),
      duration: str(s.duration, 60),
    }));

    const measured = measureAiUse(questions, answers, awayOutsideQuestions);
    const modelUse = isObject(out.aiUse) ? out.aiUse : {};
    const modelLikelihood: AiUseLikelihood =
      modelUse.likelihood === 'HIGH' || modelUse.likelihood === 'MEDIUM' ? modelUse.likelihood : 'LOW';

    return {
      assessmentDate: input.assessmentDate,
      candidate: setup.candidate,
      topics: setup.topics,
      depth: setup.depth,
      verdict: score >= READY_SCORE ? 'READY_FOR_INDUSTRY' : 'NEED_IMPROVEMENT',
      score,
      summary: str(out.summary, 1500),
      transcript,
      gaps,
      lessonPlan,
      aiUse: {
        likelihood: combineLikelihood(measured.points, modelLikelihood),
        signals: [
          ...measured.signals,
          ...strings(modelUse.signals, 8, 400).map((signal) => ({ source: 'ai' as const, signal })),
        ],
        protections: AI_USE_PROTECTIONS,
        disclaimer: AI_USE_DISCLAIMER,
      },
    };
  }

  private key(): string {
    const key = assessmentOpenRouterKey(this.config);
    if (!key) throw new ServiceUnavailableException('The AI is not set up (OPENROUTER_API_KEY).');
    return key;
  }

  private async ask(key: string, messages: ReturnType<typeof questionsPrompt>, operation: string): Promise<unknown> {
    try {
      return await openRouterJson(key, messages, 60_000, operation);
    } catch (error) {
      this.logger.warn(error instanceof Error ? error.message : 'OpenRouter failed.');
      throw new BadGatewayException('The AI did not answer. Try again.');
    }
  }
}
