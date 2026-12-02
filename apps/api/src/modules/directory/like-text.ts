/**
 * Makes a search text safe for Prisma's `contains` (SQL LIKE / ILIKE): "%" and "_" are wildcards in LIKE and the
 * backslash is its escape character, so each of them gets a backslash. The text is then matched as ordinary characters.
 */
export function escapeLikeText(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}
