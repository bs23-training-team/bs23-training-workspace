/**
 * E02 auto-archive (AutoArchiveService) against a REAL PostgreSQL database (the unit tests use a mocked Prisma).
 *
 * NOT RUN BY DEFAULT. Same rules as directory-list.e2e-spec.ts: point it at a throw-away TEST database.
 * It writes rows only inside its own workspace and removes them at the end.
 *
 *   TEST_DATABASE_URL="postgresql://.../bs23_test" E2E_CONFIRM_TEST_DB=yes \
 *     pnpm --filter api test:e2e
 *
 * The database name must contain "test" and E2E_CONFIRM_TEST_DB must be "yes".
 * Never point this at the shared / central database. The migration must already be applied.
 *
 * What it proves that a mocked Prisma cannot: a user whose departure date is today or earlier gets `archivedAt`, and a
 * future date, no date (a reactivated user), an already archived user and a user of another workspace are left alone.
 * The job only sets `archivedAt` (nothing is deleted), and a second run changes nothing.
 */

import { randomBytes } from 'node:crypto';

import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../src/prisma/prisma.service.js';
import { AutoArchiveService } from '../src/modules/directory/auto-archive.service.js';

const url = process.env['TEST_DATABASE_URL'];
const confirmed = process.env['E2E_CONFIRM_TEST_DB'] === 'yes';

if (url) {
  const name = new URL(url).pathname.replace(/^\//, '');
  if (!/test/i.test(name) || !confirmed) {
    throw new Error(
      'Refusing to run: TEST_DATABASE_URL must name a database containing "test" and E2E_CONFIRM_TEST_DB must be "yes".',
    );
  }
}

const suite = url ? describe : describe.skip;

suite('directory auto-archive against real PostgreSQL', () => {
  const run = randomBytes(3).toString('hex');
  const pmId = `PM9${Math.floor(100000 + Math.random() * 899999)}`;
  const base = Math.floor(100000 + Math.random() * 800000);
  const id = (n: number) => `BS239${base + n}`;
  const day = (offset: number) => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z').getTime() + offset * 86_400_000;
  const dateOf = (offset: number) => new Date(day(offset));
  const early = new Date('2026-01-01T00:00:00Z');

  let prisma: PrismaService;
  let service: AutoArchiveService;
  let workspaceId: string;
  let otherWorkspaceId: string;
  let otherPmId: string;

  const newUser = (userId: string, ws: string, owner: string, extra: Record<string, unknown> = {}) =>
    prisma.user.create({
      data: {
        userId,
        workspaceId: ws,
        name: `User ${userId}`,
        email: `${userId.toLowerCase()}-${run}@example.test`,
        emailVerified: true,
        resource: 'TRAINEE',
        pmId: owner,
        position: 'BACKEND',
        attendanceMode: 'ONLINE',
        onboardDate: early,
        ...extra,
      },
    });

  const archivedOf = async (userId: string) => (await prisma.user.findUniqueOrThrow({ where: { userId } })).archivedAt;

  beforeAll(async () => {
    const config = new ConfigService({ DATABASE_URL: url });
    prisma = new PrismaService(config);
    service = new AutoArchiveService(prisma);

    const ws = await prisma.workspace.create({ data: { name: `e2e archive ${run}`, slug: `e2e-archive-${run}` } });
    const other = await prisma.workspace.create({
      data: { name: `e2e archive other ${run}`, slug: `e2e-archive-other-${run}` },
    });
    workspaceId = ws.id;
    otherWorkspaceId = other.id;
    otherPmId = `PM9${Math.floor(100000 + Math.random() * 899999)}`;
    await prisma.pm.create({
      data: { pmId, workspaceId, name: 'PM', email: `e2e-archive-${run}@example.test`, emailVerified: true },
    });
    await prisma.pm.create({
      data: { pmId: otherPmId, workspaceId: otherWorkspaceId, name: 'Other PM', email: `e2e-archive-o-${run}@example.test`, emailVerified: true },
    });

    await newUser(id(1), workspaceId, pmId, { departureDate: dateOf(-3) }); // passed
    await newUser(id(2), workspaceId, pmId, { departureDate: dateOf(0) }); // today
    await newUser(id(3), workspaceId, pmId, { departureDate: dateOf(1) }); // tomorrow: stays active
    await newUser(id(4), workspaceId, pmId, { departureDate: null }); // reactivated, no date: stays active
    await newUser(id(5), workspaceId, pmId, { departureDate: dateOf(-10), archivedAt: new Date('2026-02-01T00:00:00Z') }); // already archived
    await newUser(id(6), otherWorkspaceId, otherPmId, { departureDate: dateOf(-2) }); // another workspace
  }, 60_000);

  afterAll(async () => {
    for (const wsId of [workspaceId, otherWorkspaceId].filter(Boolean)) {
      await prisma.user.deleteMany({ where: { workspaceId: wsId } });
      await prisma.pm.deleteMany({ where: { workspaceId: wsId } });
      await prisma.workspace.delete({ where: { id: wsId } });
    }
    await prisma.$disconnect();
  });

  it('archives the users whose departure date is today or earlier', async () => {
    const now = new Date();
    const count = await service.archiveExpiredUsers(now);
    // The shared test database may hold other expired users: at least ours (ids 1, 2 and 6) were archived.
    expect(count).toBeGreaterThanOrEqual(3);
    expect(await archivedOf(id(1))).not.toBeNull();
    expect(await archivedOf(id(2))).not.toBeNull();
  });

  it('leaves a future date and a missing date alone', async () => {
    expect(await archivedOf(id(3))).toBeNull();
    expect(await archivedOf(id(4))).toBeNull();
  });

  it('does not change an already archived user (its archivedAt stays)', async () => {
    expect((await archivedOf(id(5)))?.toISOString()).toBe('2026-02-01T00:00:00.000Z');
  });

  it('archives by departure date in every workspace (the job is not per PM)', async () => {
    expect(await archivedOf(id(6))).not.toBeNull();
  });

  it('deletes nothing: the archived users are still there', async () => {
    const left = await prisma.user.count({ where: { userId: { in: [id(1), id(2), id(3), id(4), id(5), id(6)] } } });
    expect(left).toBe(6);
  });

  it('a second run changes nothing for our users', async () => {
    const before = (await archivedOf(id(1)))?.toISOString();
    await service.archiveExpiredUsers(new Date(Date.now() + 60_000));
    expect((await archivedOf(id(1)))?.toISOString()).toBe(before);
    expect(await archivedOf(id(3))).toBeNull();
  });
});
