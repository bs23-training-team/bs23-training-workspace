/**
 * The plan of a quiz batch.
 *
 * ## Why the plan exists
 *
 * The 15-question requirement is not a number in a prompt: it is a plan that is decided **before**
 * the provider is called, checked afterwards, and recorded on the result. A prompt that says
 * "write 15 questions" leaves the count to the model's discretion; a plan makes the count a
 * contract that both sides are held to.
 *
 * ## The shape of the batch
 *
 * | | count |
 * |---|---|
 * | `THEORETICAL` | 8 |
 * | `ANALYTICAL` | 7 |
 * | **total** | **15** |
 *
 * Every question carries:
 *
 * - four options, labelled A, B, C and D, in that order;
 * - **exactly one** correct answer;
 * - one mark;
 * - an explanation of why the correct answer is correct.
 *
 * ## The ownership boundary
 *
 * The plan is E05's: it is E05's requirement, and E05 is the module that validates against it.
 * It is **not** a question set: no `QuestionSet`, `Question` or `QuestionOption` row is created
 * here, and nothing in this file writes to E03's tables. Turning a plan into E03's rows is E03's
 * work, over the request-to-create flow described in `quiz-set-request.port.ts`.
 */

/**
 * The two kinds of question a quiz batch holds.
 *
 * These are E05's own categories for a course lesson quiz. They are **not** E03's
 * `ExpertiseQuestionCategory` (`THEORY`, `ANALYSIS`, `PROBLEM_SOLVING`, `PSEUDOCODE`), and they do
 * not map onto it one to one: an E05 course lesson quiz has exactly two kinds, because that is
 * what the requirement states.
 */
export const QUIZ_CATEGORIES = ['THEORETICAL', 'ANALYTICAL'] as const;
export type QuizCategory = (typeof QUIZ_CATEGORIES)[number];

/** How many questions of each kind a batch holds. */
export const QUIZ_THEORETICAL_COUNT = 8;
export const QUIZ_ANALYTICAL_COUNT = 7;

/** How many questions a batch holds in total. */
export const QUIZ_TOTAL_COUNT = QUIZ_THEORETICAL_COUNT + QUIZ_ANALYTICAL_COUNT;

/** How many options every question has. */
export const QUIZ_OPTIONS_PER_QUESTION = 4;

/** How many marks every question is worth. */
export const QUIZ_MARKS_PER_QUESTION = 1;

/** The labels of the options, in order. */
export const QUIZ_OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

/** One planned question. */
export interface PlannedQuestion {
    /** The position of the question in the batch, counting from 1. */
    position: number;
    /** The kind of question it is. */
    category: QuizCategory;
    /** The marks the question is worth. Always 1. */
    marks: number;
}

/**
 * The plan of a whole batch.
 *
 * The plan is a pure function of the requirement, so it is the same for every batch and it can be
 * asserted on directly.
 */
export interface QuizPlan {
    /** The questions of the batch, in order. */
    questions: PlannedQuestion[];
    /** The kind of each question, in order. */
    categories: QuizCategory[];
    /** How many questions the batch holds. */
    totalCount: number;
    /** How many `THEORETICAL` questions the batch holds. */
    theoreticalCount: number;
    /** How many `ANALYTICAL` questions the batch holds. */
    analyticalCount: number;
    /** The marks the whole batch is worth. */
    totalMarks: number;
    /** The version of the plan. It changes when the requirement changes. */
    version: string;
}

/**
 * The version of the plan.
 *
 * The plan is immutable, like a prompt: changing the requirement means adding a version, never
 * editing one, because the version is recorded on the result.
 */
export const QUIZ_PLAN_VERSION = 'quiz-plan.v1';

/**
 * Build the plan of a quiz batch.
 *
 * The theoretical questions come first, then the analytical ones. The order inside each group is
 * the provider's to choose; the counts are not.
 */
export function buildQuizPlan(): QuizPlan {
    const categories: QuizCategory[] = [
        ...Array<QuizCategory>(QUIZ_THEORETICAL_COUNT).fill('THEORETICAL'),
        ...Array<QuizCategory>(QUIZ_ANALYTICAL_COUNT).fill('ANALYTICAL'),
    ];

    const questions: PlannedQuestion[] = categories.map((category, index) => ({
        position: index + 1,
        category,
        marks: QUIZ_MARKS_PER_QUESTION,
    }));

    return {
        questions,
        categories,
        totalCount: questions.length,
        theoreticalCount: QUIZ_THEORETICAL_COUNT,
        analyticalCount: QUIZ_ANALYTICAL_COUNT,
        totalMarks: questions.length * QUIZ_MARKS_PER_QUESTION,
        version: QUIZ_PLAN_VERSION,
    };
}

/**
 * The counts of a batch, from the categories it actually holds.
 *
 * Used to check a produced batch against the plan, and to report the counts of a failed batch as
 * zero.
 */
export function countCategories(categories: readonly QuizCategory[]): {
    totalCount: number;
    theoreticalCount: number;
    analyticalCount: number;
} {
    return {
        totalCount: categories.length,
        theoreticalCount: categories.filter((category) => category === 'THEORETICAL').length,
        analyticalCount: categories.filter((category) => category === 'ANALYTICAL').length,
    };
}
