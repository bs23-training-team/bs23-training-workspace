import { Transform } from 'class-transformer';
import {
    IsInt,
    IsOptional,
    IsString,
    Length,
    Max,
    Min,
} from 'class-validator';

import { trim } from '../../dto/base.dto.js';

/**
 * The body of "create an assignment".
 *
 * The lesson, the version and the workspace are **not** accepted here: the version is assigned by
 * the server and the workspace comes from the session.
 */
export class CreateAssignmentDto {
    /** The lesson the assignment is set for. */
    @Transform(trim)
    @IsString()
    @Length(1, 200)
    lessonId: string;

    /** The day the work is due, as 'YYYY-MM-DD'. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(1, 40)
    dueDate?: string;

    /** How many times the trainee may hand in an answer. */
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(20)
    maxSubmissions?: number;
}

/**
 * The body of "generate the assignment".
 *
 * The lesson content is **not** required: E05 reads the lesson through E04's authorized
 * lesson-content port, using the workspace of the session. The lesson title and the lesson
 * content may still be passed in the body, and are used only when E04 has no such lesson — which
 * is the case while E04's read path is not reachable. What E04 holds is always preferred, because
 * it is the text the trainees will actually read.
 */
export class GenerateAssignmentDto {
    /** The title of the lesson. Used only when E04 has no such lesson. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(1, 300)
    lessonTitle?: string;

    /** The body of the lesson. Used only when E04 has no such lesson. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(1, 200_000)
    lessonContent?: string;

    /** The event that caused the generation, when there was one. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(1, 200)
    sourceEventId?: string;
}

/**
 * The body of "reject the assignment".
 */
export class RejectAssignmentDto {
    /** Why the assignment was rejected. */
    @Transform(trim)
    @IsString()
    @Length(1, 2_000)
    reason: string;
}

/**
 * The body of "hand in an answer".
 *
 * The attachments are references to files that were uploaded elsewhere: the bytes are not in
 * the body.
 */
export class SubmitAssignmentDto {
    /** The trainee's answer. */
    @Transform(trim)
    @IsString()
    @Length(1, 100_000)
    body: string;

    /** The files that were attached, if the upload infrastructure allowed it. */
    @IsOptional()
    attachments?: {
        fileName: string;
        filePath: string;
        sizeBytes: number;
        contentType: string;
    }[];
}

/**
 * The body of "grade the submission".
 */
export class GradeSubmissionDto {
    /** The PM's mark, out of the rubric's total. */
    @IsInt()
    @Min(0)
    pmScore: number;

    /** The PM's remark on the work. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(0, 5_000)
    pmComment?: string;

    /** The feedback the trainee reads. */
    @IsOptional()
    @Transform(trim)
    @IsString()
    @Length(0, 20_000)
    feedback?: string;
}
