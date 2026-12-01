// Owner: E05. The generation job record of the learning module.
//
// A `LessonGenerationRecordDto` is a **job**, not a result. It says that the learning module asked a
// provider to produce something for a lesson, and how that job went. It never carries the thing
// that was produced: no quiz questions, no answer keys, no assignment instructions.
//
// ## The boundary this file protects
//
// The job row has one kind, and E05 owns the whole lifecycle of it:
//
// | kind | what E05 owns | what happens to the artifact |
// |---|---|---|
// | `ASSIGNMENT` | the whole lifecycle: job, draft, rubric, review, publish | E05 writes the assignment itself |
//
// `QUIZ` was removed from this vocabulary. E03 owns the course/expertise exam engine: E03's
// assessment module serves `expertiseVersion` intake and exam records, its published contracts are
// empty (`packages/contracts/src/assessment/index.ts` is `export {};`), and its module exports
// nothing E05 could call. The agreed handoff is one-directional — *"E05 mounts E03 exams"* (SRS
// integration handoffs) — so E05 **consumes** E03's exam components rather than writing job rows
// for them. No written E03 agreement authorises E05 to originate quiz generation jobs.
//
// If `QUIZ` is ever added back, it is E03's agreement that adds it, and it comes back as a
// request-to-E03, not as an E05 artifact.
//
// ## Why the request is versioned
//
// A lesson can be generated more than once — a manual re-run, a new lesson version, a retry after
// a provider outage. `version` is the attempt-number of the *content*, so the same lesson and kind
// always keep their history: `(lessonId, kind, version)` is unique, and `version` only ever goes
// up.
//
// ## Idempotency
//
// `sourceEventId` is the event that caused this job. One lesson-content event asks for **both** a
// quiz and an assignment, so the two jobs must not collide: uniqueness is on
// `(sourceEventId, kind)`, not on `sourceEventId` alone.
//
// A **manual** generation has no event, so `sourceEventId` is null. Postgres treats nulls as
// distinct, so a null `sourceEventId` constrains nothing and unlimited manual generations are
// allowed — `version` is what keeps them apart.

// -----------------------------------------------------------------------------
// The vocabulary
// -----------------------------------------------------------------------------

/**
 * What is being generated for a lesson.
 *
 * `ASSIGNMENT` is the only kind E05 generates. A quiz is E03's artifact: E05 mounts E03's exam
 * components rather than requesting them.
 */
export const LESSON_GENERATION_KINDS = ['ASSIGNMENT'] as const;
export type LessonGenerationKind = (typeof LESSON_GENERATION_KINDS)[number];

/**
 * Where a generation job stands.
 *
 * `SUCCEEDED` means the provider returned something that passed validation. It does **not** mean
 * the result was accepted: a generated assignment still waits for a PM (`PENDING_REVIEW` on
 * `LessonAssignmentStatus`).
 */
export const LESSON_GENERATION_STATUSES = [
  'PENDING',
  'PROCESSING',
  'VALIDATION_FAILED',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
] as const;
export type LessonGenerationStatus = (typeof LESSON_GENERATION_STATUSES)[number];

/**
 * The generation transitions, as rules rather than as data.
 *
 * There is deliberately **no** transition map exported here. A map would have to give an answer
 * for every status, and the accepted design does not answer for every status — an empty list
 * would silently read as "this status is terminal" even where the design never said so. The rules
 * are therefore written down, and what is not written down stays unwritten.
 *
 * ## Confirmed
 *
 * - `PENDING → PROCESSING` — the job was picked up.
 * - `PROCESSING → SUCCEEDED` — the provider answered and the answer passed validation.
 * - `PROCESSING → VALIDATION_FAILED` — the provider answered, but the answer did not pass
 *   validation.
 * - `PROCESSING → FAILED` — the provider erred or the call timed out.
 * - `PROCESSING → CANCELLED` — the job was cancelled while it ran.
 * - `VALIDATION_FAILED → PROCESSING` — a **retry**: the provider answered, but the answer did not
 *   pass validation, so the job is tried again. The number of retries is bounded by
 *   `maxAttempts`.
 *
 * ## Unresolved — do not assume an edge here
 *
 * - **Whether `FAILED → PROCESSING` is allowed.** The design names `FAILED` as a state that
 *   consumes an attempt and is retried, which suggests a retry edge exists, but no edge is stated.
 *   Whether a failed job may be tried again — and whether the retry is bounded by the same
 *   `maxAttempts` — is **not settled**.
 * - **Whether `SUCCEEDED` and `FAILED` are terminal.** Nothing in the design says they are.
 * - **Whether `PENDING → CANCELLED` is allowed.** `CANCELLED` is stated only as an outcome of
 *   `PROCESSING`; whether a job may be cancelled before it starts is **not settled**.
 *
 * A service that needs to enforce a transition must be given the rule explicitly; it must not
 * read one out of this file.
 */

// -----------------------------------------------------------------------------
// The generated content
// -----------------------------------------------------------------------------

/**
 * One thing the trainee is asked to hand in.
 *
 * A deliverable is a named artefact with a description of what it is. It is not a file: the files
 * a trainee actually attaches live in `AssignmentAttachment`.
 */
export interface AssignmentDeliverable {
  /** What the deliverable is called, e.g. 'Post-mortem note'. */
  title: string;
  /** What the deliverable should contain. */
  description: string;
}

/**
 * One file a trainee attached to a submission.
 *
 * The bytes are **not** in the contract: an attachment is a reference to stored content. The
 * storage mechanism is E04's (the lesson/course bucket), so this type carries only what E05
 * records about the attachment.
 */
export interface AssignmentAttachment {
  /** The name the file was uploaded under. */
  fileName: string;
  /** Where the file is stored. */
  filePath: string;
  /** The size of the file in bytes. */
  sizeBytes: number;
  /** The MIME type of the file, e.g. 'text/markdown'. */
  contentType: string;
}

/**
 * The AI's mark for one criterion of the rubric.
 *
 * `criterionIndex` points at the criterion in the rubric's `criteria` array, by position. The
 * rubric row is immutable, so the index is stable for as long as that rubric version exists.
 */
export interface CriterionGrade {
  /** The position of the criterion in the rubric's `criteria` array. */
  criterionIndex: number;
  /** The marks the AI gave for that criterion, out of the criterion's `marks`. */
  marks: number;
  /** Why the AI gave that mark. */
  reason: string;
}

/**
 * The assignment content a generation run produced.
 *
 * This is what the provider returned, already validated against the shape the assignment needs.
 * It becomes a draft `LessonAssignmentDto` plus its rubric — it is **not** a published
 * assignment, and it carries no status, no approval and no publication.
 */
export interface LessonAssignmentContent {
  /** What the trainee is asked to do. */
  instructions: string;
  /** What the trainee is asked to hand in, one item per deliverable. */
  deliverables: AssignmentDeliverable[];
  /** What the assignment is meant to achieve. */
  outcome: string;
  /** The marking rubric of this assignment version. */
  rubric: LessonAssignmentRubricContent;
}

/**
 * The rubric content a generation run produced.
 *
 * It carries the criteria and the total they are worth. The rubric **row** — with its id,
 * version and timestamps — is written by the service from this content.
 */
export interface LessonAssignmentRubricContent {
  /** The criteria, in the order they are marked. */
  criteria: LessonAssignmentCriterion[];
  /** The total the rubric is worth: the sum of the criteria's `marks`. */
  totalMarks: number;
}

/**
 * One marking criterion of a rubric.
 *
 * `marks` is what the criterion is **worth**; `weight` is how much of the rubric it counts for
 * when the AI scores an answer. The two are not the same thing and must not be added together:
 * `marks` sums to `totalMarks`, and `weight` sums to 1.
 *
 * **Visibility is not settled.** Whether the criterion's `description` — the description of a good
 * answer — is shown to a trainee is an open question for E11. Until E11 decides it, this type is
 * the PM-side shape; see `LessonRubricTraineeDto` for what a trainee is given.
 */
export interface LessonAssignmentCriterion {
  /** What the criterion is called, e.g. 'Explains the failure mode'. */
  criterion: string;
  /** What a good answer to this criterion looks like. */
  description: string;
  /** What this criterion is worth. The sum over all criteria is the rubric's `totalMarks`. */
  marks: number;
  /**
   * How much of the rubric this criterion counts for, from 0 to 1. Relative weighting for AI
   * scoring only — it is **not** additive and it does not have to agree with `marks`. The sum
   * over all criteria is 1.
   */
  weight: number;
}

// -----------------------------------------------------------------------------
// The job record
// -----------------------------------------------------------------------------

/**
 * One generation job for one lesson.
 *
 * This is the job, not the result. Nothing here is an instruction, a rubric or an answer — those
 * live in the artifact that E05 writes from `LessonGenerationResult`.
 */
export interface LessonGenerationRecordDto {
  id: string;
  workspaceId: string;
  /** The lesson the content is for. */
  lessonId: string;
  /** What is being generated. `ASSIGNMENT` is E05's own artifact. */
  kind: LessonGenerationKind;
  /** The version of the content for this `(lessonId, kind)`. It only ever goes up. */
  version: number;
  /** Where the job stands. */
  status: LessonGenerationStatus;
  /** How many times the provider has been called for this job. */
  attempts: number;
  /**
   * How many times the provider may be called for this job. A provider error or a validation
   * failure consumes one attempt; the job stops when the attempts are used up.
   *
   * This is **not** the trainee's submission limit — that is `maxSubmissions` on
   * `LessonAssignmentDto`. The two fields have separate meanings and separate owners.
   */
  maxAttempts: number;
  /**
   * Why the job failed, in the provider's own words. null when it has not failed.
   *
   * **PM-only.** This is the raw provider message: it may name internal hosts, model ids and
   * prompt fragments. It must not reach a trainee, and what a client is allowed to see instead of
   * it is an open question for E11.
   */
  lastError: string | null;
  /** Which provider produced the content, e.g. 'openrouter'. */
  provider: string;
  /** Which model of that provider, e.g. 'openai/gpt-4o-mini'. */
  model: string;
  /** Which version of the prompt was used. */
  promptVersion: string;
  /** Which version of the job shape was used. */
  jobVersion: string;
  /**
   * The hash of the lesson content the job was run against. It is how a re-run is told apart from
   * a repeat of the same input, and it is **not** the same hash as the one on an evaluation.
   *
   * **PM-only.**
   */
  contentHash: string | null;
  /**
   * The event that caused this job, when there was one. null for a manual generation.
   *
   * One event causes at most one job per kind, so `(sourceEventId, kind)` is unique.
   */
  sourceEventId: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * The generation record as a **PM** sees it.
 *
 * This is the full job row. It is a server-side shape: the API returns it only on PM routes.
 */
export interface LessonGenerationRecordPmDto extends LessonGenerationRecordDto {}

/**
 * The generation record as a **trainee** sees it.
 *
 * The provider's own words, the provider's identity and the content hash are PM information: a
 * trainee sees that their lesson is being prepared, not how the job went internally. The
 * trainee-facing shape therefore carries only what the trainee may read.
 *
 * `lastError` is excluded rather than emptied, so a trainee-facing payload **cannot** carry a
 * provider message by accident.
 */
export type LessonGenerationRecordTraineeDto = Omit<
  LessonGenerationRecordPmDto,
  'lastError' | 'provider' | 'model' | 'promptVersion' | 'jobVersion' | 'contentHash'
>;

// -----------------------------------------------------------------------------
// Asking for a generation
// -----------------------------------------------------------------------------

/**
 * The request to run a generation for a lesson.
 *
 * **This is an internal service-call shape, never an HTTP body.**
 *
 * It carries no `workspaceId`: identity comes only from `req.user` (`docs/architecture.md` §3.3
 * rule 7), and the service reads the workspace from there. A caller-supplied workspace would let a
 * caller name a workspace it does not belong to.
 *
 * It carries no `version` either: the server assigns the next unused version for
 * `(lessonId, kind)`. A caller-chosen version would let a caller collide with, or overwrite, an
 * earlier job.
 *
 * `lessonContent` and `lessonTitle` describe the lesson the run is based on. **Where they come
 * from is not settled**: the lesson body lives behind E04's storage service, which does not
 * currently export anything E05 can call, and E04 has no lesson-update endpoint. Until that is
 * resolved, the caller of this shape supplies the content, and the hash of that content is what
 * `LessonGenerationRecordDto.contentHash` records. See the open question in the PR description.
 */
export interface LessonGenerationRequest {
  /** The lesson the content is for. */
  lessonId: string;
  /** What is being generated. */
  kind: LessonGenerationKind;
  /** The event that caused this run, or null for a manual one. */
  sourceEventId: string | null;
  /** The lesson content the run is based on. */
  lessonContent: string;
  /** The lesson title, so the provider can name what it is generating. */
  lessonTitle: string;
}

/**
 * What a generation run produced.
 *
 * The shape of `content` depends on the kind. For `ASSIGNMENT` it is a
 * `LessonAssignmentContent`: the instructions, the deliverables, the outcome and the rubric. It
 * is **never** a question set with answer keys.
 */
export interface LessonGenerationResult {
  kind: LessonGenerationKind;
  /** The generated content, validated against the shape the kind requires. */
  content: LessonAssignmentContent;
  /** The provider that produced it. */
  provider: string;
  /** The model of that provider. */
  model: string;
  /** The version of the prompt that was used. */
  promptVersion: string;
  /** The version of the job shape that was used. */
  jobVersion: string;
  /** The hash of the lesson content the run was based on. */
  contentHash: string;
}
