"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { ErrorState, Loading } from "@/components/ui/ui";
import { fetchCourse, fetchLesson } from "../api";
import type { CourseMode } from "../types";
import { useAsyncData } from "../useAsyncData";
import { LessonMarkdown } from "./LessonMarkdown";

/**
 * One lesson: the markdown content, the references and the links to the neighbouring lessons.
 *
 * The same view is used by the PM and by a trainee; only `basePath` (where the links point) differs.
 */
export function LessonView({
  courseId,
  lessonId,
  basePath,
  mode,
}: {
  courseId: string;
  lessonId: string;
  basePath: string;
  mode: CourseMode;
}) {
  // Both calls: the lesson for the content, the course for the breadcrumb and the neighbours.
  const { data, loading, error, reload } = useAsyncData(
    async () => {
      const [lesson, course] = await Promise.all([fetchLesson(lessonId), fetchCourse(courseId)]);
      return { lesson, course };
    },
    "Could not load the lesson.",
    courseId,
    lessonId,
  );

  if (loading) return <Loading label="Loading the lesson…" />;
  if (error) return <ErrorState message={error} onRetry={() => void reload()} />;
  if (!data) return null;

  const { lesson, course } = data;
  const courseModule = course.modules.find((m) => m.id === lesson.moduleId);
  const lessons = courseModule ? [...courseModule.lessons].sort((a, b) => a.order - b.order) : [];
  const index = lessons.findIndex((l) => l.id === lesson.id);
  const previous = index > 0 ? lessons[index - 1] : null;
  const next = index >= 0 && index < lessons.length - 1 ? lessons[index + 1] : null;
  // The PM looks at the course as something they manage; a trainee at something they were given.
  const rootLabel = mode === "pm" ? "Courses" : "My courses";

  return (
    <div>
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href={basePath} className="hover:text-ink">
          {rootLabel}
        </Link>
        <span aria-hidden className="mx-1.5">
          /
        </span>
        <Link href={`${basePath}/${course.id}`} className="hover:text-ink">
          {course.title}
        </Link>
        {courseModule && (
          <>
            <span aria-hidden className="mx-1.5">
              /
            </span>
            <Link href={`${basePath}/${course.id}/modules/${courseModule.id}`} className="hover:text-ink">
              {courseModule.title}
            </Link>
          </>
        )}
      </nav>

      <header className="mt-3 border-b border-line pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{lesson.title}</h1>
      </header>

      <article className="mt-6">
        <LessonMarkdown markdown={lesson.markdown} />
      </article>

      {lesson.references.length > 0 && (
        <section className="mt-10" aria-labelledby="references-heading">
          <h2 id="references-heading" className="text-sm font-semibold text-ink">
            References
          </h2>
          <ul className="mt-3 space-y-2">
            {lesson.references.map((reference) => (
              <li key={reference.url}>
                <a
                  href={reference.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-brand-700 underline underline-offset-2 hover:text-brand-600"
                >
                  {reference.source}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav aria-label="Lesson navigation" className="mt-10 flex items-center justify-between gap-3 border-t border-line pt-4">
        {previous ? (
          <Link
            href={`${basePath}/${course.id}/lessons/${previous.id}`}
            className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">Previous: {previous.title}</span>
          </Link>
        ) : (
          <span />
        )}

        {next && (
          <Link
            href={`${basePath}/${course.id}/lessons/${next.id}`}
            className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted hover:text-ink"
          >
            <span className="truncate">Next: {next.title}</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
          </Link>
        )}
      </nav>
    </div>
  );
}
