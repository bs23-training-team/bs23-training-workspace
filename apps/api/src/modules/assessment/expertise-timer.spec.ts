import { timing } from './expertise-timer.service.js';

it('keeps a four-hour assessment open after three hours', () => {
  const startedAt = new Date(Date.now() - 180 * 60_000);
  const timer = timing({ id: 'test', startedAt, durationMin: 240, status: 'IN_PROGRESS' });
  expect(timer.expiresAt.getTime()).toBe(startedAt.getTime() + 240 * 60_000);
  expect(timer.remainingMs).toBeGreaterThan(0);
});
