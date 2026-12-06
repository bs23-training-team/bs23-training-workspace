import type { PolicyBlock, PolicyContent, PolicySection } from "@bs23/contracts";

// Small pure helpers for the draft editor. They only reshape what the PM sees; the API checks the content again.

export function move<T>(items: T[], index: number, by: -1 | 1): T[] {
  const target = index + by;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target] as T, next[index] as T];
  return next;
}

export const removeAt = <T>(items: T[], index: number): T[] => items.filter((_, i) => i !== index);
export const replaceAt = <T>(items: T[], index: number, value: T): T[] => items.map((item, i) => (i === index ? value : item));

export const itemsToText = (items: string[]) => items.join("\n");
export const textToItems = (text: string) => text.split("\n");

/** Drops empty blocks, empty list items and empty sections, and turns a blank heading into none. */
export function tidy(content: PolicyContent): PolicyContent {
  const sections: PolicySection[] = [];
  for (const section of content.sections) {
    const blocks: PolicyBlock[] = [];
    for (const block of section.blocks) {
      if (block.type === "list") {
        const items = block.items.map((i) => i.trim()).filter(Boolean);
        if (items.length > 0) blocks.push({ type: "list", items });
      } else if (block.text.trim()) {
        blocks.push({ type: block.type, text: block.text.trim() });
      }
    }
    const heading = section.heading?.trim();
    if (heading || blocks.length > 0) sections.push({ id: section.id, ...(heading ? { heading } : {}), blocks });
  }
  return { ...content, sections };
}

/** Where the reader is: how far through the article, and which section is the current one. */
export function readingPosition(
  article: { top: number; height: number },
  viewportHeight: number,
  sectionTops: { id: string; top: number }[],
  offset: number,
): { progress: number; activeId: string | null } {
  const scrollable = article.height - viewportHeight;
  const progress = scrollable <= 0 ? (article.top < 0 ? 1 : 0) : Math.min(1, Math.max(0, -article.top / scrollable));
  let activeId: string | null = null;
  for (const section of sectionTops) {
    if (section.top <= offset) activeId = section.id;
  }
  return { progress, activeId: activeId ?? sectionTops[0]?.id ?? null };
}
