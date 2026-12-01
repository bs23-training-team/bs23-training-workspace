"use client";

import { useEffect, useState } from "react";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/ui";
import { useMe } from "@/features/shell";
import { CourseCard, errorMessage, fetchCourse, type Course, type CourseWithModules } from "@/features/course-roadmap";
import { getAssignedCourseIds } from "@/features/course-roadmap/dev-assignments";

/**
 * The trainee's learning roadmap: the courses assigned to them.
 *
 * The assignment ids come from the temporary dev layer (localStorage) until the assignment backend
 * lands. The courses themselves come from the real API, one call per course.
 */
export default function TraineeRoadmapPage() {
  const { user } = useMe();
  const userId = user.id;

  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setError(null);
      try {
        const ids = await getAssignedCourseIds(userId);
        // One course may fail (deleted meanwhile); the others should still show.
        const results = await Promise.all(
          ids.map((id) =>
            fetchCourse(id).then(
              (course) => course,
              () => null,
            ),
          ),
        );
        const loaded = results.filter((course): course is CourseWithModules => course !== null);
        if (cancelled) return;
        setCourses(loaded);
        setLoading(false);
      } catch (e) {
        if (cancelled) return;
        setError(errorMessage(e, "Could not load your courses."));
        setLoading(false);
      }
    };

    // The load is started in a microtask, so no state is set synchronously in the effect body.
    void Promise.resolve().then(() => load());
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return (
    <div>
      <PageHeader
        title="Learning Roadmap"
        description="The courses assigned to you. Open one to see its roadmap: the modules to work through, in order."
      />

      {loading ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy>
          {Array.from({ length: 3 }).map((_, i) => (
            <li key={i} className="h-52 animate-pulse rounded-xl border border-line bg-white" />
          ))}
          <span className="sr-only">Loading your courses…</span>
        </ul>
      ) : error ? (
        <ErrorState message={error} />
      ) : courses.length === 0 ? (
        <EmptyState
          title="No courses assigned yet"
          description="Courses appear here once your PM assigns them to you."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <li key={course.id}>
              <CourseCard course={course} basePath="/trainee/roadmap" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
