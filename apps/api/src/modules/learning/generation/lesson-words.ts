/**
 * The significant words of a piece of text.
 *
 * ## Why this lives here
 *
 * The words that count as *significant* — the ones that carry meaning — are needed by two
 * different things: the quiz grounding check, which asks whether a question is about the lesson,
 * and the mock generation provider, which has to write questions the grounding check accepts.
 * The rule is the same in both places, so the rule lives here and both use it.
 *
 * Stop words, short words and pure numbers are dropped. The result is a set, so a word that
 * appears twice counts once.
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
