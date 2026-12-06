"use client";

// Real API client of the notifications module (the bell and the PM's check boxes). Every call goes through the shared client
// (docs/web-api-integration.md section 4). No rule here: the API says which notices an account sees, which are hidden by a PM's check
// boxes, and what "mark all as read" leaves alone.

import type {
  NotificationListResponse,
  NotificationPreferencesResponse,
  UnreadCountResponse,
  UpdateNotificationPreferenceRequest,
} from "@bs23/contracts";
import { ApiError, request } from "@/lib/api-client";

/** The text to show for a failed call: the API's own message. */
export function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong. Try again.";
}

/** The newest notices of the signed-in account (a PM or a user). */
export function listNotifications(limit = 30): Promise<NotificationListResponse> {
  return request<NotificationListResponse>(`/notifications?limit=${limit}`);
}

/** The red number on the bell. */
export function getUnreadCount(): Promise<UnreadCountResponse> {
  return request<UnreadCountResponse>("/notifications/unread-count");
}

export function markNotificationRead(id: string): Promise<void> {
  return request<void>(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" });
}

export function markAllNotificationsRead(): Promise<void> {
  return request<void>("/notifications/read-all", { method: "PATCH" });
}

/** The check boxes of a PM's Settings > Notifications. A user has none (the API answers 403). */
export function getNotificationPreferences(): Promise<NotificationPreferencesResponse> {
  return request<NotificationPreferencesResponse>("/notifications/preferences");
}

export function setNotificationPreference(group: string, enabled: boolean): Promise<NotificationPreferencesResponse> {
  const body: UpdateNotificationPreferenceRequest = { group, enabled };
  return request<NotificationPreferencesResponse>("/notifications/preferences", { method: "PUT", body });
}
