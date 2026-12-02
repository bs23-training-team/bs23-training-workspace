import { Injectable } from '@nestjs/common';

import type { CriterionGrade, LessonAssignmentCriterion } from '@bs23/contracts';

/**
 * What the evaluator is asked to mark.
 *
 * It is the trainee's answer and the rubric it is marked against. The rubric criteria carry
 * their `description` — the description of a good answer — because the evaluator needs it. It is
 * never given to a trainee.
 */
export interface EvaluationRequest {
    /** The trainee's answer. */
    answer: string;
    /** The criteria the answer is marked against, in the order they are marked. */
    criteria: LessonAssignmentCriterion[];
    /** The version of the rubric, so a re-grade against a changed rubric is distinguishable. */
    rubricVersion: number;
}

/**
 * What the evaluator produced.
 *
 * The score is `null` when the evaluator did not score the answer — for instance when the
 * answer says nothing that can be marked. A `null` score is not a zero: a zero is a mark.
 */
export interface EvaluationResponse {
    /** The score out of the rubric's total, or null when the answer was not scored. */
    score: number | null;
    /** Why the evaluator gave that score. */
    rationale: string | null;
    /** The mark for each criterion, one entry per criterion of the rubric. */
    criterionGrades: CriterionGrade[] | null;
    /** Which provider marked it. */
    provider: string;
    /** Which model of that provider. */
    model: string;
    /** The version of the prompt that was used. */
    promptVersion: string;
    /** The version of the job shape that was used. */
    jobVersion: string;
}

/**
 * The evaluator port.
 *
 * The same shape as the generation provider, for the same reason: the grading must be testable
 * without a network, and the AI's mark must never be mistaken for a PM's mark.
 */
export interface EvaluationProvider {
    /** Mark an answer against a rubric. */
    evaluate(request: EvaluationRequest): Promise<EvaluationResponse>;
}

/** The DI token of the {@link EvaluationProvider} port. */
export const EVALUATION_PROVIDER = Symbol('E05_EVALUATION_PROVIDER');

/**
 * The evaluator that runs in the tests and locally.
 *
 * It marks the answer deterministically: the share of the criteria whose description appears in
 * the answer decides the score. It is a **mock**, not an approximation of a real model, and it
 * says so in the provider name it reports.
 */
@Injectable()
export class MockEvaluationProvider implements EvaluationProvider {
    readonly provider = 'mock-evaluator';
    readonly model = 'mock-evaluator-v1';

    async evaluate(request: EvaluationRequest): Promise<EvaluationResponse> {
        const total = request.criteria.reduce((sum, criterion) => sum + criterion.marks, 0);

        const grades = request.criteria.map((criterion, index) => {
            const mentioned = request.answer
                .toLowerCase()
                .includes(criterion.criterion.toLowerCase().split(' ')[0]);
            return {
                criterionIndex: index,
                marks: mentioned ? criterion.marks : 0,
                reason: mentioned
                    ? 'The answer mentions this criterion.'
                    : 'The answer does not mention this criterion.',
            };
        });

        const score = grades.reduce((sum, grade) => sum + grade.marks, 0);

        return {
            score: total ? score : null,
            rationale: 'Marked against each criterion of the rubric.',
            criterionGrades: grades,
            provider: this.provider,
            model: this.model,
            promptVersion: 'evaluation.v1',
            jobVersion: 'evaluation-job.v1',
        };
    }
}
