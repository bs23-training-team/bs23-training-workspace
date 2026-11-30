"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PolicyBlock, PolicyContent } from "@bs23/contracts";
import { cn } from "@/lib/utils";
import { readingPosition } from "../content-edit";
import { readingSans, readingSerif } from "../fonts";

export type PolicyReaderProps = {
  title: string;
  version: number;
  /** ISO time; omit for a draft that is not published yet. */
  publishedAt?: string | null;
  content: PolicyContent;
  /** A short label above the title, e.g. "Preview". */
  badge?: ReactNode;
};

const sans = "font-[family-name:var(--font-policy-sans)]";
const serif = "font-[family-name:var(--font-policy-serif)]";
const sectionDomId = (id: string) => `policy-section-${id}`;
// Below the sticky app header (4rem) and the reading progress bar.
const SCROLL_OFFSET = 120;

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

/** The policy as the user sees it. Text only: every string is rendered as a React text node, never as HTML. */
function Block({ block }: { block: PolicyBlock }) {
  switch (block.type) {
    case "subheading":
      return <h3 className={cn(sans, "mb-2 mt-8 text-lg font-semibold text-ink print:break-after-avoid")}>{block.text}</h3>;
    case "list":
      return (
        <ul className="mb-4 list-disc space-y-2 pl-6 marker:text-slate-400">
          {block.items.map((item, i) => (
            <li key={i} className="whitespace-pre-line">
              {item}
            </li>
          ))}
        </ul>
      );
    case "paragraph":
      return <p className="mb-4 whitespace-pre-line">{block.text}</p>;
  }
}

export function PolicyReader({ title, version, publishedAt, content, badge }: PolicyReaderProps) {
  const articleRef = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const headed = useMemo(() => content.sections.filter((s) => s.heading), [content.sections]);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const article = articleRef.current;
      if (!article) return;
      const rect = article.getBoundingClientRect();
      const tops = headed.map((s) => ({ id: s.id, top: document.getElementById(sectionDomId(s.id))?.getBoundingClientRect().top ?? Infinity }));
      const next = readingPosition({ top: rect.top, height: rect.height }, window.innerHeight, tops, SCROLL_OFFSET);
      setProgress(next.progress);
      setActiveId(next.activeId);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [headed]);

  const toc = (
    <ol className="space-y-1 text-sm">
      {headed.map((section) => (
        <li key={section.id}>
          <a
            href={`#${sectionDomId(section.id)}`}
            onClick={() => setActiveId(section.id)}
            aria-current={activeId === section.id ? "location" : undefined}
            className={cn(
              "block border-l-2 py-1 pl-3 leading-snug",
              activeId === section.id ? "border-brand-600 font-medium text-brand-700" : "border-transparent text-muted hover:border-slate-300 hover:text-ink",
            )}
          >
            {section.heading}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className={cn(readingSerif.variable, readingSans.variable)}>
      <div
        role="progressbar"
        aria-label="Reading progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        className="no-print sticky top-16 z-20 -mx-4 mb-6 h-1 bg-slate-100 sm:-mx-6 lg:-mx-8 print:hidden"
      >
        <div className="h-full bg-brand-600 transition-[width] duration-100" style={{ width: `${progress * 100}%` }} />
      </div>

      <header className="mb-8 max-w-[68ch]">
        {badge && <div className="mb-2">{badge}</div>}
        <h1 className={cn(sans, "text-3xl font-semibold tracking-tight text-ink sm:text-4xl")}>{title}</h1>
        <p className={cn(sans, "mt-3 text-sm text-muted")}>
          Version {version}
          {publishedAt ? ` · Published ${formatDate(publishedAt)}` : " · Not published yet"}
        </p>
      </header>

      <div className="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
        {headed.length > 0 && (
          <>
            <details className={cn(sans, "no-print mb-6 rounded-lg border border-line bg-white px-4 py-3 lg:hidden print:hidden")}>
              <summary className="cursor-pointer text-sm font-medium">Contents</summary>
              <nav aria-label="Contents" className="mt-3">
                {toc}
              </nav>
            </details>
            <aside className={cn(sans, "no-print hidden self-start lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto print:hidden")}>
              <nav aria-label="Contents">
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Contents</h2>
                {toc}
              </nav>
            </aside>
          </>
        )}

        <article ref={articleRef} className={cn(serif, "min-w-0 max-w-[68ch] text-[1.0625rem] leading-[1.75] text-ink print:max-w-none print:text-[11pt]", headed.length === 0 && "lg:col-span-2")}>
          {content.sections.map((section) => (
            <section key={section.id} aria-labelledby={section.heading ? sectionDomId(section.id) : undefined} className="mb-10">
              {section.heading && (
                <h2 id={sectionDomId(section.id)} className={cn(sans, "mb-4 scroll-mt-28 text-2xl font-semibold tracking-tight text-ink print:break-after-avoid")}>
                  {section.heading}
                </h2>
              )}
              {section.blocks.map((block, i) => (
                <Block key={i} block={block} />
              ))}
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}
