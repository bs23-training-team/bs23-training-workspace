import { Injectable, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_PEERS_PAGE_SIZE,
  MAX_PEERS_PAGE_SIZE,
  type PeerListQuery,
  type PeerListResponse,
} from '@bs23/contracts';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { TraineeActor } from './directory.actor.js';

/**
 * The people a user can pick in the kudos picker: the active users of the caller's workspace who have the same type
 * (`resource`) as the caller, without the caller. Kudos go only between users of the same type (TRAINEE to TRAINEE,
 * SBU to SBU, ...), so another type would be refused later. Team and PM group do not matter.
 * Only the User ID and the name are returned: no email, no PM id, no feedback. Archived users are left out.
 */
@Injectable()
export class PeersService {
  constructor(private readonly prisma: PrismaService) {}

  async listPeers(actor: TraineeActor, query: PeerListQuery): Promise<PeerListResponse> {
    // The caller must be an active user of the workspace. An archived user has no page, so it is "not found"
    // (same as /directory/me).
    const me = await this.prisma.user.findFirst({
      where: { userId: actor.userId, workspaceId: actor.workspaceId, archivedAt: null },
      select: { userId: true, resource: true },
    });
    if (!me) throw new NotFoundException('User not found.');

    const limit = Math.min(Math.max(query.limit ?? DEFAULT_PEERS_PAGE_SIZE, 1), MAX_PEERS_PAGE_SIZE);

    // Keyset paging on the User ID: stable even when someone is added or archived between two pages.
    const rows = await this.prisma.user.findMany({
      where: {
        workspaceId: actor.workspaceId,
        resource: me.resource,
        archivedAt: null,
        userId: { not: actor.userId, ...(query.cursor && { gt: query.cursor }) },
      },
      orderBy: { userId: 'asc' },
      take: limit + 1,
      select: { userId: true, name: true },
    });

    const items = rows.slice(0, limit);
    const last = items[items.length - 1];
    return { items, nextCursor: rows.length > limit && last ? last.userId : null };
  }
}
