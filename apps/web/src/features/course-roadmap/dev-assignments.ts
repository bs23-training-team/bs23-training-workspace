/**
 * TEMPORARY. Replace with real endpoints when the identity/directory and assignment backend land.
 *
 * The assignments (which course belongs to which person) are kept in this browser's localStorage,
 * because there is no backend for them yet. The functions are async so that swapping them for real
 * API calls changes no caller.
 *
 * When the real backend lands, only this file changes: the same five functions with the same
 * signatures, calling the API instead of localStorage.
 */

import { DEV_PEOPLE, type DevPerson } from "./dev-people";

/** One localStorage key holds everything: { [courseId]: userId[] }. */
const STORAGE_KEY = "bs23-dev-course-assignments";

type AssignmentMap = Record<string, string[]>;

/** Reads the whole map. Returns an empty map when storage is unavailable or the content is broken. */
function readAll(): AssignmentMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as AssignmentMap;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    // Keep only the entries that are really a list of user ids.
    const clean: AssignmentMap = {};
    for (const [courseId, userIds] of Object.entries(parsed)) {
      if (Array.isArray(userIds)) clean[courseId] = userIds.filter((id): id is string => typeof id === "string");
    }
    return clean;
  } catch {
    // Storage unavailable (private mode) or the content is not JSON: start over.
    return {};
  }
}

/** Writes the whole map. Silently gives up when storage is unavailable or full. */
function writeAll(map: AssignmentMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota / privacy mode errors: the assignment is simply not kept.
  }
}

/** The people a course can be assigned to. */
export async function listAssignablePeople(): Promise<DevPerson[]> {
  return DEV_PEOPLE;
}

/** The people assigned to a course. */
export async function getAssignees(courseId: string): Promise<string[]> {
  return readAll()[courseId] ?? [];
}

/** The courses assigned to a person. */
export async function getAssignedCourseIds(userId: string): Promise<string[]> {
  const map = readAll();
  return Object.entries(map)
    .filter(([, userIds]) => userIds.includes(userId))
    .map(([courseId]) => courseId);
}

/** Assigns a course to a person. Assigning the same pair twice does not duplicate it. */
export async function assignCourse(courseId: string, userId: string): Promise<void> {
  const map = readAll();
  const current = map[courseId] ?? [];
  if (current.includes(userId)) {
    writeAll(map);
    return;
  }
  map[courseId] = [...current, userId];
  writeAll(map);
}

/** Removes the assignment of a course to a person. Removing one that is not there is not an error. */
export async function unassignCourse(courseId: string, userId: string): Promise<void> {
  const map = readAll();
  const current = map[courseId] ?? [];
  if (!current.includes(userId)) {
    writeAll(map);
    return;
  }
  map[courseId] = current.filter((id) => id !== userId);
  // A course with nobody left is dropped, so the storage does not fill with empty lists.
  if (map[courseId].length === 0) delete map[courseId];
  writeAll(map);
}
