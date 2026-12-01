"use client";

/** The short dashed line with a down arrow that joins two steps on the spine. */
export function RoadmapConnector() {
  return (
    <li aria-hidden className="relative flex h-8 items-center justify-center pl-4 md:pl-0">
      <span className="absolute left-4 top-0 h-full border-l-2 border-dashed border-slate-300 md:left-1/2 md:-translate-x-1/2" />
      <span className="relative text-xs leading-none text-slate-400">▼</span>
    </li>
  );
}
