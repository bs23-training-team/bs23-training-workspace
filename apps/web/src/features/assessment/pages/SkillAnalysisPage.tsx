"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, PageHeader } from "@/components/ui/ui";
import { assessmentError, currentAssessment, type Assessment } from "../api";
import { LatestResults } from "./AssessmentResults";

export default function SkillAnalysisPage() {
  const [assessment, setAssessment] = useState<Assessment | null>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void currentAssessment()
      .then((result) => { if (active) setAssessment(result); })
      .catch((cause: unknown) => { if (active) setError(assessmentError(cause)); });
    return () => { active = false; };
  }, []);
  return <div className="space-y-4">
    <PageHeader title="Skill Analysis" actions={assessment && (assessment.version === 1 || assessment.status === "SUBMITTED") && <Link href="/trainee/onboarding">Open assessment</Link>} />
    {error && <Alert tone="red">{error}</Alert>}
    {assessment ? <LatestResults key={assessment.id} assessment={assessment} />
      : assessment === null && <Alert tone="blue">Complete a skill assessment to see your results.</Alert>}
  </div>;
}
