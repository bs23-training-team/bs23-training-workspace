"use client";

import { useEffect, useState } from "react";
import { getAssignedCourseIds } from "@/features/course-roadmap/dev-assignments";

/**
 * Is this course assigned to this person?
 *
 * Until the assignment backend lands the answer comes from the temporary dev layer (localStorage).
 * This is a UI check only, NOT access control: `GET /courses/:id` returns any course of the workspace,
 * including the ones that were never approved, so a trainee who knows the id can open the course
 * regardless of this answer.
 */
export function useAssignedCourse(courseId: string, userId: string) {
  const [assigned, setAssigned] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const ids = await getAssignedCourseIds(userId);
        if (cancelled) return;
        setAssigned(ids.includes(courseId));
      } catch {
        // The storage cannot be read: treat the course as not assigned.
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
  }, [courseId, userId]);

  return { assigned, loading };
}
