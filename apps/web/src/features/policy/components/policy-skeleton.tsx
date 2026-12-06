const line = "h-3 animate-pulse rounded bg-slate-200";

/** Shown while the published policy loads: the title, the contents list and a few paragraphs. */
export function PolicySkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading the policy">
      <div className="mb-8 max-w-[68ch] space-y-3">
        <div className="h-9 w-2/3 animate-pulse rounded bg-slate-200" />
        <div className={`${line} w-40`} />
      </div>
      <div className="lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
        <div className="mb-6 hidden space-y-3 lg:block">
          {[60, 80, 70, 50, 75].map((w) => (
            <div key={w} className={line} style={{ width: `${w}%` }} />
          ))}
        </div>
        <div className="max-w-[68ch] space-y-8">
          {[0, 1, 2].map((section) => (
            <div key={section} className="space-y-3">
              <div className="h-6 w-1/2 animate-pulse rounded bg-slate-200" />
              <div className={`${line} w-full`} />
              <div className={`${line} w-full`} />
              <div className={`${line} w-11/12`} />
              <div className={`${line} w-4/5`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
