"use client";

import { useEffect, useState } from "react";
import { fetchMyAssignedCourseIds } from "@/features/course-roadmap";

/**
 * Is this course assigned to this person?
 *
 * The answer comes from the assignment backend (GET /courses/assigned/ids), which only ever
 * answers with the courses of the signed-in trainee. There is no user id to pass: the API knows
 * who is asking.
 *
 * This is a UI check only, NOT access control: `GET /courses/:id` returns any course of the workspace,
 * including the ones that were never approved, so a trainee who knows the id can open the course
 * regardless of this answer.
 */
export function useAssignedCourse(courseId: string) {
  const [assigned, setAssigned] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const ids = await fetchMyAssignedCourseIds();
        if (cancelled) return;
        setAssigned(ids.includes(courseId));
      } catch {
        // The list cannot be read: treat the course as not assigned.
        if (cancelled) return;
        setAssigned(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    // The load is started in a microtask, so no state is set synchronously in the effect body.
    void Promise.resolve().then(() => load());
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  return { assigned, loading };
}
