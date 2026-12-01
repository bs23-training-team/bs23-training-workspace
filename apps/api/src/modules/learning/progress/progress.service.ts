import { Inject, Injectable } from '@nestjs/common';

import type { LessonAssignmentStatus } from '@bs23/contracts';

import type { AssignmentStore } from '../assignment/assignment-store.port.js';

/**
 * The assignment and quiz results of one trainee, rolled into a progress view.
 *
 * ## What this is for
 *
 * The roadmap (FR-LRN-03) reports two different numbers: **content completion**, which is the
 * lessons that are done, and **verified mastery**, which is the topics a PM has verified. The
 * assignment and quiz results belong to the second family: a trainee has *submitted* work and a
 * PM has *graded* it, and that is evidence the roadmap can carry — but it is not mastery.
 *
 * This service therefore reports three things and keeps them apart:
 *
 * | number | what it counts |
 * |---|---|
 * | `assignmentsAssigned` | published assignments the trainee may answer |
 * | `assignmentsSubmitted` | assignments the trainee has answered at least once |
 * | `assignmentsGraded` | assignments whose latest submission carries a final PM mark |
 *
 * ## The rule this service does not break
 *
 * **A grade is not a mastery.** `mastered` is never counted here. The roadmap's `masteryPct` is
 * computed from `LearnerTopicState.state === 'MASTERED'`, and that state is the PM's to set
 * through the roadmap's own rules. An assignment that has been graded tells us the trainee did
 * the work and how it was marked; it does not tell us the topic was mastered, and this service
 * does not pretend otherwise.
 *
 * ## Why this is a service and not a controller
 *
 * architecture.md §3.3: the controller is thin, the service owns the rules. The rules here are
 * the workspace scoping, the "latest submission wins" rule from the assignment contract, and the
 * "only a final evaluation counts" rule.
 */
@Injectable()
export class ProgressService {
    constructor(
        @Inject('E05_ASSIGNMENT_STORE') private readonly store: AssignmentStore,
    ) {}

    /**
     * The assignment results of one trainee in one workspace.
     *
     * The trainee is identified by `userId`, which is the same id the assignment rows use, so
     * the counts are the trainee's own rows and no one else's.
     */
    async getAssignmentProgress(
        workspaceId: string,
        userId: string,
    ): Promise<AssignmentProgress> {
        const assignments = await this.store.listAssignments(workspaceId);

        const views: AssignmentProgressView[] = [];

        for (const assignment of assignments) {
            // Only a published assignment is the trainee's to answer, so only a published
            // assignment counts as assigned.
            if (assignment.status !== 'APPROVED' || !assignment.publishedAt) {
                continue;
            }

            const submissions = await this.store.listSubmissions(
                workspaceId,
                assignment.id,
                userId,
            );

            // The current submission for an `(assignmentId, userId)` is the one with the highest
            // `version` (the assignment contract). The status of the *latest* submission is the
            // trainee's current standing on that assignment.
            const latest = submissions.at(-1);

            let grade: number | null = null;
            let feedback: string | null = null;
            let gradedAt: string | null = null;

            if (latest) {
                const evaluations = await this.store.listEvaluations(workspaceId, latest.id);
                // Only the final grading counts. An AI evaluation that a PM has not confirmed
                // carries no `pmScore` and is not final, so it never contributes here.
                const final = evaluations.find((evaluation) => evaluation.isFinal);
                if (final) {
                    grade = final.pmScore;
                    feedback = final.feedback;
                    gradedAt = final.evaluatedAt;
                }
            }

            views.push({
                assignmentId: assignment.id,
                lessonId: assignment.lessonId,
                version: assignment.version,
                status: assignment.status,
                dueDate: assignment.dueDate,
                submitted: latest !== undefined,
                submissionStatus: latest?.status ?? null,
                submissionVersion: latest?.version ?? null,
                grade,
                feedback,
                gradedAt,
            });
        }

        const assigned = views.length;
        const submitted = views.filter((view) => view.submitted).length;
        const graded = views.filter((view) => view.grade !== null).length;

        return {
            assignments: views,
            totals: {
                assigned,
                submitted,
                graded,
                // The share of the assigned assignments that carry a final PM mark, 0-100.
                gradedPct: assigned > 0 ? Math.round((graded / assigned) * 100) : 0,
            },
        };
    }
}

/** One assignment, as the progress view reports it. */
export interface AssignmentProgressView {
    assignmentId: string;
    lessonId: string;
    version: number;
    status: LessonAssignmentStatus;
    dueDate: string | null;
    /** True when the trainee has answered the assignment at least once. */
    submitted: boolean;
    /** The status of the trainee's latest submission. null when nothing was submitted. */
    submissionStatus: 'SUBMITTED' | 'UNDER_REVIEW' | 'GRADED' | 'RETURNED' | null;
    /** The attempt number of the latest submission. null when nothing was submitted. */
    submissionVersion: number | null;
    /** The final PM mark. null when the work is not graded yet. */
    grade: number | null;
    /** The feedback the PM gave. null when there is none. */
    feedback: string | null;
    /** When the work was graded, as an ISO string. null when it is not graded. */
    gradedAt: string | null;
}

/** The assignment results of one trainee. */
export interface AssignmentProgress {
    assignments: AssignmentProgressView[];
    totals: {
        /** The published assignments the trainee may answer. */
        assigned: number;
        /** The assignments the trainee has answered at least once. */
        submitted: number;
        /** The assignments whose latest submission carries a final PM mark. */
        graded: number;
        /** The share of the assigned assignments that carry a final PM mark, 0-100. */
        gradedPct: number;
    };
}
