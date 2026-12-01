import { request } from "@/lib/api-client";
import type { Course, CourseWithModules, Lesson } from "./types";

/** GET /courses?workspaceId=... - the PM's courses, newest first. */
export async function fetchCourses(workspaceId: string): Promise<Course[]> {
  return request<Course[]>(`/courses?workspaceId=${encodeURIComponent(workspaceId)}`);
}

/** GET /courses/:id - the course with its modules (ordered) and their lessons. */
export async function fetchCourse(courseId: string): Promise<CourseWithModules> {
  return request<CourseWithModules>(`/courses/${encodeURIComponent(courseId)}`);
}

/** GET /courses/lessons/:lessonId - the lesson with its markdown content. */
export async function fetchLesson(lessonId: string): Promise<Lesson> {
  return request<Lesson>(`/courses/lessons/${encodeURIComponent(lessonId)}`);
}

/**
 * POST /courses/generate - asks the AI to write the whole course (outline, lessons, references, videos).
 * It is SLOW: minutes, not seconds. If a course with the same title already exists the API returns it at once.
 *
 * The workspace is NOT sent: the API takes it from the signed-in PM.
 */
export async function generateCourse(
  _workspaceId: string,
  title: string,
): Promise<CourseWithModules> {
  return request<CourseWithModules>("/courses/generate", {
    method: "POST",
    body: { title },
  });
}
