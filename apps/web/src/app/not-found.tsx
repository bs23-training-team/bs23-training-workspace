import Link from "next/link";
import { EmptyState } from "@/components/ui/ui";

/** Shown when the address does not match any page. */
export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl p-6">
      <EmptyState
        title="Page not found"
        description="This page does not exist or was moved."
        action={
          <Link href="/" className="text-sm underline">
            Go to the home page
          </Link>
        }
      />
    </div>
  );
}
