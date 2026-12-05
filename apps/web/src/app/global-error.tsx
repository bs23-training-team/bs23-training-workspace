"use client";

import Link from "next/link";
import "./globals.css";

/** The last resort: shown when the root layout itself fails. It brings its own html and body. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        <div className="mx-auto max-w-xl space-y-4 p-6">
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            Something went wrong.
          </p>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => reset()} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm">
              Try again
            </button>
            <Link href="/" className="text-sm underline">
              Go to the home page
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
