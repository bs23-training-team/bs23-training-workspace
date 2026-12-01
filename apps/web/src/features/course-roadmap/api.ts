import { request } from "@/lib/api-client";
import type { Course, CourseWithModules, Lesson } from "./types";

/** GET /courses - the PM's courses, newest first. The workspace comes from the signed-in user. */
export async function fetchCourses(): Promise<Course[]> {
  return request<Course[]>("/courses");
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
export async function generateCourse(title: string): Promise<CourseWithModules> {
  return request<CourseWithModules>("/courses/generate", {
    method: "POST",
    body: { title },
  });
}

/** One trainee a course is assigned to. */
export type CourseAssignee = {
  userId: string;
  name: string;
  assignedAt: string;
  dueDate: string | null;
};

/** GET /courses/:id/assignments - the trainees the course is assigned to. */
export async function fetchCourseAssignees(courseId: string): Promise<CourseAssignee[]> {
  return request<CourseAssignee[]>(`/courses/${encodeURIComponent(courseId)}/assignments`);
}

/** POST /courses/:id/assignments - assigns the course to a trainee. */
export async function assignCourseToUser(courseId: string, userId: string): Promise<void> {
  await request(`/courses/${encodeURIComponent(courseId)}/assignments`, {
    method: "POST",
    body: { userId },
  });
}

/** DELETE /courses/:id/assignments/:userId - removes the assignment of the course to a trainee. */
export async function unassignCourseFromUser(courseId: string, userId: string): Promise<void> {
  await request(`/courses/${encodeURIComponent(courseId)}/assignments/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
}

/** GET /courses/assigned/ids - the ids of the courses assigned to the signed-in trainee. */
export async function fetchMyAssignedCourseIds(): Promise<string[]> {
  return request<string[]>("/courses/assigned/ids");
}
