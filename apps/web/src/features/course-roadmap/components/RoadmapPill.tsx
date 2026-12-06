"use client";

/** The "Start" pill at the top of the spine and the "Course complete" pill at the bottom. */
export function RoadmapPill({ label, tone }: { label: string; tone: "start" | "complete" }) {
  const styles = tone === "start" ? "bg-brand-600 text-white border-brand-600" : "bg-emerald-600 text-white border-emerald-600";
  return (
    <li aria-hidden className="relative flex justify-start pl-4 md:justify-center md:pl-0">
      <span className={`relative z-10 rounded-full border-2 px-3 py-1 text-xs font-semibold shadow-[2px_2px_0_0_#1e293b] ${styles}`}>{label}</span>
    </li>
  );
}
