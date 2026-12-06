import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    ArrayMinSize,
    IsArray,
    IsOptional,
    IsUUID,
    ValidateNested,
} from 'class-validator';

/**
 * One answer of one question of a lesson quiz.
 *
 * `selectedOptionId` is optional: a question the learner did not answer is a wrong answer, not
 * an invalid request. The web sends every question of the quiz, so a missing option means the
 * learner left that one blank.
 */
export class LessonQuizAnswerDto {
    /** The question that is answered. */
    @IsUUID('4')
    questionId!: string;

    /** The option the learner chose. Omitted when the question was left unanswered. */
    @IsOptional()
    @IsUUID('4')
    selectedOptionId?: string | null;
}

/**
 * The body of a submit: the answers of every question of the attempt.
 *
 * The array is bounded so a client cannot send an unbounded body. The quiz holds fifteen
 * questions, so a hundred is far past what an honest client sends and still leaves room for a
 * client that answers a question twice.
 */
export class SubmitLessonQuizDto {
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(100)
    @ValidateNested({ each: true })
    @Type(() => LessonQuizAnswerDto)
    answers!: LessonQuizAnswerDto[];
}
