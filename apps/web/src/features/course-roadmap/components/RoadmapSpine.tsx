"use client";

import type { ReactNode } from "react";

/**
 * The vertical spine the module steps hang on: a 2px dashed line running top to bottom.
 *
 * Desktop: the spine sits in the exact centre of the page and the steps alternate slightly left and right
 * of it. Mobile: the spine moves to the left edge and the steps fill the space to its right.
 *
 * The line is drawn with a plain absolutely-positioned div (border-dashed), no SVG and no canvas.
 */
export function RoadmapSpine({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      {/* The spine itself. `left-4` on mobile (the left edge), `left-1/2` from md up (the centre). */}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-8 left-4 top-8 border-l-2 border-dashed border-slate-300 md:left-1/2 md:-translate-x-1/2"
      />
      <ol className="relative space-y-8">{children}</ol>
    </div>
  );
}
