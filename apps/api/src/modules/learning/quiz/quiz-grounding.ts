import { significantWords } from '../generation/lesson-words.js';
import { normalize, type QuizContent } from './quiz-output.js';

/**
 * The grounding of a quiz batch in the lesson it was made from.
 *
 * ## What this check is for
 *
 * A model will happily write fifteen fluent questions about a lesson it was never given. The
 * structural checks in `quiz-output.ts` cannot see that: a question about the wrong lesson is
 * perfectly well-formed. This file is the check that the questions are **about the lesson**.
 *
 * ## What it can and cannot decide
 *
 * The check is a **lexical overlap heuristic**, and it is deliberately modest: it asks whether each
 * question shares enough significant words with the lesson to be recognisably about it.
 *
 * It is a heuristic and not a proof, and it is worth being exact about what that means:
 *
 * - A question that **fails** this check is very likely not grounded in the lesson, and is
 *   rejected.
 * - A question that **passes** this check is *probably* on-topic, but it is **not** proof. A
 *   question can share a word with the lesson and still be wrong about it, or answerable without
 *   the lesson at all.
 *
 * So the rule is a floor, not a certificate. It is the cheapest check that catches the common
 * failure — a batch written about something else entirely — and it is **not** the quality check.
 *
 * ## The quality check is the PM's review
 *
 * Whether a question is *correct*, and whether its answer key is right, is decided by the PM who
 * reviews the batch before it is offered to trainees. Nothing here decides that, and a question
 * that passes this check has not been shown to be correct.
 *
 * ## The threshold
 *
 * A question passes when it shares at least one significant word with the lesson, or when it shares
 * at least one significant word with its own explanation. The second clause matters: a question
 * may legitimately use a word the lesson does not — "mitigation" for a lesson that says
 * "remediation" — while its explanation names the lesson's own terms.
 *
 * The words that are ignored are the ones that carry no grounding: the English stop words, the
 * question words, and the words that every question in the batch has by construction.
 *
 * The rule itself lives in `../generation/lesson-words.ts`, because the mock generation provider
 * needs the same words to write questions this check accepts.
 */

/**
 * A question that shares no significant word with the lesson is not grounded in it.
 *
 * @throws QuizGroundingError when a question is not grounded.
 */
export class QuizGroundingError extends Error {
    constructor(
        /** The position of the question that failed, counting from 1. */
        readonly position: number,
        /** Why it failed, in one short sentence. */
        readonly expectation: string,
    ) {
        super(`The generated quiz is not usable: question ${position} ${expectation}.`);
        this.name = 'QuizGroundingError';
    }
}

/**
 * Check that every question of a batch is grounded in the lesson.
 *
 * A question passes when it shares at least one significant word with the lesson, or with its own
 * explanation. The explanation is checked against the lesson as well, because an explanation that
 * quotes the lesson is the strongest evidence that the question came from it.
 *
 * @throws QuizGroundingError when a question is not grounded.
 */
export function validateQuizGrounding(content: QuizContent, lessonMarkdown: string): void {
    const lessonWords = significantWords(lessonMarkdown);

    for (const question of content.questions) {
        const questionWords = significantWords(question.text);
        const explanationWords = significantWords(question.explanation);
        const optionWords = new Set<string>();
        for (const option of question.options) {
            for (const word of significantWords(option.text)) {
                optionWords.add(word);
            }
        }

        const shared = [...questionWords].filter((word) => lessonWords.has(word));
        const sharedByExplanation = [...explanationWords].filter((word) =>
            lessonWords.has(word),
        );
        const sharedByOption = [...optionWords].filter((word) => lessonWords.has(word));

        if (shared.length || sharedByExplanation.length || sharedByOption.length) {
            continue;
        }

        throw new QuizGroundingError(
            question.position,
            'is not grounded in the lesson content',
        );
    }
}

/**
 * Whether a piece of text is grounded in the lesson.
 *
 * The same rule `validateQuizGrounding` applies, exposed on its own so a caller can check a
 * single question without throwing.
 */
export function isGrounded(text: string, lessonMarkdown: string): boolean {
    const lessonWords = significantWords(lessonMarkdown);
    if (!lessonWords.size) {
        return false;
    }
    const words = significantWords(text);
    return [...words].some((word) => lessonWords.has(word));
}

/**
 * The comparison form of a piece of text, re-exported so a caller does not have to import from
 * two files.
 */
export { normalize };
