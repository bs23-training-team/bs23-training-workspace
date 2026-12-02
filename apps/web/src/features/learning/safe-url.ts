"use client";

// The URLs a lesson carries, checked before the screen turns them into links.
//
// ## Why this exists
//
// `lesson.references` and `lesson.videoUrl` come from the course the API serves, and the API
// passes them on as they were stored: the contract types them as `unknown` and `string | null`.
// A URL in them is therefore text, not a promise, and React does not stop a `javascript:` URL in
// an `href`: clicking it runs the script in the learner's session.
//
// ## The rule
//
// A URL becomes a link only when the standard parser accepts it **and** its protocol is exactly
// `http:` or `https:`. Everything else — `javascript:`, `data:`, `vbscript:`, `file:`, a relative
// path, a broken string — is shown as plain text, or not shown at all.
//
// Nothing here decides what a reference *is*. The shape of the stored data is E04's, and this
// only decides whether a string may be clicked.

// ---------- The check ----------

/** The protocols that may become a link. */
const LINKABLE_PROTOCOLS = ["http:", "https:"];

/**
 * The URL as it may be linked, or null when it may not.
 *
 * `null` covers every reason a URL is refused: it is not a string, it is empty, the parser throws
 * on it, or its protocol is not one of the two that may be linked.
 */
export function safeLinkUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (trimmed === "") return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    // Not a URL at all: a relative path, a broken string, a stray word.
    return null;
  }

  if (!LINKABLE_PROTOCOLS.includes(parsed.protocol)) return null;

  return trimmed;
}

/** true when the value may be shown as a link. */
export function isLinkableUrl(value: unknown): boolean {
  return safeLinkUrl(value) !== null;
}

// ---------- The references of a lesson ----------

/**
 * One reference of a lesson, as the screen shows it.
 *
 * `text` is what the learner reads, and `href` is the link when there is one. `href` is null for
 * a reference that may not be clicked: the screen then shows the text alone.
 */
export interface LessonReference {
  /** The text the learner reads. */
  text: string;
  /** The URL to link to, or null when it may not be linked. */
  href: string | null;
}

/**
 * The references of a lesson, ready to show.
 *
 * The stored shape is E04's and is not decided here: a reference may be a plain URL string or an
 * object with a `url` and a `source`. Both are read, because both are what the API has been seen
 * to serve. Anything else is skipped rather than guessed at.
 *
 * A reference that is not a string at all, and a reference whose text cannot be shown, are left
 * out: a broken row is better than a row that crashes the screen.
 */
export function lessonReferences(value: unknown): LessonReference[] {
  if (!Array.isArray(value)) return [];

  const references: LessonReference[] = [];

  for (const entry of value) {
    if (typeof entry === "string") {
      const text = entry.trim();
      if (text === "") continue;
      references.push({ text, href: safeLinkUrl(text) });
      continue;
    }

    if (typeof entry === "object" && entry !== null) {
      const record = entry as { url?: unknown; source?: unknown };

      // The URL is what the link is; the source is the label of it.
      const href = safeLinkUrl(record.url);
      const label = typeof record.source === "string" ? record.source.trim() : "";
      const urlText = typeof record.url === "string" ? record.url.trim() : "";

      // A reference with no URL has nothing to show and nothing to link.
      if (!href && !label) continue;

      references.push({ text: label || urlText, href });
    }
  }

  return references;
}
