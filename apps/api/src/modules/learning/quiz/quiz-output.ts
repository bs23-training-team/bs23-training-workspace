import {
    QUIZ_MARKS_PER_QUESTION,
    QUIZ_OPTION_LABELS,
    QUIZ_OPTIONS_PER_QUESTION,
    QUIZ_TOTAL_COUNT,
    type QuizCategory,
    type QuizPlan,
} from './quiz-plan.js';

/**
 * The validation of what an AI provider produced for a quiz.
 *
 * ## The rule this file exists to enforce
 *
 * **Provider output is untrusted.** It is `unknown` until this file says otherwise. A failure here
 * is a *validation failure*, not a provider failure: the model answered, and the answer was not a
 * quiz.
 *
 * ## The batch is all or nothing
 *
 * A batch that fails any structural check is **rejected as a whole**. There is no partial batch, no
 * "keep the 13 that were fine", and no repair pass: a quiz whose questions disagree with each
 * other about their shape is a quiz a trainee cannot be marked on. The failed result carries
 * **no questions and zero counts**, so a caller that forgets to check the status cannot mistake a
 * rejected batch for a small one.
 *
 * ## The checks, in order
 *
 * 1. the batch is a list of exactly 15 questions;
 * 2. every question names one of the two categories, and the categories are 8 `THEORETICAL` and
 *    7 `ANALYTICAL`;
 * 3. every question has exactly four options, labelled A, B, C and D in that order;
 * 4. the four options are distinct from one another (case and spacing aside; symbols count);
 * 5. every question names exactly one correct option, and it is one of the four;
 * 6. every question is worth one mark;
 * 7. every question has an explanation;
 * 8. no two questions ask the same thing.
 *
 * The grounding of the questions in the lesson — the semantic check — is not done here; it is done
 * in `quiz-grounding.ts`, because it needs the lesson and this file does not have it.
 */

/** The longest a question or an option may be. */
const MAX_TEXT = 2_000;
/** The longest an explanation may be. */
const MAX_EXPLANATION = 4_000;

/**
 * The content was not a usable quiz.
 *
 * Deliberately a different thing from a provider failure: the provider answered, and the answer
 * was rejected. The message is sanitized — it names the field and the expectation, and never the
 * raw output, which may contain the lesson text.
 */
export class QuizValidationError extends Error {
    constructor(
        /** The field that was wrong, e.g. 'questions[3].options'. */
        readonly field: string,
        /** What was expected, in one short sentence. */
        readonly expectation: string,
    ) {
        super(`The generated quiz is not usable: ${field} ${expectation}.`);
        this.name = 'QuizValidationError';
    }
}

/** Narrow an unknown value to an object, or fail. */
function object(value: unknown, field: string): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new QuizValidationError(field, 'must be an object');
    }
    return value as Record<string, unknown>;
}

/** Narrow an unknown value to an array, or fail. */
function array(value: unknown, field: string): unknown[] {
    if (!Array.isArray(value)) {
        throw new QuizValidationError(field, 'must be an array');
    }
    return value;
}

/** A non-empty string of at most `max` characters. */
function text(value: unknown, field: string, max = MAX_TEXT): string {
    if (typeof value !== 'string') {
        throw new QuizValidationError(field, 'must be a string');
    }
    const trimmed = value.trim();
    if (!trimmed.length) {
        throw new QuizValidationError(field, 'must not be empty');
    }
    if (trimmed.length > max) {
        throw new QuizValidationError(field, `must be at most ${max} characters`);
    }
    return trimmed;
}

/**
 * Reject any field that is not part of the shape.
 *
 * The same rule the assignment validator applies: a field that is not part of the shape is an
 * error, not something to ignore, because a silently dropped field hides a provider that
 * misunderstood the request.
 */
function onlyFields(
    value: Record<string, unknown>,
    allowed: readonly string[],
    field: string,
): void {
    const unexpected = Object.keys(value).filter((key) => !allowed.includes(key));
    if (unexpected.length) {
        throw new QuizValidationError(
            field,
            `has an unsupported field: ${unexpected.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(', ')}`,
        );
    }
}

/** One validated option of a question. */
export interface QuizOptionContent {
    /** The label of the option: 'A', 'B', 'C' or 'D'. */
    label: string;
    /** The text of the option. */
    text: string;
    /** Whether this option is the correct one. Exactly one option per question is. */
    isCorrect: boolean;
}

/** One validated question. */
export interface QuizQuestionContent {
    /** The position of the question in the batch, counting from 1. */
    position: number;
    /** The kind of question it is. */
    category: QuizCategory;
    /** The text of the question. */
    text: string;
    /** The four options, in order. */
    options: QuizOptionContent[];
    /** The label of the correct option: 'A', 'B', 'C' or 'D'. */
    correctLabel: string;
    /** The marks the question is worth. Always 1. */
    marks: number;
    /** Why the correct answer is correct. */
    explanation: string;
}

/**
 * The content of a validated quiz batch.
 *
 * It carries the questions and the counts. It is **not** a question set: nothing here is a
 * `QuestionSet`, `Question` or `QuestionOption` row.
 */
export interface QuizContent {
    /** The questions, in order. */
    questions: QuizQuestionContent[];
    /** How many questions the batch holds. */
    totalCount: number;
    /** How many `THEORETICAL` questions the batch holds. */
    theoreticalCount: number;
    /** How many `ANALYTICAL` questions the batch holds. */
    analyticalCount: number;
    /** The marks the whole batch is worth. */
    totalMarks: number;
}

/**
 * Validate the raw provider output into the content of a quiz batch.
 *
 * The result is checked against the plan: the counts, the categories and the marks must all match
 * it.
 *
 * @throws QuizValidationError when the output is not a usable quiz.
 */
export function validateQuizContent(raw: unknown, plan: QuizPlan): QuizContent {
    const batch = object(raw, 'content');
    onlyFields(batch, ['questions'], 'content');

    const list = array(batch.questions, 'content.questions');

    // The count is checked first: a batch of the wrong size cannot be fixed by looking at the
    // questions, and the message is the one a PM needs.
    if (list.length !== QUIZ_TOTAL_COUNT) {
        throw new QuizValidationError(
            'content.questions',
            `must have exactly ${QUIZ_TOTAL_COUNT} questions (has ${list.length})`,
        );
    }

    const questions = list.map((value, index) => validateQuestion(value, index, plan));

    const categories = questions.map((question) => question.category);
    const theoretical = categories.filter((category) => category === 'THEORETICAL').length;
    const analytical = categories.filter((category) => category === 'ANALYTICAL').length;

    if (theoretical !== plan.theoreticalCount || analytical !== plan.analyticalCount) {
        throw new QuizValidationError(
            'content.questions',
            `must hold ${plan.theoreticalCount} theoretical and ${plan.analyticalCount} analytical questions (has ${theoretical} and ${analytical})`,
        );
    }

    // No two questions may ask the same thing: a trainee is not asked one question twice.
    const seen = new Set<string>();
    for (const question of questions) {
        const key = normalize(question.text);
        if (seen.has(key)) {
            throw new QuizValidationError(
                `content.questions[${question.position - 1}].text`,
                'must not repeat a question',
            );
        }
        seen.add(key);
    }

    return {
        questions,
        totalCount: questions.length,
        theoreticalCount: theoretical,
        analyticalCount: analytical,
        totalMarks: questions.reduce((sum, question) => sum + question.marks, 0),
    };
}

/** One question of a batch, validated against the plan. */
function validateQuestion(
    value: unknown,
    index: number,
    plan: QuizPlan,
): QuizQuestionContent {
    const field = `content.questions[${index}]`;
    const question = object(value, field);
    onlyFields(
        question,
        ['category', 'text', 'options', 'correctOption', 'explanation', 'marks'],
        field,
    );

    // The category must be one the plan asked for. The plan decides how many of each kind there
    // are, and a question of an unknown kind cannot be counted.
    const category = question.category;
    if (category !== 'THEORETICAL' && category !== 'ANALYTICAL') {
        throw new QuizValidationError(
            `${field}.category`,
            'must be THEORETICAL or ANALYTICAL',
        );
    }

    const planned = plan.questions[index];
    if (planned && planned.category !== category) {
        throw new QuizValidationError(
            `${field}.category`,
            `must be ${planned.category} at position ${planned.position}`,
        );
    }

    const marks = question.marks ?? QUIZ_MARKS_PER_QUESTION;
    if (marks !== QUIZ_MARKS_PER_QUESTION) {
        throw new QuizValidationError(
            `${field}.marks`,
            `must be ${QUIZ_MARKS_PER_QUESTION}`,
        );
    }

    const options = validateOptions(question.options, `${field}.options`);

    // Exactly one option is correct. The provider names it by its label.
    const correctCount = options.filter((option) => option.isCorrect).length;
    if (correctCount !== 1) {
        throw new QuizValidationError(
            `${field}.correctOption`,
            'must name exactly one correct option',
        );
    }

    const correct = options.find((option) => option.isCorrect);
    if (!correct) {
        throw new QuizValidationError(
            `${field}.correctOption`,
            'must name one of the four options',
        );
    }

    // The model names the correct option twice: once by its label in `correctOption`, and once by
    // setting `isCorrect` on the option itself. The two must agree.
    //
    // They can disagree — a model that marks option "B" correct in `isCorrect` while writing
    // `correctOption: "C"`. That is not a formatting quirk: it means the answer key E05 would
    // record and the explanation E05 would show point at different options, and no later step
    // would notice. So the batch is rejected when the two disagree.
    const named = question.correctOption;
    if (typeof named !== 'string' || named.trim() !== correct.label) {
        throw new QuizValidationError(
            `${field}.correctOption`,
            `must name the option marked correct (${correct.label})`,
        );
    }

    const explanation = text(question.explanation, `${field}.explanation`, MAX_EXPLANATION);

    return {
        position: index + 1,
        category,
        text: text(question.text, `${field}.text`),
        options,
        correctLabel: correct.label,
        marks,
        explanation,
    };
}

/** The four options of a question. */
function validateOptions(raw: unknown, field: string): QuizOptionContent[] {
    const list = array(raw, field);

    if (list.length !== QUIZ_OPTIONS_PER_QUESTION) {
        throw new QuizValidationError(
            field,
            `must have exactly ${QUIZ_OPTIONS_PER_QUESTION} options (has ${list.length})`,
        );
    }

    const options = list.map((value, index) => {
        const itemField = `${field}[${index}]`;
        const option = object(value, itemField);
        onlyFields(option, ['label', 'text', 'isCorrect'], itemField);

        // The labels are fixed and in order: A, B, C, D. A provider that renames them, or that
        // reorders them, has produced something the trainee's view cannot render.
        const expectedLabel = QUIZ_OPTION_LABELS[index];
        const label = option.label;
        if (label !== undefined && label !== expectedLabel) {
            throw new QuizValidationError(
                `${itemField}.label`,
                `must be ${expectedLabel}`,
            );
        }

        if (option.isCorrect !== undefined && typeof option.isCorrect !== 'boolean') {
            throw new QuizValidationError(`${itemField}.isCorrect`, 'must be a boolean');
        }

        return {
            label: expectedLabel,
            text: text(option.text, `${itemField}.text`),
            isCorrect: option.isCorrect === true,
        };
    });

    // The options must differ from one another: two identical options have no correct answer.
    const seen = new Set<string>();
    for (const option of options) {
        const key = optionKey(option.text);
        if (seen.has(key)) {
            throw new QuizValidationError(field, 'must not repeat an option');
        }
        seen.add(key);
    }

    return options;
}

/**
 * The comparison form of an option. Unlike {@link normalize} it keeps symbols: in a code lesson
 * `= NULL` and `!= NULL`, or `i++` and `i--`, are different answers. Only case, spacing and a
 * closing full stop are ignored.
 */
function optionKey(value: string): string {
    return value.toLowerCase().replace(/\s+/g, ' ').trim().replace(/\.$/, '');
}

/**
 * The comparison form of a piece of text: lower case, and with everything that is not a letter or
 * a digit removed.
 *
 * Two questions that differ only in punctuation or in case are the same question.
 */
export function normalize(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
}
