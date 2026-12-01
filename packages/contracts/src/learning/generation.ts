// Owner: E05. The generation job record of the learning module.
//
// A `GenerationRecordDto` is a **job**, not a result. It says that the learning module asked a
// provider to produce something for a lesson, and how that job went. It never carries the thing
// that was produced: no quiz questions, no answer keys, no assignment instructions.
//
// ## The boundary this file protects
//
// The job row has two kinds, and only one of them is E05's to finish:
//
// | kind | what E05 owns | what happens to the artifact |
// |---|---|---|
// | `ASSIGNMENT` | the whole lifecycle: job, draft, rubric, review, publish | E05 writes the assignment itself |
// | `QUIZ` | **only the job row** | E03 owns the artifact: the question set, the questions, the options, the attempt |
//
// E05 never writes E03's quiz tables (`QuestionSet`, `Question`, `QuestionOption`, `Attempt`,
// `Response`, `Appeal`) and never reads an answer key out of them. A `QUIZ` job row says only
// that a quiz was requested and how the request went; E03 decides whether a question set exists
// and what it says. E05's `attempts` and `status` on a `QUIZ` row describe E05's retries of its
// own request, and nothing else.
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
 * `QUIZ` is a **request to E03**, never E05's own artifact. See the boundary note above.
 */
export const GENERATION_KINDS = ['QUIZ', 'ASSIGNMENT'] as const;
export type GenerationKind = (typeof GENERATION_KINDS)[number];

/**
 * Where a generation job stands.
 *
 * `SUCCEEDED` means the provider returned something that passed validation. It does **not** mean
 * the result was accepted: a generated assignment still waits for a PM (`PENDING_REVIEW` on
 * `AssignmentStatus`), and a generated quiz still waits for E03 to own the artifact.
 */
export const GENERATION_STATUSES = [
  'PENDING',
  'PROCESSING',
  'VALIDATION_FAILED',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
] as const;
export type GenerationStatus = (typeof GENERATION_STATUSES)[number];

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
// The job record
// -----------------------------------------------------------------------------

/**
 * One generation job for one lesson.
 *
 * This is the job, not the result. Nothing here is a question, an option, an answer key or an
 * assignment body — those live in the artifact that the owner of the kind writes.
 */
export interface GenerationRecordDto {
  id: string;
  workspaceId: string;
  /** The lesson the content is for. */
  lessonId: string;
  /** What is being generated. `QUIZ` is a request to E03, not an E05 artifact. */
  kind: GenerationKind;
  /** The version of the content for this `(lessonId, kind)`. It only ever goes up. */
  version: number;
  /** Where the job stands. */
  status: GenerationStatus;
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
  /** Why the job failed, in the provider's own words. null when it has not failed. */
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

// -----------------------------------------------------------------------------
// Asking for a generation
// -----------------------------------------------------------------------------

/**
 * The request to run a generation for a lesson.
 *
 * `sourceEventId` is null for a manual run. `version` is chosen by the caller and must be the
 * next unused version for `(lessonId, kind)`, so a repeat of the same input cannot overwrite an
 * earlier job.
 */
export interface GenerationRequest {
  workspaceId: string;
  lessonId: string;
  kind: GenerationKind;
  version: number;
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
 * The shape of `content` depends on the kind: an assignment draft for `ASSIGNMENT`, and — for
 * `QUIZ` — only what E03 will accept as the input to its own quiz. It is **never** a question set
 * with answer keys.
 */
export interface GenerationResult {
  kind: GenerationKind;
  /** The generated content, validated against the shape the kind requires. */
  content: unknown;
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
