import { Injectable } from '@nestjs/common';

/**
 * The request E05 makes of E03 to turn a quiz batch into a question set.
 *
 * ## The ownership boundary, stated plainly
 *
 * **E05 does not create E03's rows.** `QuestionSet`, `Question`, `QuestionOption`, `Attempt` and
 * `Response` are E03's models, in E03's section of the schema, and E05 writes none of them. E05
 * produces the *content* of a batch; E03 decides whether it becomes a question set.
 *
 * The direction of the flow is therefore a **request**, not a write. E05 asks E03 to create a
 * question set from a batch, and E03 applies its own rules: whether the topic may have a quiz at
 * all (SRS COURSE-03: *"no invented exams for courses without published question sets"*), whether
 * the questions are admissible, how the set is versioned, and who may take it.
 *
 * ## Why this is a port and not a service call
 *
 * **E03 exports nothing that E05 can call.** `AssessmentModule` in
 * `apps/api/src/modules/assessment/assessment.module.ts` has no `exports:` array, and
 * `packages/contracts/src/assessment/index.ts` is `export {};`. So there is no importable
 * provider and no published type to depend on. Writing the DTOs here — as E05's own request
 * shape — is what makes the integration possible without E03's agreement on a shared contract,
 * which E05 is not authorised to create unilaterally.
 *
 * When E03 publishes a request-to-create service, the adapter below binds to it and the DTOs
 * either become the shared contract or are mapped onto it. **Nothing above this line changes.**
 *
 * ## What E03 has to provide for this to go live
 *
 * A service exported from `AssessmentModule`, with a method of this shape:
 *
 * ```ts
 * createQuestionSet(workspaceId: string, request: QuizSetRequest): Promise<QuizSetReceipt>
 * ```
 *
 * It must create the `QuestionSet`, its `Question` rows and its `QuestionOption` rows, honouring
 * `QuestionSet.attemptLimit`, `durationMin` and `contentVersion`, and it must decide — not E05 —
 * whether the request is admissible.
 */

/** Who is asking E03 for a question set. */
export interface QuizSetActor {
    /** The account id of the caller. */
    accountId: string;
    /** The workspace everything is scoped to. */
    workspaceId: string;
    /** The role of the caller. A question set is created by a PM. */
    role: 'PM' | 'USER';
}

/**
 * The kind of question set E03 is being asked for.
 *
 * E03's own `QuestionSetType` has `SUBTOPIC`, `FULL_TOPIC` and `COURSE_FINAL`. An E05 lesson quiz
 * is a quiz of a topic, so it is `FULL_TOPIC`.
 */
export const QUIZ_SET_TYPE = 'FULL_TOPIC' as const;

/**
 * The source of the question set.
 *
 * E03's own `QuestionSetSource` has `AI_DRAFT` and `APPROVED_POOL`. A batch E05 generated and
 * E03 has not yet approved is an `AI_DRAFT`; it becomes `APPROVED_POOL` when E03's own review
 * accepts it. E05 states the request; E03 decides what it becomes.
 */
export const QUIZ_SET_SOURCE = 'AI_DRAFT' as const;

/** One option of a question, as E05 offers it to E03. */
export interface QuizSetOptionRequest {
    /** The label of the option: 'A', 'B', 'C' or 'D'. */
    label: string;
    /** The text of the option. */
    text: string;
    /** Whether this option is the correct one. Exactly one option per question is. */
    isCorrect: boolean;
}

/** One question of a batch, as E05 offers it to E03. */
export interface QuizSetQuestionRequest {
    /** The kind of question: 'THEORETICAL' or 'ANALYTICAL'. */
    category: string;
    /** The text of the question. */
    text: string;
    /** The four options, in order. */
    options: QuizSetOptionRequest[];
    /** The label of the correct option. */
    correctOption: string;
    /** The marks the question is worth. Always 1. */
    marks: number;
    /** Why the correct option is correct. */
    explanation: string;
}

/**
 * The request E05 makes of E03.
 *
 * It carries the content of the batch and the identity of the lesson it was made from. It does
 * **not** carry a workspace: identity comes from the session (docs/architecture.md §3.3 rule 7),
 * and E03 reads the workspace from the actor.
 */
export interface QuizSetRequest {
    /** The lesson the questions are about. */
    lessonId: string;
    /** The course the lesson belongs to. */
    courseId: string;
    /** The topic (module) the question set belongs to. */
    moduleId: string;
    /** The title of the question set. */
    title: string;
    /** The kind of question set E03 is being asked for. */
    type: typeof QUIZ_SET_TYPE;
    /** The source of the question set. */
    source: typeof QUIZ_SET_SOURCE;
    /** How long the quiz may take, in minutes. */
    durationMin: number;
    /** How many times the quiz may be attempted. */
    attemptLimit: number;
    /**
     * The version of the content the question set is made from.
     *
     * E03's `QuestionSet.contentVersion` column holds exactly this, and it is unused today. E05
     * puts the SHA-256 of the lesson markdown in it, so a question set is bound to the text it
     * was made from: when E04 overwrites that text, the version no longer matches.
     */
    contentVersion: string;
    /** The questions, in order. */
    questions: QuizSetQuestionRequest[];
}

/**
 * What E03 says it did with the request.
 *
 * The receipt is E03's, not E05's: it says which question set now holds the questions.
 */
export interface QuizSetReceipt {
    /** The id of the `QuestionSet` E03 created. */
    questionSetId: string;
    /** The content version E03 recorded. */
    contentVersion: string;
    /** How many questions the set holds. */
    questionCount: number;
    /** When E03 created it. */
    createdAt: string;
}

/**
 * The port through which E05 asks E03 to create a question set.
 *
 * The DI token is {@link QUIZ_SET_REQUEST_PORT}, so a test can supply a mock without touching
 * E03.
 */
export interface QuizSetRequestPort {
    /**
     * Ask E03 to create a question set from a batch.
     *
     * It must not resolve with a question set that E05 wrote itself: the only implementation
     * that may satisfy this port is one that goes through E03's own service.
     */
    createQuestionSet(
        actor: QuizSetActor,
        request: QuizSetRequest,
    ): Promise<QuizSetReceipt>;
}

/** The DI token of the {@link QuizSetRequestPort} port. */
export const QUIZ_SET_REQUEST_PORT = Symbol('E05_QUIZ_SET_REQUEST_PORT');

/**
 * The quiz set request that runs until E03 exports a create-question-set service.
 *
 * ## What it is
 *
 * A deterministic, in-memory implementation of {@link QuizSetRequestPort}. It records the
 * requests it is given and hands back a receipt for each, so the E05 side of the integration can
 * be built, run and tested now.
 *
 * ## What it is not
 *
 * It is **not** an E03 implementation and it does not replace one. The `QuestionSet`,
 * `Question` and `QuestionOption` rows in E03's schema section remain E03's, and this file
 * creates no table, no migration and no duplicate model. When E03 exports its service, the
 * adapter swaps to it and this file goes away.
 */
@Injectable()
export class InMemoryQuizSetRequestPort implements QuizSetRequestPort {
    /**
     * The requests that were made.
     *
     * The key is the workspace **and** the content version. The content version is the SHA-256 of
     * the lesson the questions were written from, and two lessons may well hash to the same value
     * — the same lesson in two workspaces, for instance — so the workspace is part of the key.
     * Without it, one workspace's request would overwrite another's.
     */
    private readonly requests = new Map<string, QuizSetRequest>();

    private counter = 0;

    /** The requests that were made. A test uses it to check what E05 asked for. */
    recordedRequests(): QuizSetRequest[] {
        return [...this.requests.values()];
    }

    async createQuestionSet(
        actor: QuizSetActor,
        request: QuizSetRequest,
    ): Promise<QuizSetReceipt> {
        this.counter += 1;
        this.requests.set(this.requestKey(actor.workspaceId, request.contentVersion), request);

        return {
            questionSetId: `qs_${this.counter.toString(36).padStart(6, '0')}`,
            contentVersion: request.contentVersion,
            questionCount: request.questions.length,
            createdAt: new Date().toISOString(),
        };
    }

    /** The key a request is stored under. */
    private requestKey(workspaceId: string, contentVersion: string): string {
        return `${workspaceId}::${contentVersion}`;
    }
}
