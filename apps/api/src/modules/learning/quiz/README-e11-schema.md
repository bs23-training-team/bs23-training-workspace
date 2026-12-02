# E11 schema work needed by the E05 quiz batch

**Owner of this document:** E05. **The owner of the change:** E11.

E05 does not edit `apps/api/prisma/schema/schema.prisma` and does not write a migration. This
document states exactly what E11 has to change, and why, so the change can be reviewed on its own
merits.

## Why E05 needs it

E05 generates a batch of fifteen questions from a lesson: eight `THEORETICAL` and seven
`ANALYTICAL`, four options `A` to `D`, exactly one correct answer, one mark each, with an
explanation. E05 validates all of that and hands the batch to E03 as a request.

E03's schema can hold a question set, but three things the requirement states have nowhere to go.
Until they do, E03 cannot create a question set that satisfies the requirement, and the batch has
to live in E05's own request shape.

## The exact changes

### 1. `Question.category` — the kind of question

```prisma
model Question {
  // ... the existing fields ...
  /// The kind of question: THEORETICAL or ANALYTICAL.
  /// E05's own categories for a course lesson quiz; they are not E03's
  /// `ExpertiseQuestionCategory`.
  category String?
}
```

**Why a string and not an enum.** E05's two categories are its own, and E03 already owns an enum
with different members (`ExpertiseQuestionCategory = THEORY | ANALYSIS | PROBLEM_SOLVING |
PSEUDOCODE`). Adding a second enum for the same idea in the same schema is worse than a nullable
string that the application validates. If E03 would rather have an enum, E03 owns that decision —
E05 asks for the column and the values, not for the type.

**Why nullable.** The expertise questions already in the schema have no category, and E05 does not
write them. A non-null column would need a backfill for rows E05 must not touch.

### 2. `Question.explanation` — why the answer is correct

```prisma
model Question {
  // ... the existing fields ...
  /// Why the correct option is correct. Shown to the learner after the attempt is marked.
  explanation String? @db.Text
}
```

**Where the explanation goes.** On the **question**, not on the option. The requirement is one
explanation per question ("include answer and explanation"), and it explains the correct answer
against the distractors — so it is a property of the question as a whole.

**Why nullable.** The expertise questions already in the schema have no explanation, and E05 does
not write them.

**Why `String` and not `Json`.** The explanation is one piece of prose. The `Answer` column of
`QuestionOption` and the `aiRationale` of `Response` are prose too.

### 3. `Question.marks` — what the question is worth

```prisma
model Question {
  // ... the existing fields ...
  /// What the question is worth. E05's lesson quiz is one mark per question.
  marks Int @default(1)
}
```

**Why a default of 1.** Every question E05 generates is worth one mark, and a question with no
explicit marks is worth one mark in every other quiz too. A default keeps the existing rows
correct without a backfill.

**Why not `Float`.** The marks are whole numbers: the rubric totals and the question marks are
both `Int` in the contracts.

### 4. The one-correct-answer check

E03's `QuestionOption` has `isCorrect Boolean @default(false)` and a unique index on
`(questionId, order)`. **Nothing in the database prevents two options of one question from both
being correct, or all four from being wrong.** E05's validator refuses such a batch, but the
database would accept it if a row were written by another path.

```sql
-- DB: exactly one option of a question is correct
CREATE UNIQUE INDEX "QuestionOption_one_correct_per_question"
  ON "QuestionOption" ("questionId")
  WHERE "isCorrect" = true;
```

A **partial** unique index is the right tool: it constrains only the rows that are marked correct,
so it permits any number of incorrect options but at most one correct one per question.

**Whether this is E11's to add is E03's to answer.** E03 owns the tables and owns the rules about
attempts and scoring. E05 asks for the constraint because a question set with two correct answers
cannot be marked; if E03 prefers to enforce it in the service layer, that is E03's call and E05
does not write the row either way.

## What E11 does **not** need to change

| Column | Why it is enough |
|---|---|
| `QuestionSet.contentVersion String` | The column exists and is unused. E05 puts the SHA-256 of the lesson markdown in it, so a question set is bound to the text it was made from. No new column. |
| `QuestionSet.source QuestionSetSource` | `AI_DRAFT` is exactly what a generated-and-not-yet-reviewed batch is. E05 asks for it; E03 decides. |
| `QuestionSet.type QuestionSetType` | `FULL_TOPIC` is the type of a quiz of a topic. |
| `QuestionSet.attemptLimit Int` | Already there, with a `CHECK >= 1`. |
| `QuestionSet.durationMin Int` | Already there. |
| `Question.text String @db.Text` | The question text fits. |
| `QuestionOption.text String` | The option text fits. |
| `QuestionOption.order Int` | The unique `(questionId, order)` index already gives the A/B/C/D ordering. |
| `LessonContent` | The lesson markdown lives in E04's private Supabase bucket, not in this table. E05 reads it through E04's authorized lesson-content path. |

## The versioning question that E11 must also answer

**E04 overwrites lesson markdown in place.** `SupabaseStorageService.uploadLessonMarkdown` uses
`upsert: true`, so a lesson has no revision history: the old text is gone.

E05 binds a generated artifact to the text it was made from with the **SHA-256 of the markdown**.
That is the only honest binding available, and it is what `QuestionSet.contentVersion` and
`LessonAssignmentDto.contentHash` carry.

The question E11 has to answer is therefore: **does E04 need lesson revisions?**

- If **yes**, then a question set should point at a *revision* rather than at a hash, and
  `LessonContent` gains a revision column and a unique index on `(moduleId, order, revision)`.
- If **no**, the hash is the binding and no schema change is needed for versioning.

E05 works either way — it reads the markdown and hashes it — but E11's answer decides whether the
hash is a version reference or only a change detector.

## The persistence E05 has isolated rather than faked

E05's own artifacts — the assignments, the submissions, the evaluations — have **no tables**.
They live in an in-memory store (`apps/api/src/modules/learning/assignment/assignment-store.port.ts`)
and are lost when the API process restarts.

This is deliberate, not an oversight. E05 was not permitted to change the schema, and a durable
store needs models that E11 owns and names. The DTOs are already declared in
`packages/contracts/src/learning/` (`LessonAssignmentDto`, `LessonAssignmentSubmissionDto`,
`LessonAssignmentEvaluationDto`, `LessonAssignmentRubricDto`), with `workspaceId`,
`createdAt` and `updatedAt` on each, so the models can be added without a contract change.

The models E11's schema needs for the assignment workflow:

| Model | Fields beyond the DTO |
|---|---|
| `LessonAssignment` | the DTO's fields; unique `(workspaceId, lessonId, version)`; `onDelete: Restrict` |
| `LessonAssignmentRubric` | the DTO's fields; unique `(workspaceId, assignmentId, version)`; `onDelete: Restrict` |
| `LessonAssignmentSubmission` | the DTO's fields; unique `(workspaceId, submissionId)`; `onDelete: Restrict` |
| `LessonAssignmentEvaluation` | the DTO's fields; unique `(workspaceId, submissionId, version)`; `onDelete: Restrict` |

The generation job record has no model either: `LessonGenerationRecordDto` is declared in the
contract and `GenerationService` produces the metadata, but **no job row is written anywhere**.
E11's schema needs:

| Model | Fields beyond the DTO |
|---|---|
| `LessonGenerationRecord` | the DTO's fields; unique `(workspaceId, lessonId, kind, version)`; unique `(workspaceId, sourceEventId, kind)` where `sourceEventId` is not null; `onDelete: Restrict` |

## The durable idempotency E11 would unlock

`GenerationService` and `QuizGenerationService` keep their finished results **in memory**, so a
double click does not generate twice inside one API process. That guarantee does not survive a
restart and does not reach a second API process.

A durable, cross-process guarantee needs:

- a `LessonGenerationRecord` table, and
- a unique index on `(workspaceId, lessonId, kind, idempotencyKey)`.

`LessonGenerationRecordDto` does not carry an `idempotencyKey` field; it carries `sourceEventId`.
So the durable form of the current key is `sourceEventId`, and a **manual** generation (which has
no event) needs a key of its own — either a nullable `idempotencyKey` column on the record, or a
unique index on `(workspaceId, lessonId, kind, contentHash)` for manual runs.

E11's call. E05's orchestration is already written so that binding a durable store changes the
store implementation and nothing above it.
