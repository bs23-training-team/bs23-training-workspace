/**
 * How many SQL statements each of the six endpoints runs per request, on the perf database.
 * Counted in test code only (a Prisma `query` event listener in test/support/perf-harness.ts).
 *
 * NOT RUN BY DEFAULT. Needs the seeded perf database:
 *   PERF_DATABASE_URL=postgresql://<user>:<pass>@localhost:5433/bs23_perf pnpm --filter api test:e2e latency-query
 * Set QUERY_COUNTS_OUT=<file> to write the counts as JSON (used for load-tests/k6/LATENCY.md).
 */
import { writeFileSync } from 'node:fs';
import { bootPerf, perfDatabaseUrl, PERF_PM_ID, PERF_USER_ID } from './support/perf-harness.js';

const url = perfDatabaseUrl();
const suite = url ? describe : describe.skip;

suite('queries per request', () => {
  let h: Awaited<ReturnType<typeof bootPerf>>;

  beforeAll(async () => {
    h = await bootPerf(url!);
  }, 60_000);

  afterAll(async () => {
    await h?.close();
  });

  it('counts the queries of the six endpoints', async () => {
    const pm = { pmId: PERF_PM_ID, workspaceId: h.workspaceId };
    const user = { userId: PERF_USER_ID, workspaceId: h.workspaceId };
    const counts: Record<string, number> = {
      'GET /dashboard/pm': (await h.countQueries(() => h.dashboard.pmDashboard(pm))).queries,
      'GET /dashboard/me': (await h.countQueries(() => h.dashboard.traineeDashboard(user))).queries,
      'GET /sprint/history': (await h.countQueries(() => h.sprint.getHistory({ role: 'USER', ...user }, { limit: 20 }))).queries,
      'GET /sprint/summary': (await h.countQueries(() => h.sprint.getSummary({ role: 'USER', ...user }))).queries,
      'GET /learning/roadmap': (await h.countQueries(() => h.learning.getRoadmap({ role: 'USER', ...user }))).queries,
      'GET /directory/users': (await h.countQueries(() => h.directory.listUsers(pm, { page: 1, pageSize: 20 }))).queries,
    };
    console.log('QUERY COUNTS', JSON.stringify(counts));
    if (process.env['QUERY_COUNTS_OUT']) writeFileSync(process.env['QUERY_COUNTS_OUT'], `${JSON.stringify(counts, null, 2)}\n`);
    for (const count of Object.values(counts)) expect(count).toBeGreaterThan(0);
  }, 60_000); // the baseline PM dashboard runs thousands of queries

  it('runs the same number of queries on the PM dashboard for 10 and for 100 users', async () => {
    const tmpPm = 'PERFTMP';
    const workspaceId = h.workspaceId;
    const cleanup = async () => {
      await h.prisma.courseAssignment.deleteMany({ where: { workspaceId, assignedById: tmpPm } });
      await h.prisma.user.deleteMany({ where: { workspaceId, pmId: tmpPm } });
      await h.prisma.pm.deleteMany({ where: { pmId: tmpPm } });
    };
    const courseIds = (await h.prisma.course.findMany({ where: { workspaceId }, orderBy: { slug: 'asc' }, take: 4, select: { id: true } })).map((c) => c.id);
    const addUsers = async (from: number, to: number) => {
      const numbers = Array.from({ length: to - from }, (_, k) => from + k);
      await h.prisma.user.createMany({
        data: numbers.map((n) => ({
          userId: `PERFTMP${String(n).padStart(4, '0')}`,
          workspaceId,
          email: `perftmp${n}@perf.test`,
          name: `Tmp User ${n}`,
          resource: 'TRAINEE' as const,
          pmId: tmpPm,
          position: 'BACKEND' as const,
          attendanceMode: 'ONLINE' as const,
          onboardDate: new Date('2026-08-01T00:00:00Z'),
        })),
      });
      await h.prisma.courseAssignment.createMany({
        data: numbers.flatMap((n) =>
          courseIds.map((courseId) => ({
            workspaceId,
            courseId,
            userId: `PERFTMP${String(n).padStart(4, '0')}`,
            assignedById: tmpPm,
          })),
        ),
      });
    };

    await cleanup();
    try {
      await h.prisma.pm.create({ data: { pmId: tmpPm, workspaceId, name: 'Tmp PM', email: 'perftmp@perf.test', emailVerified: true } });
      await addUsers(1, 11);
      const small = await h.countQueries(() => h.dashboard.pmDashboard({ pmId: tmpPm, workspaceId }));
      await addUsers(11, 101);
      const large = await h.countQueries(() => h.dashboard.pmDashboard({ pmId: tmpPm, workspaceId }));

      expect(large.result.users.total).toBe(100);
      expect(small.result.users.total).toBe(10);
      console.log('PM DASHBOARD QUERIES', small.queries, '(10 users)', large.queries, '(100 users)');
      expect(large.queries).toBe(small.queries);
      expect(large.queries).toBeLessThan(40);
    } finally {
      await cleanup();
    }
  }, 120_000);
});
