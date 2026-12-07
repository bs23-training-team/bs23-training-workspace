/**
 * Characterization of the six endpoints of the latency work: the full response body must stay the same
 * while the queries behind it are rewritten. The fixtures in test/fixtures/latency were captured from the
 * code BEFORE the rewrite.
 *
 * NOT RUN BY DEFAULT. Needs the local perf database, seeded by prisma/seed/seed-perf.ts:
 *   PERF_DATABASE_URL=postgresql://<user>:<pass>@localhost:5433/bs23_perf pnpm --filter api test:e2e latency
 * Capture or refresh the fixtures: add UPDATE_LATENCY_FIXTURES=1 (only on code you trust).
 *
 * The services are called directly (the controllers only pass the caller and the query through), and the
 * clock is frozen at the seed's base date, so the answers are the same on every day.
 *
 * Order: every list below is ordered by the service itself (name and id, date, assignment time, score).
 * No fixture is compared as a set; if that changes, say so in the test.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootPerf, perfDatabaseUrl, PERF_PM_ID, PERF_USER_ID } from './support/perf-harness.js';

const url = perfDatabaseUrl();
const suite = url ? describe : describe.skip;
const dir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'latency');
const update = process.env['UPDATE_LATENCY_FIXTURES'] === '1';

const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

function expectFixture(name: string, actual: unknown): void {
  const file = join(dir, `${name}.json`);
  if (update) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, `${JSON.stringify(plain(actual), null, 2)}\n`);
    return;
  }
  expect(plain(actual)).toEqual(JSON.parse(readFileSync(file, 'utf8')));
}

suite('latency endpoints keep their response body', () => {
  let h: Awaited<ReturnType<typeof bootPerf>>;

  beforeAll(async () => {
    h = await bootPerf(url!);
  }, 60_000);

  afterAll(async () => {
    await h?.close();
  });

  const pm = () => ({ pmId: PERF_PM_ID, workspaceId: h.workspaceId });
  const user = () => ({ userId: PERF_USER_ID, workspaceId: h.workspaceId });

  it('GET /dashboard/pm', async () => {
    expectFixture('dashboard-pm', await h.dashboard.pmDashboard(pm()));
  }, 60_000);

  it('GET /dashboard/me', async () => {
    expectFixture('dashboard-me', await h.dashboard.traineeDashboard(user()));
  });

  it('GET /sprint/summary', async () => {
    expectFixture('sprint-summary', await h.sprint.getSummary({ role: 'USER', ...user() }));
  });

  it('GET /sprint/history (first page, then the next page)', async () => {
    const first = await h.sprint.getHistory({ role: 'USER', ...user() }, { limit: 20 });
    expectFixture('sprint-history-page1', first);
    const cursor = first.meta.nextCursor ?? undefined;
    expectFixture('sprint-history-page2', await h.sprint.getHistory({ role: 'USER', ...user() }, { limit: 20, cursor }));
  });

  it('GET /learning/roadmap', async () => {
    expectFixture('learning-roadmap', await h.learning.getRoadmap({ role: 'USER', ...user() }));
  });

  it('GET /directory/users (page 1, a search, a filter)', async () => {
    expectFixture('directory-users-page1', await h.directory.listUsers(pm(), { page: 1, pageSize: 20 }));
    expectFixture('directory-users-search', await h.directory.listUsers(pm(), { q: 'user 01', page: 1, pageSize: 20 }));
    expectFixture(
      'directory-users-filter',
      await h.directory.listUsers(pm(), { position: 'BACKEND', resource: 'TRAINEE', skill: 'React', page: 2, pageSize: 10 }),
    );
  });
});
