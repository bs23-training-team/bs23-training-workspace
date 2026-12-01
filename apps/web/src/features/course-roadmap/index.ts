// Public surface of the course-roadmap feature: what pages and other features may import.
//
// The same components and views serve the PM (/pm/courses) and the trainee (/trainee/roadmap). They take
// a `basePath` (where the links point) and a `mode` ("pm" | "user"), which decides which controls show.

export { AssignCourseBar } from "./components/AssignCourseBar";
export { CourseCard } from "./components/CourseCard";
export { CourseRoadmapBody, CourseRoadmapView } from "./components/CourseRoadmapView";
export { LessonMarkdown } from "./components/LessonMarkdown";
export { LessonView } from "./components/LessonView";
export { ModuleView } from "./components/ModuleView";
export { RoadmapConnector } from "./components/RoadmapConnector";
export { RoadmapNode } from "./components/RoadmapNode";
export { RoadmapPill } from "./components/RoadmapPill";
export { RoadmapSpine } from "./components/RoadmapSpine";
export { VideoCard } from "./components/VideoCard";

export { fetchCourse, fetchCourses, fetchLesson, generateCourse } from "./api";
export { errorMessage } from "./errors";
export { devPersonById, DEV_PEOPLE, type DevPerson } from "./dev-people";
export {
  assignCourse,
  getAssignedCourseIds,
  getAssignees,
  listAssignablePeople,
  unassignCourse,
} from "./dev-assignments";
export { getWorkspaceId, hasWorkspaceId } from "./workspace";
export { useAsyncData } from "./useAsyncData";
export { formatViews, normalizeVideo, normalizeVideos, thumbnailFor } from "./videos";
export type { Course, CourseMode, CourseModule, CourseWithModules, Lesson, LessonSummary, Video } from "./types";
