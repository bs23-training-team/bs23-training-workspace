import { type CanActivate, type ExecutionContext, type INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { createFakePrisma } from '../sync/fake-prisma.js';
import { ManualAttendanceController } from './manual-attendance.controller.js';
import { ManualAttendanceService } from './manual-attendance.service.js';

const ACTORS: Record<string, { sub: string; workspaceId: string; role: 'PM' | 'USER' }> = {
  PM001: { sub: 'PM001', workspaceId: 'w1', role: 'PM' },
  PM002: { sub: 'PM002', workspaceId: 'w1', role: 'PM' },
  BS1: { sub: 'BS1', workspaceId: 'w1', role: 'USER' },
};
const testGuard: CanActivate = {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const actor = ACTORS[String(req.headers['x-test-user'])];
    if (!actor) throw new UnauthorizedException();
    req.user = actor;
    return true;
  },
};

let app: INestApplication;
let fake: ReturnType<typeof createFakePrisma>;
const post = (who: string | null, body: unknown) => {
  const r = request(app.getHttpServer()).post('/attendance/manual').send(body as object);
  return who ? r.set('x-test-user', who) : r;
};
const ok = { traineeUserId: 'BS1', date: '2026-11-17', entry: '09:30', exit: '17:30' };

beforeAll(async () => {
  fake = createFakePrisma();
  fake.db.users.push({ userId: 'BS1', name: 'One', workspaceId: 'w1', pmId: 'PM001', archivedAt: null });
  fake.db.users.push({ userId: 'BS3', name: 'Three', workspaceId: 'w1', pmId: 'PM002', archivedAt: null });
  const moduleRef = await Test.createTestingModule({
    controllers: [ManualAttendanceController],
    providers: [ManualAttendanceService, { provide: PrismaService, useValue: fake.prisma }],
  })
    .overrideGuard(JwtAuthGuard)
    .useValue(testGuard)
    .compile();
  app = moduleRef.createNestApplication();
  await app.init();
});
afterAll(async () => {
  await app.close();
});

describe('POST /attendance/manual', () => {
  it('401 without login, 403 for a trainee', async () => {
    await post(null, ok).expect(401);
    await post('BS1', ok).expect(403);
  });

  it('a PM saves a PM_ENTERED row with hours and late minutes', async () => {
    const res = await post('PM001', ok).expect(201);
    expect(res.body).toMatchObject({ traineeUserId: 'BS1', date: '2026-11-17', hours: 8, lateMinutes: 30, source: 'PM_ENTERED' });
    expect(fake.db.attendance).toHaveLength(1);
    expect(fake.db.attendance[0]).toMatchObject({ source: 'PM_ENTERED', enteredById: 'PM001', userId: 'BS1' });
  });

  it('409 when the date already has a record', async () => {
    await post('PM001', ok).expect(409);
    expect(fake.db.attendance).toHaveLength(1);
  });

  it('403 for a trainee of another PM', async () => {
    await post('PM001', { ...ok, traineeUserId: 'BS3', date: '2026-11-18' }).expect(403);
  });

  it('an entry without exit stores null hours', async () => {
    const res = await post('PM001', { ...ok, date: '2026-11-18', exit: '' }).expect(201);
    expect(res.body.hours).toBeNull();
    expect(res.body.exit).toBeNull();
  });

  it.each([
    ['missing entry', { ...ok, date: '2026-11-19', entry: '' }],
    ['bad date', { ...ok, date: '2026-13-40' }],
    ['exit before entry', { ...ok, date: '2026-11-19', exit: '09:00' }],
    ['future date', { ...ok, date: '2999-01-01' }],
    ['bad time', { ...ok, date: '2026-11-19', entry: '9am' }],
  ])('400: %s', async (_n, body) => {
    await post('PM001', body).expect(400);
  });
});
