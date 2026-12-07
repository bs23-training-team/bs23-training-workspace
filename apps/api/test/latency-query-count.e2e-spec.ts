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
});
