"use client";

import type { RoadmapCourse } from "@bs23/contracts";
import { Badge, Card, ErrorState, Loading, ProgressBar, Table, Td } from "@/components/ui/ui";
import { formatDate, formatDateTime } from "@/lib/utils";
import { getUserAssignmentProgress, getUserRoadmap, getUserSkillProfile } from "../profile-parts-api";
import { ASSIGNMENTS_ENABLED } from "@/features/learning/feature-flags";
import { useRead } from "../use-read";

const SUBMISSION: Record<string, string> = { SUBMITTED: "Submitted", UNDER_REVIEW: "Under review", GRADED: "Graded", RETURNED: "Returned" };
const TOPIC: Record<string, { label: string; tone: "gray" | "blue" | "green" | "amber" }> = {
  NOT_STARTED: { label: "Not started", tone: "gray" },
  SELF_DONE: { label: "Self done", tone: "blue" },
  SKIPPED: { label: "Skipped", tone: "amber" },
  MASTERED: { label: "Mastered", tone: "green" },
};
const PRIORITY_TONE: Record<string, "red" | "amber" | "gray"> = { HIGH: "red", MEDIUM: "amber", LOW: "gray" };

/** Where each lesson sits (course and topic), so an assignment result can say which course it belongs to. */
function lessonIndex(courses: RoadmapCourse[]) {
  const index = new Map<string, { course: string; topic: string; lesson: string }>();
  for (const c of courses) for (const t of c.topics) for (const l of t.lessons) index.set(l.id, { course: c.title, topic: t.title, lesson: l.title });
  return index;
}

/**
 * The Learning & course results part of one user's profile, for a PM. Read only. It shows:
 * - the courses suggested to the user after the Skill Assessment (E03),
 * - the full roadmap: every assigned course with its topics and lessons, what is done and the progress (E05 roadmap),
 * - the results: per course the content and verified-mastery progress, and the assignment results with the course they belong to (E05 progress).
 * The API decides what a PM may read; the numbers are the same the user sees on their own roadmap.
 */
export function UserLearning({ userId }: { userId: string }) {
  const skills = useRead(`${userId}|suggested`, () => getUserSkillProfile(userId));
  const roadmap = useRead(`${userId}|roadmap`, () => getUserRoadmap(userId));
  // The assignment results come from the API's in-memory assignment store: not requested, and not shown, while the E05 flag is off.
  const progress = useRead(`${userId}|progress`, () => getUserAssignmentProgress(userId), ASSIGNMENTS_ENABLED);
  const where = roadmap.data ? lessonIndex(roadmap.data.courses) : new Map<string, { course: string; topic: string; lesson: string }>();

  return (
    <div className="space-y-6">
      <Card title="Suggested courses" description="Suggested to the user after the Skill Assessment.">
        {skills.loading && <Loading label="Loading suggestions…" />}
        {skills.error && <ErrorState message={skills.error} onRetry={skills.reload} />}
        {skills.data &&
          (skills.data.recommendations.length === 0 ? (
            <p className="text-sm text-muted">No course has been suggested yet.</p>
          ) : (
            <ul className="space-y-2">
              {skills.data.recommendations.map((r) => (
                <li key={r.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {r.title} <Badge tone={PRIORITY_TONE[r.priority] ?? "gray"}>{r.priority.toLowerCase()} priority</Badge> <Badge tone="gray">{r.status.toLowerCase()}</Badge>
                  </p>
                  <p className="mt-1 text-muted">{r.reason}</p>
                </li>
              ))}
            </ul>
          ))}
      </Card>

      <Card title="Learning roadmap" description={roadmap.data ? `Overall: content ${roadmap.data.overall.contentPct}%, verified mastery ${roadmap.data.overall.masteryPct}%` : undefined}>
        {roadmap.loading && <Loading label="Loading roadmap…" />}
        {roadmap.error && <ErrorState message={roadmap.error} onRetry={roadmap.reload} />}
        {roadmap.data &&
          (roadmap.data.courses.length === 0 ? (
            <p className="text-sm text-muted">No courses assigned.</p>
          ) : (
            <div className="space-y-4">
              {roadmap.data.courses.map((c) => (
                <details key={c.id} className="rounded-lg border border-line p-3" open>
                  <summary className="cursor-pointer text-sm font-medium">
                    {c.title}
                    <span className="ml-2 text-xs font-normal text-muted">
                      assigned {formatDate(c.assignedAt.slice(0, 10))}
                      {c.dueDate ? ` · due ${formatDate(c.dueDate)}` : ""} · {c.progress.done}/{c.progress.total} lessons · {c.progress.mastered}/{c.progress.topics} topics mastered
                    </span>
                  </summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="text-xs text-muted">
                      Content {c.progress.contentPct}% <ProgressBar value={c.progress.contentPct} label="Content" />
                    </div>
                    <div className="text-xs text-muted">
                      Verified mastery {c.progress.masteryPct}% <ProgressBar value={c.progress.masteryPct} tone="green" label="Mastery" />
                    </div>
                  </div>
                  <ol className="mt-3 space-y-2">
                    {c.topics.map((t) => (
                      <li key={t.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                        <p className="flex flex-wrap items-center gap-2 font-medium">
                          {t.order}. {t.title} <Badge tone={TOPIC[t.state]?.tone ?? "gray"}>{TOPIC[t.state]?.label ?? t.state}</Badge>
                        </p>
                        <ul className="mt-1 space-y-0.5 text-muted">
                          {t.lessons.map((l) => (
                            <li key={l.id}>
                              {l.completed ? "✓" : "○"} {l.title}
                              {l.completedAt ? ` · ${formatDateTime(l.completedAt)}` : ""}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ol>
                </details>
              ))}
            </div>
          ))}
      </Card>

      <Card title="Results by course" description="Content and verified-mastery progress of each assigned course.">
        {roadmap.data &&
          (roadmap.data.courses.length === 0 ? (
            <p className="text-sm text-muted">No courses assigned.</p>
          ) : (
            <Table head={["Course", "Lessons done", "Topics mastered", "Content", "Verified mastery"]}>
              {roadmap.data.courses.map((c) => (
                <tr key={c.id}>
                  <Td className="font-medium">{c.title}</Td>
                  <Td>
                    {c.progress.done} / {c.progress.total}
                  </Td>
                  <Td>
                    {c.progress.mastered} / {c.progress.topics}
                  </Td>
                  <Td className="w-32">
                    {c.progress.contentPct}% <ProgressBar value={c.progress.contentPct} label="Content" />
                  </Td>
                  <Td className="w-32">
                    {c.progress.masteryPct}% <ProgressBar value={c.progress.masteryPct} tone="green" label="Mastery" />
                  </Td>
                </tr>
              ))}
            </Table>
          ))}
      </Card>

      {ASSIGNMENTS_ENABLED && (
        <Card title="Assignment results" description={progress.data ? `${progress.data.totals.graded} of ${progress.data.totals.assigned} assignments graded` : undefined}>
          {progress.loading && <Loading label="Loading results…" />}
          {progress.error && <ErrorState message={progress.error} onRetry={progress.reload} />}
          {progress.data &&
            (progress.data.assignments.length === 0 ? (
              <p className="text-sm text-muted">No assignments yet.</p>
            ) : (
              <Table head={["Course · lesson", "Due", "Status", "Attempt", "Mark", "Graded", "Feedback"]}>
                {progress.data.assignments.map((a) => {
                  const at = where.get(a.lessonId);
                  return (
                    <tr key={a.assignmentId}>
                      <Td className="whitespace-normal font-medium">
                        {at ? `${at.course} · ${at.lesson}` : `Lesson ${a.lessonId.slice(0, 8)}`} <span className="text-xs font-normal text-muted">v{a.version}</span>
                      </Td>
                      <Td>{a.dueDate ? formatDate(a.dueDate) : "—"}</Td>
                      <Td>{a.submissionStatus ? <Badge tone={a.submissionStatus === "GRADED" ? "green" : "amber"}>{SUBMISSION[a.submissionStatus]}</Badge> : <Badge tone="gray">Not submitted</Badge>}</Td>
                      <Td>{a.submissionVersion ?? "—"}</Td>
                      <Td>{a.grade ?? "—"}</Td>
                      <Td>{a.gradedAt ? formatDateTime(a.gradedAt) : "—"}</Td>
                      <Td className="whitespace-normal">{a.feedback ?? ""}</Td>
                    </tr>
                  );
                })}
              </Table>
            ))}
        </Card>
      )}
    </div>
  );
}
