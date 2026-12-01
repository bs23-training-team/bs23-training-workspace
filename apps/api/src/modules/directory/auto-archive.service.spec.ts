import { Test } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AUTO_ARCHIVE_INTERVAL_MS, AutoArchiveService } from './auto-archive.service.js';

describe('AutoArchiveService', () => {
  const prisma = { user: { updateMany: vi.fn() } };
  let service: AutoArchiveService;

  beforeEach(async () => {
    prisma.user.updateMany.mockReset().mockResolvedValue({ count: 0 });
    const moduleRef = await Test.createTestingModule({
      providers: [AutoArchiveService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(AutoArchiveService);
  });

  describe('archiveExpiredUsers', () => {
    it('archives active users whose departure date is today or earlier, and returns the count', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 3 });
      const now = new Date('2026-11-20T15:30:00Z');

      await expect(service.archiveExpiredUsers(now)).resolves.toBe(3);

      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { archivedAt: null, departureDate: { not: null, lte: new Date('2026-11-20T00:00:00Z') } },
        data: { archivedAt: now },
      });
    });

    it('only ever touches users that are not archived yet (so a second run changes nothing)', async () => {
      await service.archiveExpiredUsers();
      expect(prisma.user.updateMany.mock.calls[0][0].where.archivedAt).toBeNull();
    });

    it('never touches a user without a departure date (reactivated user)', async () => {
      await service.archiveExpiredUsers();
      expect(prisma.user.updateMany.mock.calls[0][0].where.departureDate.not).toBeNull();
    });

    it('never deletes anything: it only sets archivedAt', async () => {
      await service.archiveExpiredUsers();
      expect(Object.keys(prisma.user.updateMany.mock.calls[0][0].data)).toEqual(['archivedAt']);
    });
  });

  describe('timer', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
      service.onModuleDestroy();
      vi.useRealTimers();
    });

    it('runs once at start and then every hour, and stops on shutdown', async () => {
      service.onApplicationBootstrap();
      await vi.advanceTimersByTimeAsync(0);
      expect(prisma.user.updateMany).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(AUTO_ARCHIVE_INTERVAL_MS);
      expect(prisma.user.updateMany).toHaveBeenCalledTimes(2);

      service.onModuleDestroy();
      await vi.advanceTimersByTimeAsync(AUTO_ARCHIVE_INTERVAL_MS * 3);
      expect(prisma.user.updateMany).toHaveBeenCalledTimes(2);
    });

    it('a database error does not crash the API and does not stop the timer', async () => {
      prisma.user.updateMany.mockRejectedValueOnce(new Error('connection refused: postgres://secret'));
      service.onApplicationBootstrap();
      await vi.advanceTimersByTimeAsync(0); // first run fails quietly
      await vi.advanceTimersByTimeAsync(AUTO_ARCHIVE_INTERVAL_MS); // second run still happens
      expect(prisma.user.updateMany).toHaveBeenCalledTimes(2);
    });
  });
});
