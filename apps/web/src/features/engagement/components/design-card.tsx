// The white card of the user's Gamification page (the design's look). Only that page uses it.

import type { ReactNode } from "react";

export function DesignCard({ title, action, children }: { title: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <section className="h-full min-w-0 rounded-3xl border border-line bg-white p-6 shadow-[0_10px_30px_rgba(15,45,90,0.07)]">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
