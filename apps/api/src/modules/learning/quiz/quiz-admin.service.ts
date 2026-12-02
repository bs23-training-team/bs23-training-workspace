import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';

import {
    LESSON_CONTENT_PORT,
    type LessonContentPort,
} from '../content/lesson-content.port.js';

import {
    QUIZ_SET_REQUEST_PORT,
    type QuizSetActor,
    type QuizSetReceipt,
    type QuizSetRequest,
    type QuizSetRequestPort,
} from './quiz-set-request.port.js';
import { QuizGenerationService, type QuizGenerationResult } from './quiz-generation.service.js';
import type { QuizCategory } from './quiz-plan.js';

/**
 * The PM side of the quiz workflow.
 *
 * ## The flow
 *
 * ```
 *   lesson id → E04's lesson content → quiz generation → validation
 *             → the request to E03 → E03's receipt
 * ```
 *
 * ## What this service does not do
 *
 * It does not create a question set. The last step is a **request** to E03, over the
 * `QuizSetRequestPort`, because `QuestionSet`, `Question` and `QuestionOption` are E03's models
 * and E05 writes none of them.
 *
 * ## The failure is total
 *
 * When the generation or the validation fails, the service reports a failure with **no questions
 * and zero counts**. It never returns a partial batch, and it never falls back to a hand-written
 * question: a quiz that was not generated from the lesson is a quiz the trainees cannot be
 * marked on.
 */
@Injectable()
export class QuizAdminService {
    constructor(
        private readonly generation: QuizGenerationService,
        @Inject(LESSON_CONTENT_PORT) private readonly lessonContent: LessonContentPort,
        @Inject(QUIZ_SET_REQUEST_PORT) private readonly quizSets: QuizSetRequestPort,
    ) {}

    /**
     * Generate a quiz batch for a lesson and ask E03 to hold it.
     *
     * @throws NotFoundException when the lesson has no content.
     * @throws BadRequestException when the request is not usable.
     */
    async generateQuizForLesson(
        actor: QuizSetActor,
        input: {
            lessonId: string;
            courseId?: string;
            moduleId?: string;
            title?: string;
            durationMin?: number;
            attemptLimit?: number;
            sourceEventId?: string | null;
        },
    ): Promise<QuizGenerationOutcome> {
        if (actor.role !== 'PM') {
            throw new BadRequestException('Only a project manager may generate a quiz.');
        }

        const lesson = await this.lessonContent.findLessonContent(
            actor.workspaceId,
            input.lessonId,
        );

        if (!lesson) {
            throw new NotFoundException('Lesson content not found.');
        }

        const result = await this.generation.generate(
            {
                lessonId: lesson.lessonId,
                lessonTitle: lesson.title,
                lessonContent: lesson.markdown,
                sourceEventId: input.sourceEventId ?? null,
            },
            {
                workspaceId: actor.workspaceId,
                idempotencyKey: `quiz:${lesson.lessonId}:${lesson.contentHash}`,
            },
        );

        const request = this.toQuizSetRequest(actor, lesson, result, {
            courseId: input.courseId ?? lesson.courseId,
            moduleId: input.moduleId ?? lesson.moduleId,
            title: input.title ?? lesson.title,
            durationMin: input.durationMin ?? 15,
            attemptLimit: input.attemptLimit ?? 3,
        });

        const receipt = await this.quizSets.createQuestionSet(actor, request);

        return {
            status: 'SUCCEEDED',
            questions: result.questions,
            totalCount: result.totalCount,
            theoreticalCount: result.theoreticalCount,
            analyticalCount: result.analyticalCount,
            totalMarks: result.totalMarks,
            provider: result.provider,
            model: result.model,
            promptVersion: result.promptVersion,
            jobVersion: result.jobVersion,
            planVersion: result.planVersion,
            contentHash: result.contentHash,
            receipt,
            request,
        };
    }

    /** The request E05 would make of E03, without making it. A PM route shows it. */
    async previewQuizSetRequest(
        actor: QuizSetActor,
        input: { lessonId: string; courseId?: string; moduleId?: string; title?: string },
    ): Promise<QuizSetRequest> {
        const lesson = await this.lessonContent.findLessonContent(
            actor.workspaceId,
            input.lessonId,
        );

        if (!lesson) {
            throw new NotFoundException('Lesson content not found.');
        }

        const result = await this.generation.generate(
            {
                lessonId: lesson.lessonId,
                lessonTitle: lesson.title,
                lessonContent: lesson.markdown,
            },
            {
                workspaceId: actor.workspaceId,
                idempotencyKey: `quiz:${lesson.lessonId}:${lesson.contentHash}`,
            },
        );

        return this.toQuizSetRequest(actor, lesson, result, {
            courseId: input.courseId ?? lesson.courseId,
            moduleId: input.moduleId ?? lesson.moduleId,
            title: input.title ?? lesson.title,
            durationMin: 15,
            attemptLimit: 3,
        });
    }

    /** The request E05 offers E03, built from a generated batch. */
    private toQuizSetRequest(
        actor: QuizSetActor,
        lesson: {
            lessonId: string;
            courseId: string;
            moduleId: string;
            title: string;
            contentHash: string;
        },
        result: QuizGenerationResult,
        options: {
            courseId: string;
            moduleId: string;
            title: string;
            durationMin: number;
            attemptLimit: number;
        },
    ): QuizSetRequest {
        return {
            lessonId: lesson.lessonId,
            courseId: options.courseId,
            moduleId: options.moduleId,
            title: options.title,
            type: 'FULL_TOPIC',
            source: 'AI_DRAFT',
            durationMin: options.durationMin,
            attemptLimit: options.attemptLimit,
            // The SHA-256 of the lesson markdown: the binding between the questions and the
            // text they were made from. E03's `QuestionSet.contentVersion` column holds it, and
            // the column is unused today.
            contentVersion: lesson.contentHash,
            questions: result.questions.map((question) => ({
                category: question.category satisfies QuizCategory,
                text: question.text,
                options: question.options.map((option) => ({
                    label: option.label,
                    text: option.text,
                    isCorrect: option.isCorrect,
                })),
                correctOption: question.correctLabel,
                marks: question.marks,
                explanation: question.explanation,
            })),
        };
    }
}

/**
 * The outcome of a quiz generation.
 *
 * A failed generation throws rather than returning one of these, so the outcome that exists is
 * always a successful one — and it carries the full count of the batch.
 */
export interface QuizGenerationOutcome {
    status: 'SUCCEEDED';
    /** The questions, in order. */
    questions: QuizGenerationResult['questions'];
    /** How many questions the batch holds. */
    totalCount: number;
    /** How many `THEORETICAL` questions the batch holds. */
    theoreticalCount: number;
    /** How many `ANALYTICAL` questions the batch holds. */
    analyticalCount: number;
    /** The marks the whole batch is worth. */
    totalMarks: number;
    provider: string;
    model: string;
    promptVersion: string;
    jobVersion: string;
    planVersion: string;
    contentHash: string;
    /** What E03 said it did with the request. */
    receipt: QuizSetReceipt;
    /** The request E05 made of E03. */
    request: QuizSetRequest;
}
