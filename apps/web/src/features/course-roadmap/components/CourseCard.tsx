"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/ui";
import { formatDate } from "@/lib/utils";
import type { Course } from "../types";

/**
 * One course in the grid on /pm/courses (and on /trainee/roadmap).
 *
 * `basePath` is the route the card links to: "/pm/courses" for the PM, "/trainee/roadmap" for a user.
 * The card itself is the same in both places; only the link differs.
 */
export function CourseCard({ course, basePath }: { course: Course; basePath: string }) {
  return (
    <Link
      href={`${basePath}/${course.id}`}
      className="group flex flex-col rounded-xl border border-line bg-white p-5 transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink group-hover:text-brand-700">{course.title}</h2>
        <Badge tone={course.isApproved ? "green" : "amber"}>{course.isApproved ? "Approved" : "Awaiting approval"}</Badge>
      </div>

      {course.description && <p className="mt-2 line-clamp-2 text-sm text-muted">{course.description}</p>}

      {course.targetSkills.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {course.targetSkills.slice(0, 5).map((skill) => (
            <li key={skill}>
              <Badge tone="blue">{skill}</Badge>
            </li>
          ))}
          {course.targetSkills.length > 5 && <li className="self-center text-xs text-muted">+{course.targetSkills.length - 5} more</li>}
        </ul>
      )}

      <p className="mt-4 pt-3 border-t border-line text-xs text-muted">Created {formatDate(course.createdAt)}</p>
    </Link>
  );
}
