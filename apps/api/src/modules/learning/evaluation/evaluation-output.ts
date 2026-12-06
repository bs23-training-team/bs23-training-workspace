import type { CriterionGrade, LessonAssignmentCriterion } from '@bs23/contracts';

/**
 * The validation of what an evaluator produced.
 *
 * The same rule as the generation output: **the AI's mark is untrusted until it is checked.**
 * An evaluation is not a grade — it is the AI's opinion of a grade, and it is kept apart from the
 * PM's mark all the way to the contract (`aiScore` and `pmScore` are separate fields).
 *
 * The checks that matter here are the ones that would make the AI's mark nonsense:
 *
 * - the score is within the rubric's total;
 * - there is one mark per criterion, and no more;
 * - each mark is within that criterion's own marks.
 */
export class EvaluationValidationError extends Error {
    constructor(
        readonly field: string,
        readonly expectation: string,
    ) {
        super(`The evaluation is not usable: ${field} ${expectation}.`);
        this.name = 'EvaluationValidationError';
    }
}

function object(value: unknown, field: string): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new EvaluationValidationError(field, 'must be an object');
    }
    return value as Record<string, unknown>;
}

/**
 * Validate the raw evaluator output.
 *
 * @param raw the untrusted output of the evaluator.
 * @param criteria the criteria the answer was marked against.
 * @returns the validated marks, or null when the evaluator did not score the answer.
 */
export function validateEvaluation(
    raw: unknown,
    criteria: LessonAssignmentCriterion[],
): { score: number | null; rationale: string | null; criterionGrades: CriterionGrade[] | null } {
    const evaluation = object(raw, 'evaluation');

    // The provider's metadata — which provider, which model, which prompt and job versions —
    // is part of the response and is recorded on the evaluation row. It is not content, but it is
    // expected, so it is allowed through rather than rejected.
    const allowed = [
        'score',
        'rationale',
        'criterionGrades',
        'provider',
        'model',
        'promptVersion',
        'jobVersion',
    ];
    const unexpected = Object.keys(evaluation).filter((key) => !allowed.includes(key));
    if (unexpected.length) {
        throw new EvaluationValidationError(
            'evaluation',
            `has an unsupported field: ${unexpected.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(', ')}`,
        );
    }

    const total = criteria.reduce((sum, criterion) => sum + criterion.marks, 0);

    // A null score means the evaluator did not score the answer. That is different from a score
    // of zero, which is a mark.
    let score: number | null = null;
    if (evaluation.score !== null && evaluation.score !== undefined) {
        if (typeof evaluation.score !== 'number' || !Number.isFinite(evaluation.score)) {
            throw new EvaluationValidationError('evaluation.score', 'must be a number or null');
        }
        if (evaluation.score < 0) {
            throw new EvaluationValidationError('evaluation.score', 'must not be negative');
        }
        if (evaluation.score > total) {
            throw new EvaluationValidationError(
                'evaluation.score',
                `must not be more than the rubric total (${total})`,
            );
        }
        score = evaluation.score;
    }

    let rationale: string | null = null;
    if (evaluation.rationale !== null && evaluation.rationale !== undefined) {
        if (typeof evaluation.rationale !== 'string') {
            throw new EvaluationValidationError(
                'evaluation.rationale',
                'must be a string or null',
            );
        }
        rationale = evaluation.rationale.trim() || null;
    }

    let criterionGrades: CriterionGrade[] | null = null;
    if (evaluation.criterionGrades !== null && evaluation.criterionGrades !== undefined) {
        if (!Array.isArray(evaluation.criterionGrades)) {
            throw new EvaluationValidationError(
                'evaluation.criterionGrades',
                'must be an array or null',
            );
        }
        if (evaluation.criterionGrades.length !== criteria.length) {
            throw new EvaluationValidationError(
                'evaluation.criterionGrades',
                `must have one mark per criterion (${criteria.length})`,
            );
        }

        criterionGrades = evaluation.criterionGrades.map((value, index) => {
            const field = `evaluation.criterionGrades[${index}]`;
            const grade = object(value, field);

            if (grade.criterionIndex !== index) {
                throw new EvaluationValidationError(
                    `${field}.criterionIndex`,
                    `must be ${index}`,
                );
            }
            if (typeof grade.marks !== 'number' || !Number.isFinite(grade.marks)) {
                throw new EvaluationValidationError(`${field}.marks`, 'must be a number');
            }
            if (grade.marks < 0) {
                throw new EvaluationValidationError(`${field}.marks`, 'must not be negative');
            }
            if (grade.marks > criteria[index].marks) {
                throw new EvaluationValidationError(
                    `${field}.marks`,
                    `must not be more than the criterion is worth (${criteria[index].marks})`,
                );
            }
            if (typeof grade.reason !== 'string' || !grade.reason.trim()) {
                throw new EvaluationValidationError(`${field}.reason`, 'must be a non-empty string');
            }

            return {
                criterionIndex: grade.criterionIndex as number,
                marks: grade.marks,
                reason: grade.reason.trim(),
            };
        });
    }

    return { score, rationale, criterionGrades };
}
