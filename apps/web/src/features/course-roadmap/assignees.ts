"use client";

import { request } from "@/lib/api-client";
import type { UserListResponse } from "@bs23/contracts";

/** One user of the shared directory. */
export type AssignableUser = {
  userId: string;
  name: string;
};

/** The API returns at most 50 users per page, so the list is read page by page. */
const PAGE_SIZE = 50;

/**
 * Every active user of the shared database, read from the directory API.
 *
 * The list is paged: the API answers one page at a time, so every page is read until the last
 * one. A user added to the database appears here without any change to this code.
 */
export async function fetchAssignableUsers(): Promise<AssignableUser[]> {
  const users: AssignableUser[] = [];
  let page = 1;

  for (;;) {
    const response = await request<UserListResponse>(
      `/directory/users?page=${page}&pageSize=${PAGE_SIZE}`,
    );
    for (const item of response.items) {
      users.push({ userId: item.userId, name: item.name });
    }
    if (page >= response.totalPages) break;
    page += 1;
  }

  return users;
}
