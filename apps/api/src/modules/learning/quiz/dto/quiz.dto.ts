import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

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
