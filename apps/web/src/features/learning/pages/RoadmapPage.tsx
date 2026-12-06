"use client";

// The learner's Learning Roadmap: the courses they are assigned, with the progress of each.
//
// Connected to the API (GET /learning/roadmap). The three states of a screen: loading, error with
// the API's own message, and the data.
//
// The course-request card and the "my course requests" table are not part of this screen: a course
// request belongs to the catalog module (E04) and has no API yet, and a screen is either fully mock
// or fully real.

import Link from "next/link";
import { useState } from "react";
import { Search } from "lucide-react";
import { useRoadmap } from "../hooks";
import { LearnerRoadmapEmpty } from "../components/learner-roadmap";
import { Badge, EmptyState, ErrorState, Input, Loading, PageHeader, ProgressBar, Select, Tabs } from "@/components/ui/ui";

export default function RoadmapPage() {
  const roadmap = useRoadmap();
  const [q, setQ] = useState("");
  const [track, setTrack] = useState("");
  const [tab, setTab] = useState<"progress" | "completed">("progress");

  const tracks = [...new Set((roadmap.data?.courses ?? []).map((c) => c.track).filter((t): t is string => !!t))];

  const rows = (roadmap.data?.courses ?? [])
    .filter((c) => !track || c.track === track)
    .filter((c) => !q || `${c.title} ${c.description}`.toLowerCase().includes(q.toLowerCase()))
    .filter((c) => (tab === "completed" ? c.progress.contentPct === 100 : c.progress.contentPct < 100));

  return (
    <div>
      <PageHeader
        title="Learning Roadmap"
        description="Your assigned courses. The roadmap graph is the same for everyone on a course; your topic states are personal."
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input aria-label="Search courses" placeholder="Search by course or topic" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <Select aria-label="Filter by track" value={track} onChange={(e) => setTrack(e.target.value)} className="w-48">
          <option value="">All tracks</option>
          {tracks.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
      </div>
      <Tabs label="Course status" value={tab} onChange={setTab} tabs={[{ id: "progress", label: "In progress" }, { id: "completed", label: "Completed" }]} />

      {roadmap.loading ? (
        <Loading label="Loading your roadmap…" />
      ) : roadmap.error ? (
        <ErrorState message={roadmap.error} onRetry={roadmap.reload} />
      ) : !roadmap.data || roadmap.data.courses.length === 0 ? (
        <LearnerRoadmapEmpty />
      ) : rows.length === 0 ? (
        <EmptyState
          title={tab === "completed" ? "No completed courses yet" : "No courses in progress"}
          description="Courses appear here once your PM assigns them."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((c) => (
            <Link key={c.id} href={`/trainee/roadmap/${c.id}`} className="rounded-xl border border-line bg-white p-5 transition-shadow hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{c.title}</p>
                  <p className="mt-1 text-sm text-muted">{c.description}</p>
                </div>
                {c.track && <Badge tone="blue">{c.track}</Badge>}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-4 text-xs text-muted">
                <div>
                  Content {c.progress.contentPct}% ({c.progress.done}/{c.progress.total} lessons)
                  <ProgressBar value={c.progress.contentPct} label="Content" />
                </div>
                <div>
                  Verified mastery {c.progress.masteryPct}% ({c.progress.mastered}/{c.progress.topics} topics)
                  <ProgressBar value={c.progress.masteryPct} tone="green" label="Mastery" />
                </div>
              </div>
              <p className="mt-3 text-xs text-muted">{c.dueDate ? `Due ${c.dueDate}` : "No due date"}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
