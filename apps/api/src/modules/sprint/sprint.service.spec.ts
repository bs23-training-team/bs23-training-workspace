import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SprintService } from './sprint.service.js';
import { SprintRepository } from './sprint.repository.js';
import { SprintError } from './errors.js';
import { CLOCK } from './time/clock.port.js';
import { CALENDAR } from './ports/calendar.port.js';
import { XP_LEDGER } from './ports/xp-ledger.port.js';
import { APPROVAL_MAIL } from './ports/approval-mail.port.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
loadEnv({ path: path.resolve(__dirname, '../../../.env') });
loadEnv({ path: path.resolve(process.cwd(), '.env') });

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)('SprintService owner-replied task rules (DB-backed)', () => {
  let service: SprintService;
  let prisma: PrismaService;
  let dbReady = false;

  const actor = {
    role: 'USER' as const,
    userId: 'user-owner-reply-test',
    workspaceId: 'ws-owner-reply-test',
  };
  const ownerId = 'owner-reply-test';
  const pmId = 'pm-owner-reply-test';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule],
      providers: [
        SprintRepository,
        SprintService,
        { provide: CLOCK, useValue: { now: () => new Date('2026-11-25T05:00:00.000Z') } },
        {
          provide: CALENDAR,
          useValue: {
            isWorkingDay: vi.fn().mockResolvedValue(true),
            isSprintDay: vi.fn().mockResolvedValue(true),
            previousWorkingDay: vi.fn().mockResolvedValue('2026-11-24'),
            findDeadlineForDay: vi.fn().mockResolvedValue(new Date('2026-11-25T12:00:00.000Z')),
          },
        },
        { provide: XP_LEDGER, useValue: { awardOnTimeSprint: vi.fn() } },
        { provide: APPROVAL_MAIL, useValue: { requestOwnerApproval: vi.fn() } },
      ],
    }).compile();

    prisma = moduleRef.get(PrismaService);
    service = moduleRef.get(SprintService);

    try {
      const rows = await prisma.$queryRaw<Array<{ regclass: string | null }>>`
        SELECT to_regclass('public."SprintTask"')::text AS regclass
      `;
      dbReady = Boolean(rows[0]?.regclass);
    } catch {
      dbReady = false;
    }
  }, 30000);

  beforeEach(async () => {
    if (!dbReady) return;
    await prisma.sprintTask.deleteMany({ where: { workspaceId: actor.workspaceId } });
    await prisma.taskOwner.deleteMany({ where: { id: ownerId } });
    await prisma.user.deleteMany({ where: { userId: { in: [actor.userId, pmId] } } });
    await prisma.pm.deleteMany({ where: { pmId } });
    await prisma.workspace.deleteMany({ where: { id: actor.workspaceId } });

    await prisma.workspace.create({
      data: { id: actor.workspaceId, name: 'Sprint Test WS', slug: 'ws-owner-reply-test' },
    });
    await prisma.pm.create({
      data: {
        pmId,
        workspaceId: actor.workspaceId,
        email: 'pm-owner-reply-test@test.local',
        name: 'PM Reviewer',
      },
    });
    await prisma.user.createMany({
      data: [
        {
          userId: actor.userId,
          workspaceId: actor.workspaceId,
          pmId,
          email: 'sprint-user-test@test.local',
          name: 'Sprint User',
          resource: 'TRAINEE',
          position: 'FULLSTACK',
          attendanceMode: 'PHYSICAL',
          onboardDate: new Date('2026-01-01T00:00:00.000Z'),
        },
        {
          userId: pmId,
          workspaceId: actor.workspaceId,
          pmId,
          email: 'pm-user-test@test.local',
          name: 'PM User',
          resource: 'SBU',
          position: 'FULLSTACK',
          attendanceMode: 'PHYSICAL',
          onboardDate: new Date('2026-01-01T00:00:00.000Z'),
        },
      ],
    });
    await prisma.taskOwner.create({
      data: {
        id: ownerId,
        workspaceId: actor.workspaceId,
        name: 'Task Owner',
        kind: 'SBU',
        email: 'owner-reply-test@test.local',
      },
    });
  }, 30000);

  afterAll(async () => {
    if (!prisma) return;
    if (dbReady) {
      await prisma.sprintTask.deleteMany({ where: { workspaceId: actor.workspaceId } });
      await prisma.taskOwner.deleteMany({ where: { id: ownerId } });
      await prisma.user.deleteMany({ where: { userId: { in: [actor.userId, pmId] } } });
      await prisma.pm.deleteMany({ where: { pmId } });
      await prisma.workspace.deleteMany({ where: { id: actor.workspaceId } });
    }
    await prisma.$disconnect();
  }, 30000);

  it(
    'skips open tasks with ownerRepliedAt set during carryForward while carrying other open tasks, and rejects updateTask',
    async () => {
      if (!dbReady) return;
      const sourceDate = new Date('2026-11-24T00:00:00.000Z');

      const answeredOpenTask = await prisma.sprintTask.create({
        data: {
          workspaceId: actor.workspaceId,
          userId: actor.userId,
          date: sourceDate,
          title: 'Answered open task',
          description: 'Already replied by owner',
          category: 'SBU',
          plannedHours: 2,
          actualHours: 1,
          blocker: '',
          done: false,
          ownerId,
          verification: 'VERIFIED',
          ownerRequestedAt: new Date('2026-11-24T02:00:00.000Z'),
          ownerRepliedAt: new Date('2026-11-24T04:00:00.000Z'),
          ownerReplyById: pmId,
        },
      });

      const normalOpenTask = await prisma.sprintTask.create({
        data: {
          workspaceId: actor.workspaceId,
          userId: actor.userId,
          date: sourceDate,
          title: 'Normal open task',
          description: 'Should carry forward',
          plannedHours: 3,
          actualHours: 0,
          blocker: '',
          done: false,
        },
      });

      const carriedResult = await service.carryForward(actor, '2026-11-25');
      const carriedTitles = carriedResult.carried.map((t) => t.title);
      expect(carriedTitles).toContain('Normal open task');
      expect(carriedTitles).not.toContain('Answered open task');

      await expect(
        service.updateTask(actor, answeredOpenTask.id, { title: 'Updated title' }),
      ).rejects.toMatchObject({
        code: 'VALIDATION_ERROR' satisfies SprintError['code'],
      });

      await expect(
        service.updateTask(actor, normalOpenTask.id, { title: 'Updated normal task' }),
      ).resolves.toMatchObject({
        title: 'Updated normal task',
      });
    },
    30000,
  );
});
