"use client";

import { Badge, Card, EmptyState, ErrorState, KeyValue, Loading, Table, Td } from "@/components/ui/ui";
import { formatDateTime } from "@/lib/utils";
import type { SkillAnalysisItem, SkillResultItem } from "@bs23/contracts";
import { getUserSkillProfile } from "../profile-parts-api";
import { useRead } from "../use-read";

const STATUS: Record<SkillResultItem["status"], { label: string; tone: "green" | "amber" | "red" | "gray" }> = {
  STRONG: { label: "Strong", tone: "green" },
  DEVELOPING: { label: "Developing", tone: "amber" },
  NEEDS_REVISION: { label: "Needs revision", tone: "red" },
  NOT_ASSESSED: { label: "Not assessed", tone: "gray" },
};

const list = (v?: string[]) => (v && v.length ? v.join(", ") : "—");

function AnalysisGroup({ title, items }: { title: string; items: SkillAnalysisItem[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{title}</p>
      <ul className="space-y-2">
        {items.map((s) => (
          <li key={s.skillId} className="rounded-lg bg-slate-50 p-3 text-sm">
            <p className="flex items-center gap-2 font-medium">
              {s.name} <Badge tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Badge>
            </p>
            <p className="mt-1 text-muted">{s.comment}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The Skills analysis part of one user's profile, for a PM: what the user filled in at the first-login Skill Assessment (the
 * experience, interests, roles and the chosen skills), the result per skill, and the saved skill analysis. It is read only; the
 * answer comes from the assessment API (`GET /assessment/users/:userId/skill-profile`).
 */
export function UserSkills({ userId }: { userId: string }) {
  const read = useRead(userId, () => getUserSkillProfile(userId));
  if (read.loading) return <Loading label="Loading skill analysis…" />;
  if (read.error) return <ErrorState message={read.error} onRetry={read.reload} />;
  const a = read.data?.assessment;
  if (!a) {
    return <EmptyState title="No skill analysis yet" description="The user has not started the first-login Skill Assessment." />;
  }

  return (
    <div className="space-y-6">
      <Card title="What the user filled in" description={`Skill Assessment v${a.version} · ${a.status === "SUBMITTED" ? "submitted" : "not submitted yet"}${a.submittedAt ? ` ${formatDateTime(a.submittedAt)}` : ""}`}>
        <KeyValue
          items={[
            ["Experience", a.intake?.q1 ?? "—"],
            ["Interests", list(a.intake?.q2)],
            ["Roles", list(a.intake?.q3)],
            ["Chosen skills", a.selectedSkills.length ? a.selectedSkills.join(", ") : "—"],
            ["Level", a.level ?? "—"],
          ]}
        />
      </Card>

      <Card title="Result per skill" description={a.results ? `${a.results.marksObtained} of ${a.results.totalMarks} marks` : undefined}>
        {!a.results ? (
          <p className="text-sm text-muted">No result yet: the assessment is not graded.</p>
        ) : (
          <Table head={["Skill", "Status", "Correct", "Skipped", "Marks", "Percent"]}>
            {a.results.skills.map((s) => (
              <tr key={s.skillId}>
                <Td className="font-medium">{s.name}</Td>
                <Td>
                  <Badge tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Badge>
                </Td>
                <Td>
                  {s.correct} / {s.total}
                </Td>
                <Td>{s.skipped}</Td>
                <Td>
                  {s.marksAwarded} / {s.marksPossible}
                </Td>
                <Td>{s.percentage === null ? "—" : `${s.percentage}%`}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card title="Skill analysis" description={a.analysedAt ? `Generated ${formatDateTime(a.analysedAt)}` : undefined}>
        {!a.analysis ? (
          <p className="text-sm text-muted">No analysis has been generated for this assessment yet.</p>
        ) : (
          <div className="space-y-4">
            <AnalysisGroup title="Strengths" items={a.analysis.strengths} />
            <AnalysisGroup title="Needs practice" items={a.analysis.practice} />
            <AnalysisGroup title="Not assessed" items={a.analysis.notAssessed} />
          </div>
        )}
      </Card>
    </div>
  );
}
