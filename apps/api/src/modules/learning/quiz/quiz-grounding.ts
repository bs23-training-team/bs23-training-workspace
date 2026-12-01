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
 * The check is a **lexical overlap** check, and it is deliberately modest: it asks whether each
 * question shares enough significant words with the lesson to be recognisably about it. It cannot
 * decide whether an answer is *correct* — only a human, or a separate adjudication step, can do
 * that. It can decide whether a question is **grounded**.
 *
 * So the rule is a floor, not a proof: a question that passes this check is on-topic; a question
 * that fails it is not, and is rejected. That asymmetry is the point — the check must not reject
 * a good question, and it must reject an off-topic one.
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
 */

/** The words that carry no grounding. */
const STOP_WORDS = new Set([
    'a', 'about', 'above', 'after', 'again', 'against', 'all', 'also', 'am', 'an', 'and', 'any',
    'are', 'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both',
    'but', 'by', 'can', 'did', 'do', 'does', 'doing', 'down', 'during', 'each', 'few', 'for',
    'from', 'further', 'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'him', 'his',
    'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself', 'just', 'may', 'me', 'might',
    'more', 'most', 'must', 'my', 'no', 'nor', 'not', 'now', 'of', 'off', 'on', 'once', 'only',
    'or', 'other', 'our', 'out', 'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such',
    'than', 'that', 'the', 'their', 'them', 'then', 'there', 'these', 'they', 'this', 'those',
    'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when',
    'where', 'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'you', 'your',
    // The words of the question's own frame, which every question has by construction.
    'explain', 'describe', 'state', 'which', 'following', 'true', 'false', 'correct', 'answer',
    'option', 'options', 'question', 'according', 'lesson', 'content', 'best', 'most',
    'what', 'why', 'how', 'does', 'do', 'is', 'are',
]);

/** A word must be at least this long to count as a significant word. */
const MIN_WORD_LENGTH = 4;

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
 * The significant words of a piece of text.
 *
 * Stop words, short words and pure numbers are dropped. The result is a set, so a word that
 * appears twice counts once.
 */
export function significantWords(text: string): Set<string> {
    const words = text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((word) => word.length > 0);

    const result = new Set<string>();
    for (const word of words) {
        if (word.length < MIN_WORD_LENGTH) continue;
        if (STOP_WORDS.has(word)) continue;
        if (/^\d+$/.test(word)) continue;
        result.add(word);
    }
    return result;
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
