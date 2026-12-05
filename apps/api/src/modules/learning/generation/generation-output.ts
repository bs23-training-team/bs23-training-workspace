import type {
    AssignmentDeliverable,
    LessonAssignmentContent,
    LessonAssignmentCriterion,
    LessonAssignmentRubricContent,
} from '@bs23/contracts';

/**
 * The validation of what an AI provider produced.
 *
 * ## The rule this file exists to enforce
 *
 * **Provider output is untrusted.** It is `unknown` until this file says otherwise. Nothing that
 * comes back from a model is typed, safe or usable until it has been through here, and a failure
 * here is a *validation failure*, not a provider failure: the model answered, and the answer was
 * not an assignment.
 *
 * ## Strictness
 *
 * The validator is **strict**: a field that is not part of the shape is an error, not something
 * to ignore. A provider that adds `answerKey` or `gradingInstructions` is either confused or is
 * writing a quiz, and both are worth knowing about — a silently dropped field would hide that.
 *
 * ## Sanitised errors
 *
 * The errors this file raises are safe to show a PM and safe to log. They name the *field* that is
 * wrong and say what was expected. They never quote the provider's raw output: the output may
 * contain the lesson text, and the lesson text is not a PM-facing error message.
 */

/** The longest a single piece of generated prose may be. */
const MAX_TEXT = 8_000;
/** The longest a criterion description may be. */
const MAX_DESCRIPTION = 2_000;
/** The most deliverables an assignment may have. */
const MAX_DELIVERABLES = 5;
/** The most criteria a rubric may have. */
const MAX_CRITERIA = 10;

/**
 * The content was not a usable assignment.
 *
 * This is deliberately a different thing from a provider failure: the provider answered, and the
 * answer was rejected. The message is sanitized — it names the field and the expectation, and
 * never the raw output.
 */
export class GenerationValidationError extends Error {
    constructor(
        /** The field that was wrong, e.g. 'rubric.criteria[0].marks'. */
        readonly field: string,
        /** What was expected, in one short sentence. */
        readonly expectation: string,
    ) {
        super(`The generated assignment is not usable: ${field} ${expectation}.`);
        this.name = 'GenerationValidationError';
    }
}

/** Narrow an unknown value to an object, or fail. */
function object(value: unknown, field: string): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new GenerationValidationError(field, 'must be an object');
    }
    return value as Record<string, unknown>;
}

/** Narrow an unknown value to an array, or fail. */
function array(value: unknown, field: string): unknown[] {
    if (!Array.isArray(value)) {
        throw new GenerationValidationError(field, 'must be an array');
    }
    return value;
}

/**
 * A non-empty string of at most `max` characters.
 *
 * The text is trimmed: leading and trailing whitespace from a model is noise, not content.
 */
function text(value: unknown, field: string, max = MAX_TEXT): string {
    if (typeof value !== 'string') {
        throw new GenerationValidationError(field, 'must be a string');
    }
    const trimmed = value.trim();
    if (!trimmed.length) {
        throw new GenerationValidationError(field, 'must not be empty');
    }
    if (trimmed.length > max) {
        throw new GenerationValidationError(field, `must be at most ${max} characters`);
    }
    return trimmed;
}

/** A positive integer. */
function positiveInteger(value: unknown, field: string): number {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
        throw new GenerationValidationError(field, 'must be a positive whole number');
    }
    return value;
}

/**
 * Reject any field that is not part of the shape.
 *
 * This is what makes the validation strict. A provider that returns `totalScore` instead of
 * `totalMarks` fails here, with a message that says so, instead of producing an assignment with
 * a silently missing total.
 */
function onlyFields(
    value: Record<string, unknown>,
    allowed: readonly string[],
    field: string,
): void {
    const unexpected = Object.keys(value).filter((key) => !allowed.includes(key));
    if (unexpected.length) {
        throw new GenerationValidationError(
            field,
            `has an unsupported field: ${unexpected.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(', ')}`,
        );
    }
}

/** The number of decimals a float is compared with. */
const WEIGHT_TOLERANCE = 1e-6;

/**
 * Validate the raw provider output into the assignment content of the contract.
 *
 * The result is a {@link LessonAssignmentContent}: the instructions, the deliverables, the
 * outcome and the rubric, exactly as `packages/contracts/src/learning/generation.ts` declares it.
 *
 * @throws GenerationValidationError when the output is not a usable assignment.
 */
export function validateAssignmentContent(raw: unknown): LessonAssignmentContent {
    const content = object(raw, 'content');
    onlyFields(content, ['instructions', 'deliverables', 'outcome', 'rubric'], 'content');

    const instructions = text(content.instructions, 'content.instructions');

    const outcome = text(content.outcome, 'content.outcome');

    const deliverables = validateDeliverables(content.deliverables);

    const rubric = validateRubric(content.rubric);

    return { instructions, deliverables, outcome, rubric };
}

/** The deliverables of an assignment. */
function validateDeliverables(raw: unknown): AssignmentDeliverable[] {
    const list = array(raw, 'content.deliverables');
    if (!list.length) {
        throw new GenerationValidationError('content.deliverables', 'must not be empty');
    }
    if (list.length > MAX_DELIVERABLES) {
        throw new GenerationValidationError(
            'content.deliverables',
            `must have at most ${MAX_DELIVERABLES} items`,
        );
    }

    return list.map((value, index) => {
        const field = `content.deliverables[${index}]`;
        const deliverable = object(value, field);
        onlyFields(deliverable, ['title', 'description'], field);
        return {
            title: text(deliverable.title, `${field}.title`, 300),
            description: text(deliverable.description, `${field}.description`, MAX_DESCRIPTION),
        };
    });
}

/** The rubric of an assignment. */
function validateRubric(raw: unknown): LessonAssignmentRubricContent {
    const field = 'content.rubric';
    const rubric = object(raw, field);
    onlyFields(rubric, ['criteria', 'totalMarks'], field);

    const totalMarks = positiveInteger(rubric.totalMarks, `${field}.totalMarks`);
    const criteria = validateCriteria(rubric.criteria, `${field}.criteria`);

    // The marks of the criteria are what the rubric is worth: they must add up to the total.
    const summed = criteria.reduce((sum, criterion) => sum + criterion.marks, 0);
    if (summed !== totalMarks) {
        throw new GenerationValidationError(
            `${field}.totalMarks`,
            `must equal the sum of the criteria marks (${summed})`,
        );
    }

    // The weights are how much of the rubric each criterion counts for. They are not additive
    // with the marks, but they do add up to 1 between them.
    const weightSum = criteria.reduce((sum, criterion) => sum + criterion.weight, 0);
    if (Math.abs(weightSum - 1) > WEIGHT_TOLERANCE) {
        throw new GenerationValidationError(
            `${field}.criteria`,
            'must have weights that add up to 1',
        );
    }

    return { criteria, totalMarks };
}

/** The criteria of a rubric. */
function validateCriteria(raw: unknown, field: string): LessonAssignmentCriterion[] {
    const list = array(raw, field);
    if (!list.length) {
        throw new GenerationValidationError(field, 'must not be empty');
    }
    if (list.length > MAX_CRITERIA) {
        throw new GenerationValidationError(field, `must have at most ${MAX_CRITERIA} items`);
    }

    const seen = new Set<string>();
    return list.map((value, index) => {
        const itemField = `${field}[${index}]`;
        const criterion = object(value, itemField);
        onlyFields(criterion, ['criterion', 'description', 'marks', 'weight'], itemField);

        const name = text(criterion.criterion, `${itemField}.criterion`, 300);
        const key = name.toLowerCase();
        if (seen.has(key)) {
            throw new GenerationValidationError(
                `${itemField}.criterion`,
                'must not repeat a criterion',
            );
        }
        seen.add(key);

        const description = text(
            criterion.description,
            `${itemField}.description`,
            MAX_DESCRIPTION,
        );

        const marks = positiveInteger(criterion.marks, `${itemField}.marks`);

        const weight = criterion.weight;
        if (typeof weight !== 'number' || !Number.isFinite(weight)) {
            throw new GenerationValidationError(`${itemField}.weight`, 'must be a number');
        }
        if (weight <= 0 || weight > 1) {
            throw new GenerationValidationError(
                `${itemField}.weight`,
                'must be greater than 0 and at most 1',
            );
        }

        return { criterion: name, description, marks, weight };
    });
}
