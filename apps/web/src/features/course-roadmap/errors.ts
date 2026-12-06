import { ApiError } from "@/lib/api-client";

/** The message to show for a failed call: the API's own message when it gave one. */
export function errorMessage(error: unknown, fallback = "Something went wrong. Try again."): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
