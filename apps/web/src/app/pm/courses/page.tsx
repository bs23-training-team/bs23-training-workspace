"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, EmptyState, ErrorState, PageHeader } from "@/components/ui/ui";
import { useToast } from "@/components/ui/toast";
import { CourseCard, errorMessage, fetchCourses, generateCourse, getWorkspaceId, hasWorkspaceId, type Course } from "@/features/course-roadmap";

type GenerateState =
  | { status: "idle" }
  | { status: "running"; title: string }
  | { status: "failed"; title: string; message: string };

export default function CoursesPage() {
  return (
    <Suspense fallback={<div className="h-52 animate-pulse rounded-xl border border-line bg-white" />}>
      <CoursesList />
    </Suspense>
  );
}

function CoursesList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const workspaceId = getWorkspaceId();
  const generateTitle = (searchParams.get("generate") ?? "").trim();

  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [generate, setGenerate] = useState<GenerateState>({ status: "idle" });

  // React runs effects twice in StrictMode, and the generation takes minutes, so it must not run twice.
  const startedRef = useRef(false);

  const loadCourses = useCallback(async () => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    setListError(null);
    try {
      const loaded = await fetchCourses(workspaceId);
      setCourses(loaded);
    } catch (e) {
      setListError(errorMessage(e, "Could not load the courses."));
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    // The load is started in a microtask, so no state is set synchronously in the effect body.
    void Promise.resolve().then(() => loadCourses());
  }, [loadCourses]);

  const runGenerate = useCallback(
    async (title: string) => {
      if (!workspaceId) return;
      setGenerate({ status: "running", title });
      try {
        await generateCourse(workspaceId, title);
        // The query parameter goes away so a reload does not start the AI again.
        router.replace("/pm/courses");
        await loadCourses();
        setGenerate({ status: "idle" });
        toast(`"${title}" is ready.`);
      } catch (e) {
        setGenerate({ status: "failed", title, message: errorMessage(e, "The course could not be generated.") });
      }
    },
    [loadCourses, router, toast, workspaceId],
  );

  // Generate exactly once, and only when the page was opened with ?generate=<title>.
  useEffect(() => {
    if (!generateTitle || !workspaceId) return;
    if (startedRef.current) return;
    startedRef.current = true;
    void runGenerate(generateTitle);
  }, [generateTitle, runGenerate, workspaceId]);

  const retryGenerate = () => {
    if (generate.status === "failed") void runGenerate(generate.title);
  };

  return (
    <div>
      <PageHeader
        title="Learning Roadmap"
        description="Courses for your trainees. Open one to see its roadmap: the modules to work through, in order."
      />

      {!hasWorkspaceId() && (
        <div className="mb-4">
          <Alert tone="amber" title="No workspace configured">
            Create <code className="font-mono">Course</code> 
          </Alert>
        </div>
      )}

      {loading ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy>
          {Array.from({ length: 6 }).map((_, i) => (
            <li key={i} className="h-52 animate-pulse rounded-xl border border-line bg-white" />
          ))}
          <span className="sr-only">Loading the courses…</span>
        </ul>
      ) : listError ? (
        <ErrorState message={listError} onRetry={() => void loadCourses()} />
      ) : courses.length === 0 && generate.status !== "running" ? (
        <EmptyState
          title="No courses yet"
          description="Courses appear here once they are generated. A skill assessment can suggest one for you to create."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {generate.status === "running" && (
            <li className="flex flex-col rounded-xl border-2 border-dashed border-brand-300 bg-brand-50 p-5" aria-busy>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" aria-hidden />
                <Badge tone="blue">Generating</Badge>
              </div>
              <p className="mt-3 text-sm font-semibold text-ink">Generating &apos;{generate.title}&apos;...</p>
              <p className="mt-1 text-sm text-muted">This can take a few minutes. You can keep this page open.</p>
              <div className="mt-4 space-y-2" aria-hidden>
                <div className="h-3 w-full animate-pulse rounded bg-brand-100" />
                <div className="h-3 w-4/5 animate-pulse rounded bg-brand-100" />
              </div>
            </li>
          )}

          {generate.status === "failed" && (
            <li className="flex flex-col rounded-xl border border-red-200 bg-red-50 p-5" role="alert">
              <Badge tone="red">Generation failed</Badge>
              <p className="mt-3 text-sm font-semibold text-ink">Could not generate &apos;{generate.title}&apos;</p>
              <p className="mt-1 text-sm text-red-800">{generate.message}</p>
              <div className="mt-4">
                <Button size="sm" variant="secondary" onClick={retryGenerate}>
                  Retry
                </Button>
              </div>
            </li>
          )}

          {courses.map((course) => (
            <li key={course.id}>
              <CourseCard course={course} basePath="/pm/courses" />
            </li>
          ))}
        </ul>
      )}

      <p className="mt-6 text-xs text-muted">
        Want a specific course? Ask for it in a skill assessment, or{" "}
        <Link href="/pm/courses?generate=React" className="text-brand-700 underline hover:text-brand-600">
          generate one now
        </Link>
        .
      </p>
    </div>
  );
}
