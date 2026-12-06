"use client";

import Link from "next/link";
import { Button, ErrorState } from "@/components/ui/ui";

/** Shown when a page fails while it renders. The person can try again or go back to the start. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl space-y-4 p-6">
      <ErrorState message="Something went wrong while showing this page." />
      <div className="flex items-center gap-3">
        <Button onClick={() => reset()}>Try again</Button>
        <Link href="/" className="text-sm underline">
          Go to the home page
        </Link>
      </div>
    </div>
  );
}
