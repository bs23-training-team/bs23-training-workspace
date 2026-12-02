import { randomUUID } from 'node:crypto';
import type { UserResource } from '../../../generated/prisma/enums.js';
import type { PrismaService } from '../../../prisma/prisma.service.js';
import { XpLedgerService, XpRulesService } from '../../growth-core/index.js';
import { createTestPrisma } from '../../growth-core/testing/test-db.js';
import { parseDay } from '../../growth-core/time/org-time.js';
import { NotificationsService } from '../../notifications/notifications.service.js';
import { KudosService } from './kudos.service.js';

// Kudos with E01's REAL NotificationsService (the other kudos specs use a fake that records notices in memory).
// Checks that the notices are really saved in the Notification table, with the right owner, and that a refused kudos saves none.
// Needs the local database (pnpm infra:up, db:deploy). Run: pnpm --filter api test:e2e
// Own temporary workspace, users and notices, removed afterwards. A1 and A2 belong to PM001, B1 to PM002, S1 (SBU) to PM001.

describe('KudosService notices with the real NotificationsService (database)', () => {
  const tag = randomUUID().slice(0, 6);
  const id = (name: string) => `TN${name}${tag}`;
  const [A1, A2, B1, S1] = [id('A1'), id('A2'), id('B1'), id('S1')];

  let prisma: PrismaService;
  let kudos: KudosService;
  let workspaceId: string;

  const makeUser = (userId: string, pmId: string, resource: UserResource = 'TRAINEE') =>
    prisma.user.create({
      data: {
        userId,
        workspaceId,
        email: `${userId.toLowerCase()}@notice-test.invalid`,
        name: `Name ${userId}`,
        resource,
        pmId,
        position: 'BACKEND',
        attendanceMode: 'ONLINE',
        onboardDate: parseDay('2026-01-01'),
      },
    });
  const send = (from: string, to: string) =>
    kudos.send({ workspaceId, fromUserId: from, toUserId: to, category: 'HELPFUL', message: 'Thanks for the help' });
  const notices = () => prisma.notification.findMany({ where: { workspaceId }, orderBy: { createdAt: 'asc' } });

  beforeAll(async () => {
    prisma = createTestPrisma();
    workspaceId = (await prisma.workspace.create({ data: { name: 'Notice test', slug: `t-notice-${tag}` } })).id;
    await prisma.xpRule.create({ data: { workspaceId } });
    await makeUser(A1, 'PM001');
    await makeUser(A2, 'PM001');
    await makeUser(B1, 'PM002');
    await makeUser(S1, 'PM001', 'SBU');
  });

  beforeEach(() => {
    kudos = new KudosService(prisma, new XpLedgerService(prisma), new XpRulesService(prisma), new NotificationsService(), {
      now: () => new Date('2026-11-16T06:00:00Z'), // Monday noon in Dhaka
    });
  });

  afterEach(async () => {
    await prisma.notification.deleteMany({ where: { workspaceId } });
    await prisma.xpReview.deleteMany({ where: { workspaceId } });
    await prisma.xpEvent.deleteMany({ where: { workspaceId } });
    await prisma.kudos.deleteMany({ where: { workspaceId } });
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { workspaceId } });
    await prisma.xpReview.deleteMany({ where: { workspaceId } });
    await prisma.xpEvent.deleteMany({ where: { workspaceId } });
    await prisma.kudos.deleteMany({ where: { workspaceId } });
    await prisma.user.deleteMany({ where: { workspaceId } });
    await prisma.xpRule.deleteMany({ where: { workspaceId } });
    await prisma.workspace.deleteMany({ where: { id: workspaceId } });
    await prisma.$disconnect();
  });

  it('a kudos saves one "Kudos received" notice for the receiver only: unread, with the sender and the message, and no PM notice', async () => {
    await send(A1, A2);

    const rows = await notices();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ workspaceId, userId: A2, pmId: null, category: 'Kudos received', title: 'Kudos received', readAt: null });
    expect(rows[0]?.message).toContain(`Name ${A1}`);
    expect(rows[0]?.message).toContain('Thanks for the help');
  });

  it('a mutual exchange between people of two PMs saves one "Suspicious kudos" notice for each PM (and none for a user)', async () => {
    await send(A1, B1);
    await send(B1, A1);

    const pmRows = (await notices()).filter((n) => n.pmId !== null);
    expect(pmRows.map((n) => n.pmId ?? '').sort((a, b) => a.localeCompare(b))).toEqual(['PM001', 'PM002']);
    for (const row of pmRows) expect(row).toMatchObject({ userId: null, category: 'Suspicious kudos', readAt: null });
    expect((await notices()).filter((n) => n.userId !== null)).toHaveLength(2); // one "Kudos received" for each kudos
  });

  it('a mutual exchange between two people of the same PM saves only one "Suspicious kudos" notice', async () => {
    await send(A1, A2);
    await send(A2, A1);

    const pmRows = (await notices()).filter((n) => n.pmId !== null);
    expect(pmRows).toHaveLength(1);
    expect(pmRows[0]).toMatchObject({ pmId: 'PM001', category: 'Suspicious kudos' });
  });

  it('a refused kudos saves no notice (another type, and the same person again inside the cooldown)', async () => {
    await expect(send(A1, S1)).rejects.toMatchObject({ code: 'FORBIDDEN_SCOPE' });
    expect(await notices()).toHaveLength(0);

    await send(A1, A2);
    expect(await notices()).toHaveLength(1);
    await expect(send(A1, A2)).rejects.toMatchObject({ code: 'COOLDOWN' });
    expect(await notices()).toHaveLength(1);
  });
});
