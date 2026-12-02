/**
 * The E05 flags for the web app.
 *
 * ## Why these exist
 *
 * The assignment and quiz screens talk to an API whose data is not durable yet: the assignments,
 * the submissions and the evaluations live in the memory of the API process and are lost when it
 * restarts, so a PM's final mark can disappear. The lesson content is not read from E04 yet, the
 * quiz is not created in E03 yet, and the AI is a mock.
 *
 * Until the durable store and the E04 and E03 integrations are in, the screens must not be
 * offered to users as if they worked end to end. So the menu entries and the routes behind them
 * are **off by default** and are turned on explicitly.
 *
 * ## The rule
 *
 * A flag is on only when its variable is set to exactly `true`. Anything else — unset, empty,
 * `false`, `1` — leaves it off. The same rule the reports feature uses for
 * `NEXT_PUBLIC_USE_MOCKS` (see `features/reports/api.ts`).
 *
 * These variables are `NEXT_PUBLIC_`, so they are visible in the browser. They hold no secret.
 */

/**
 * Whether the assignment screens are offered.
 *
 * Set `NEXT_PUBLIC_E05_ASSIGNMENTS=true` to show the PM's assignment list and the learner's
 * assignment list. The routes are served either way; the flag only decides whether the menu
 * points at them.
 */
export const ASSIGNMENTS_ENABLED = process.env.NEXT_PUBLIC_E05_ASSIGNMENTS === "true";

/**
 * Whether the quiz screens are offered.
 *
 * Set `NEXT_PUBLIC_E05_QUIZZES=true` to show the PM's quiz generator and the learner's topic
 * quiz. The routes are served either way; the flag only decides whether the menu points at them.
 */
export const QUIZZES_ENABLED = process.env.NEXT_PUBLIC_E05_QUIZZES === "true";
