import { UnauthorizedException } from '@nestjs/common';
import type { AttendanceActor } from './dto/erp-attendance.dto.js';

export interface RequestWithUser {
  user?: { sub?: string; workspaceId?: string; role?: 'PM' | 'USER' };
}

/** Identity comes only from req.user (docs/architecture.md §3.3 rule 7). */
export function actorOf(req: RequestWithUser): AttendanceActor {
  const { sub, workspaceId, role } = req.user ?? {};
  if (!sub || !workspaceId || !role) throw new UnauthorizedException('Authentication is required.');
  return { sub, workspaceId, role };
}

export const ymd = (d: Date): string => d.toISOString().slice(0, 10);
export const ymdToDate = (s: string): Date => new Date(`${s}T00:00:00Z`);

/** Trimmed text of 1..max characters, or null when it is not a string or out of bounds. */
export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length >= 1 && text.length <= max ? text : null;
}

export function bodyObject(body: unknown): Record<string, unknown> {
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}
