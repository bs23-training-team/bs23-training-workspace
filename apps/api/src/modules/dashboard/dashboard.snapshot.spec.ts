import { sectorAverages } from './dashboard.rules.js';
import { SectorSnapshotService } from './dashboard.snapshot.js';

const user = (userId: string, position: string) => ({ userId, position });
const plain = (userId: string, score: number | null, total: number | null) => ({
  userId,
  score,
  total,
  marksObtained: null,
  totalMarks: null,
});

describe('sectorAverages', () => {
  it('averages the newest submitted score of each user per sector, as a percentage', () => {
    const rows = sectorAverages(
      [user('a', 'BACKEND'), user('b', 'BACKEND'), user('c', 'QA')],
      // Newest version first: the older 10/10 of "a" is ignored.
      [plain('a', 5, 10), plain('a', 10, 10), { ...plain('b', 1, 10), marksObtained: 40, totalMarks: 50 }, plain('c', 2, 3)],
    );

    expect(rows).toEqual([
      { sector: 'BACKEND', avgScore: 65 },
      { sector: 'SQA', avgScore: 66.67 },
    ]);
  });

  it('leaves out users without a score and positions that have no sector', () => {
    const rows = sectorAverages(
      [user('a', 'FRONTEND'), user('b', 'FRONTEND'), user('c', 'OTHER')],
      [plain('a', null, null), plain('c', 9, 10)],
    );

    expect(rows).toEqual([]);
  });
});

describe('SectorSnapshotService.refresh', () => {
  it('upserts one row per sector for the current Dhaka month', async () => {
    const upsert = vi.fn().mockResolvedValue({});
    const prisma = {
      workspace: { findMany: vi.fn().mockResolvedValue([{ id: 'ws1' }]) },
      user: { findMany: vi.fn().mockResolvedValue([user('a', 'FULLSTACK')]) },
      expertiseVersion: { findMany: vi.fn().mockResolvedValue([plain('a', 3, 4)]) },
      sectorSnapshot: { upsert },
    };
    const service = new SectorSnapshotService(prisma as never);
    service.now = () => new Date('2026-11-30T19:00:00Z'); // 1 December in Dhaka

    await expect(service.refresh()).resolves.toBe(1);

    expect(upsert).toHaveBeenCalledWith({
      where: { workspaceId_month_sector: { workspaceId: 'ws1', month: '2026-12', sector: 'FULLSTACK' } },
      create: { workspaceId: 'ws1', month: '2026-12', sector: 'FULLSTACK', avgScore: 75 },
      update: { avgScore: 75 },
    });
    expect(prisma.user.findMany.mock.calls[0]![0].where).toEqual({ workspaceId: 'ws1', archivedAt: null });
  });
});
