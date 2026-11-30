"use client";

import { PublishedPolicy } from "../components/published-policy";

/** /trainee/policy: every signed-in user reads the published policy here. */
export default function PolicyPage() {
  return <PublishedPolicy />;
}
