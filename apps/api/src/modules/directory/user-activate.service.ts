import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { ActivateUserRequest, UserProfileResponse } from '@bs23/contracts';
import { PrismaService } from '../../prisma/prisma.service.js';
import { forbiddenScope, type PmActor } from './directory.actor.js';
import { UserProfileService } from './user-profile.service.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Bring an archived user back to All Users (the "Active" button on the Archive page).
 *
 *  - only the PM who manages the user may do it; a user of another workspace is "not found"
 *  - a user archived by hand before the departure date keeps that date
 *  - a user whose departure date has passed (or is not set) needs a new departure date after today, and after the
 *    onboarding date; otherwise the departure-date job would archive the user again
 *  - the activation is written into the RND feedback history, as the archiving is
 */
@Injectable()
export class UserActivateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profiles: UserProfileService,
  ) {}

  async activateUser(actor: PmActor, userId: string, input: ActivateUserRequest): Promise<UserProfileResponse> {
    const user = await this.prisma.user.findFirst({
      where: { userId, workspaceId: actor.workspaceId },
      select: { pmId: true, archivedAt: true, onboardDate: true, departureDate: true },
    });
    if (!user) throw new NotFoundException('User not found.');
    if (user.pmId !== actor.pmId) throw forbiddenScope('user');
    if (!user.archivedAt) throw new ConflictException('This user is not archived.');

    const today = new Date().toISOString().slice(0, 10);
    const current = user.departureDate ? user.departureDate.toISOString().slice(0, 10) : null;
    const given = input.departureDate?.trim() || null;
    const departure = given ?? (current && current > today ? current : null);
    if (!departure) throw new BadRequestException('Set a new departure date after today to bring this user back.');
    if (!DATE.test(departure) || Number.isNaN(Date.parse(`${departure}T00:00:00Z`))) throw new BadRequestException('Enter the date as YYYY-MM-DD.');
    if (departure <= today) throw new BadRequestException('The departure date must be after today.');
    if (departure <= user.onboardDate.toISOString().slice(0, 10)) throw new BadRequestException('The departure date must be after the onboarding date.');

    try {
      await this.prisma.$transaction(async (tx) => {
        // Conditional write: two PMs clicking at once activate once.
        const done = await tx.user.updateMany({
          where: { userId, archivedAt: { not: null } },
          data: { archivedAt: null, departureDate: new Date(`${departure}T00:00:00Z`) },
        });
        if (done.count === 0) throw new ConflictException('This user is not archived.');
        const latest = await tx.feedbackVersion.findFirst({ where: { userId }, orderBy: { version: 'desc' }, select: { version: true } });
        await tx.feedbackVersion.create({
          data: { workspaceId: actor.workspaceId, userId, authorId: actor.pmId, version: (latest?.version ?? 0) + 1, text: `Activated. Departure date ${departure}.` },
        });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('The history was changed by someone else. Reload and try again.');
      throw error;
    }
    return this.profiles.getProfile(actor, userId);
  }
}
