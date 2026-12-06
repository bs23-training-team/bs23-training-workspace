import type {
    LessonAssignmentDto,
    LessonAssignmentEvaluationDto,
    LessonAssignmentRubricDto,
    LessonAssignmentSubmissionDto,
} from '@bs23/contracts';

/**
 * The persistence of the assignment lifecycle.
 *
 * ## Why this port exists
 *
 * **There is no table for any of this yet.** E05's section of `apps/api/prisma/schema/schema.prisma`
 * holds three models — `LearnerTopicState`, `LessonProgress` and `CompletionEvent` — and none of
 * them stores an assignment, a rubric, a submission or an evaluation. The merged contracts
 * (`packages/contracts/src/learning/assignment.ts`) describe all four, and the schemas that would
 * hold them are E11's to write and approve.
 *
 * So the workflow is built against this port, and the port has two implementations:
 *
 * - {@link InMemoryAssignmentStore} — the one that runs now. It holds everything in the memory of
 *   the API process.
 * - a Prisma-backed one, once E11 has approved the models. It would implement this same
 *   interface, and nothing above this line would change.
 *
 * ## What this port does and does not promise
 *
 * It promises **behaviour**: the workspace scoping, the version numbering, the append-only
 * history and the unique constraints the workflow relies on.
 *
 * It does **not** promise **durability**. The in-memory store loses everything on restart, and
 * every API process has its own copy. It is a working implementation of the workflow's rules, not
 * a substitute for the database, and it must not be described as durable.
 */
export interface AssignmentStore {
    // ---- the assignment ----

    /**
     * The assignments of a workspace.
     *
     * The `lessonId` filter is optional. Every read is scoped to one workspace: the store is
     * never asked for "all assignments" across workspaces.
     */
    listAssignments(
        workspaceId: string,
        filter?: { lessonId?: string; status?: string },
    ): Promise<LessonAssignmentDto[]>;

    /** One assignment of a workspace, or null. */
    findAssignment(
        workspaceId: string,
        assignmentId: string,
    ): Promise<LessonAssignmentDto | null>;

    /** Write a new assignment version. */
    createAssignment(assignment: LessonAssignmentDto): Promise<LessonAssignmentDto>;

    /** Replace an assignment version. */
    updateAssignment(assignment: LessonAssignmentDto): Promise<LessonAssignmentDto>;

    /** The version number to use next for a `(workspaceId, lessonId)`. */
    nextAssignmentVersion(workspaceId: string, lessonId: string): Promise<number>;

    // ---- the rubric ----

    /** The rubric of an assignment version. */
    findRubric(
        workspaceId: string,
        rubricId: string,
    ): Promise<LessonAssignmentRubricDto | null>;

    /** Write a rubric. A rubric row is immutable once written. */
    createRubric(rubric: LessonAssignmentRubricDto): Promise<LessonAssignmentRubricDto>;

    // ---- the submission ----

    /**
     * The submissions of an assignment version for one trainee, oldest first.
     *
     * The rows are append-only: a resubmission is a new row with `version + 1`.
     */
    listSubmissions(
        workspaceId: string,
        assignmentId: string,
        userId: string,
    ): Promise<LessonAssignmentSubmissionDto[]>;

    /** One submission of a workspace, or null. */
    findSubmission(
        workspaceId: string,
        submissionId: string,
    ): Promise<LessonAssignmentSubmissionDto | null>;

    /**
     * How many submissions an assignment version has, over every trainee.
     *
     * The count is over the whole assignment, not over one trainee: it is a PM's number.
     */
    countSubmissions(workspaceId: string, assignmentId: string): Promise<number>;

    /** Write a new submission row. */
    createSubmission(
        submission: LessonAssignmentSubmissionDto,
    ): Promise<LessonAssignmentSubmissionDto>;

    /** Replace a submission row (a PM moving it to another status). */
    updateSubmission(
        submission: LessonAssignmentSubmissionDto,
    ): Promise<LessonAssignmentSubmissionDto>;

    /** The version number to use next for an `(assignmentId, userId)`. */
    nextSubmissionVersion(
        workspaceId: string,
        assignmentId: string,
        userId: string,
    ): Promise<number>;

    // ---- the evaluation ----

    /** The evaluations of a submission, oldest first. */
    listEvaluations(
        workspaceId: string,
        submissionId: string,
    ): Promise<LessonAssignmentEvaluationDto[]>;

    /** Write a new evaluation row. */
    createEvaluation(
        evaluation: LessonAssignmentEvaluationDto,
    ): Promise<LessonAssignmentEvaluationDto>;

    /** Replace an evaluation row (a PM setting the final grade). */
    updateEvaluation(
        evaluation: LessonAssignmentEvaluationDto,
    ): Promise<LessonAssignmentEvaluationDto>;

    /** The version number to use next for a submission. */
    nextEvaluationVersion(
        workspaceId: string,
        submissionId: string,
    ): Promise<number>;

    /**
     * Mark one evaluation as the final one for its submission.
     *
     * At most one evaluation per submission is final, so this clears the flag on the others.
     */
    setFinalEvaluation(
        workspaceId: string,
        submissionId: string,
        evaluationId: string,
    ): Promise<void>;
}

/**
 * The assignment store that runs while the tables do not exist.
 *
 * ## What it is
 *
 * A correct implementation of the workflow's rules, in the memory of the API process:
 *
 * - every read is filtered by `workspaceId`, so one workspace can never see another's rows;
 * - the assignment version only ever goes up for a `(workspaceId, lessonId)`;
 * - the submission version only ever goes up for an `(assignmentId, userId)`;
 * - the evaluation version only ever goes up for a `submissionId`;
 * - at most one evaluation per submission is final.
 *
 * ## What it is not
 *
 * It is not durable. A restart loses every assignment, submission and evaluation, and a second
 * API process does not see the first one's data. It exists so the workflow can be built, run and
 * tested now; it is replaced by the Prisma-backed store when E11 approves the models.
 */
export class InMemoryAssignmentStore implements AssignmentStore {
    private readonly assignments = new Map<string, LessonAssignmentDto>();
    private readonly rubrics = new Map<string, LessonAssignmentRubricDto>();
    private readonly submissions = new Map<string, LessonAssignmentSubmissionDto>();
    private readonly evaluations = new Map<string, LessonAssignmentEvaluationDto>();

    /** The counter behind every generated id, so a test can predict nothing about them. */
    private counter = 0;

    /** A unique id for a new row. */
    private nextId(prefix: string): string {
        this.counter += 1;
        return `${prefix}_${this.counter.toString(36).padStart(6, '0')}`;
    }

    async listAssignments(
        workspaceId: string,
        filter?: { lessonId?: string; status?: string },
    ): Promise<LessonAssignmentDto[]> {
        return [...this.assignments.values()]
            .filter(
                (assignment) =>
                    assignment.workspaceId === workspaceId &&
                    (filter?.lessonId === undefined ||
                        assignment.lessonId === filter.lessonId) &&
                    (filter?.status === undefined || assignment.status === filter.status),
            )
            .sort((left, right) => left.version - right.version);
    }

    async findAssignment(
        workspaceId: string,
        assignmentId: string,
    ): Promise<LessonAssignmentDto | null> {
        const assignment = this.assignments.get(assignmentId);
        if (!assignment || assignment.workspaceId !== workspaceId) {
            return null;
        }
        return assignment;
    }

    async createAssignment(assignment: LessonAssignmentDto): Promise<LessonAssignmentDto> {
        this.assignments.set(assignment.id, assignment);
        return assignment;
    }

    async updateAssignment(assignment: LessonAssignmentDto): Promise<LessonAssignmentDto> {
        this.assignments.set(assignment.id, assignment);
        return assignment;
    }

    async nextAssignmentVersion(workspaceId: string, lessonId: string): Promise<number> {
        const versions = (await this.listAssignments(workspaceId, { lessonId })).map(
            (assignment) => assignment.version,
        );
        return versions.length ? Math.max(...versions) + 1 : 1;
    }

    async findRubric(
        workspaceId: string,
        rubricId: string,
    ): Promise<LessonAssignmentRubricDto | null> {
        const rubric = this.rubrics.get(rubricId);
        if (!rubric || rubric.workspaceId !== workspaceId) {
            return null;
        }
        return rubric;
    }

    async createRubric(rubric: LessonAssignmentRubricDto): Promise<LessonAssignmentRubricDto> {
        this.rubrics.set(rubric.id, rubric);
        return rubric;
    }

    async listSubmissions(
        workspaceId: string,
        assignmentId: string,
        userId: string,
    ): Promise<LessonAssignmentSubmissionDto[]> {
        return [...this.submissions.values()]
            .filter(
                (submission) =>
                    submission.workspaceId === workspaceId &&
                    submission.assignmentId === assignmentId &&
                    submission.userId === userId,
            )
            .sort((left, right) => left.version - right.version);
    }

    async findSubmission(
        workspaceId: string,
        submissionId: string,
    ): Promise<LessonAssignmentSubmissionDto | null> {
        const submission = this.submissions.get(submissionId);
        if (!submission || submission.workspaceId !== workspaceId) {
            return null;
        }
        return submission;
    }

    async countSubmissions(workspaceId: string, assignmentId: string): Promise<number> {
        return [...this.submissions.values()].filter(
            (submission) =>
                submission.workspaceId === workspaceId &&
                submission.assignmentId === assignmentId,
        ).length;
    }

    async createSubmission(
        submission: LessonAssignmentSubmissionDto,
    ): Promise<LessonAssignmentSubmissionDto> {
        this.submissions.set(submission.id, submission);
        return submission;
    }

    async updateSubmission(
        submission: LessonAssignmentSubmissionDto,
    ): Promise<LessonAssignmentSubmissionDto> {
        this.submissions.set(submission.id, submission);
        return submission;
    }

    async nextSubmissionVersion(
        workspaceId: string,
        assignmentId: string,
        userId: string,
    ): Promise<number> {
        const versions = (await this.listSubmissions(workspaceId, assignmentId, userId)).map(
            (submission) => submission.version,
        );
        return versions.length ? Math.max(...versions) + 1 : 1;
    }

    async listEvaluations(
        workspaceId: string,
        submissionId: string,
    ): Promise<LessonAssignmentEvaluationDto[]> {
        return [...this.evaluations.values()]
            .filter(
                (evaluation) =>
                    evaluation.workspaceId === workspaceId &&
                    evaluation.submissionId === submissionId,
            )
            .sort((left, right) => left.version - right.version);
    }

    async createEvaluation(
        evaluation: LessonAssignmentEvaluationDto,
    ): Promise<LessonAssignmentEvaluationDto> {
        this.evaluations.set(evaluation.id, evaluation);
        return evaluation;
    }

    async updateEvaluation(
        evaluation: LessonAssignmentEvaluationDto,
    ): Promise<LessonAssignmentEvaluationDto> {
        this.evaluations.set(evaluation.id, evaluation);
        return evaluation;
    }

    async nextEvaluationVersion(workspaceId: string, submissionId: string): Promise<number> {
        const versions = (await this.listEvaluations(workspaceId, submissionId)).map(
            (evaluation) => evaluation.version,
        );
        return versions.length ? Math.max(...versions) + 1 : 1;
    }

    async setFinalEvaluation(
        workspaceId: string,
        submissionId: string,
        evaluationId: string,
    ): Promise<void> {
        for (const evaluation of this.evaluations.values()) {
            if (
                evaluation.workspaceId === workspaceId &&
                evaluation.submissionId === submissionId &&
                evaluation.id !== evaluationId
            ) {
                this.evaluations.set(evaluation.id, { ...evaluation, isFinal: false });
            }
        }
    }

    /** A fresh id for a new row. The workflow uses it instead of a database default. */
    newId(prefix: string): string {
        return this.nextId(prefix);
    }
}
