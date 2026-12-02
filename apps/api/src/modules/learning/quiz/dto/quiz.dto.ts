import { Transform, Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsInt,
    IsOptional,
    IsString,
    Length,
    Max,
    Min,
    ValidateNested,
} from 'class-validator';

import { trim } from '../../dto/base.dto.js';

/**
 * The body of "generate a quiz for a lesson".
 *
 * The lesson content is **not** accepted here: E05 reads the lesson through E04's authorized
 * lesson-content port, using the workspace of the session. The lesson id is enough.
 */
export class GenerateQuizDto {
    /** The lesson the questions are about. */
    @Transform(trim)
    @IsString()
    @Length(1, 200)
    lessonId: string;

    /** The course the lesson belongs to. Defaults to the course of the lesson. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(1, 200)
    courseId?: string;

    /** The topic the question set belongs to. Defaults to the module of the lesson. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(1, 200)
    moduleId?: string;

    /** The title of the question set. Defaults to the title of the lesson. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(1, 300)
    title?: string;

    /** How long the quiz may take, in minutes. */
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(300)
    durationMin?: number;

    /** How many times the quiz may be attempted. */
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(10)
    attemptLimit?: number;

    /** The event that caused the generation, when there was one. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(1, 200)
    sourceEventId?: string;
}

/**
 * The longest written answer E05 accepts.
 *
 * A short answer is a sentence or two, not an essay: 2,000 characters is well past what any
 * question in the batch asks for, and it keeps a runaway request from filling the log.
 */
export const MAX_QUIZ_ANSWER_TEXT = 2000;

/**
 * The most answers one submission may carry.
 *
 * A quiz holds fifteen questions, so a hundred is generous. The limit is here so that a
 * malformed request cannot make E03 walk an unbounded list.
 */
export const MAX_QUIZ_ANSWERS = 100;

/**
 * One answer of a quiz.
 *
 * A question is answered either by choosing an option or by writing text, so exactly one of the
 * two is expected. Both being absent, or both being present, is refused by the service: which of
 * the two a question wants is E03's rule, not E05's.
 */
export class SubmitQuizAnswerDto {
    /** The question this answer is for. */
    @Transform(trim)
    @IsString()
    @Length(1, 200)
    questionId: string;

    /** The chosen option, for a multiple-choice question. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(1, 200)
    selectedOptionId?: string;

    /** The written answer, for a short-answer question. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(1, MAX_QUIZ_ANSWER_TEXT)
    answerText?: string;
}

/**
 * The body of "hand in the answers of an attempt".
 *
 * The answers are validated **before** the service is called, so a malformed body is refused with
 * a 400 and never reaches E03's attempt lifecycle.
 */
export class SubmitQuizDto {
    /** The answers, one per question that was answered. */
    @IsArray()
    @ArrayMaxSize(MAX_QUIZ_ANSWERS)
    @ValidateNested({ each: true })
    @Type(() => SubmitQuizAnswerDto)
    answers: SubmitQuizAnswerDto[];
}
