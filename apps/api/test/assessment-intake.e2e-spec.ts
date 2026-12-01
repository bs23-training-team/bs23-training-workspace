import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { vi } from 'vitest';
import type { UserResource } from '../src/generated/prisma/enums.js';
import { AssessmentModule } from '../src/modules/assessment/assessment.module.js';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const url = process.env.TEST_DATABASE_URL;
if (url && (!/test/i.test(new URL(url).pathname) || process.env.E2E_CONFIRM_TEST_DB !== 'yes')) {
  throw new Error('Assessment e2e requires a throwaway test database and E2E_CONFIRM_TEST_DB=yes.');
}

const form = {
  q1: 'Currently learning',
  q2: ['Web Development'],
  q3: ['Backend'],
  q4: ['SQL'],
  skillAnswers: {
    SQL: {
      q5: 'Understand the basics',
      q6: 'Less than 1 month',
      q7: 'Have studied it but never used it',
    },
  },
  q8: ['No projects yet'],
  q10: { skills: ['SQL'] },
};
const configuration = { durationMin: 15, totalMarks: 20 };

describe.skipIf(!url)('assessment intake HTTP routes against PostgreSQL', () => {
  const run = randomUUID();
  const pmId = `PM-${run}`;
  const otherPmId = `PM-OTHER-${run}`;
  const userId = `BS-${run}`;
  const archivedUserId = `BS-ARCHIVED-${run}`;
  let workspaceId: string | undefined;
  let prisma: PrismaService;
  let app: INestApplication;
  let pm: string;
  let otherPm: string;
  let trainee: string;
  let archived: string;

  beforeAll(async () => {
    const secret = randomBytes(48).toString('hex');
    const config = new ConfigService({
      DATABASE_URL: url,
      JWT_ACCESS_SECRET: secret,
      JWT_REFRESH_SECRET: randomBytes(48).toString('hex'),
      WEB_APP_URL: 'http://localhost:3000',
      MAIL_PROVIDER: 'console',
    });
    prisma = new PrismaService(config);
    const workspace = await prisma.workspace.create({
      data: { name: 'Assessment e2e', slug: run },
    });
    workspaceId = workspace.id;
    await prisma.pm.createMany({
      data: [pmId, otherPmId].map((id) => ({
        pmId: id, workspaceId: workspace.id, name: id, email: `${id}@example.test`,
      })),
    });
    await prisma.user.createMany({
      data: [userId, archivedUserId].map((id) => ({
        userId: id, workspaceId: workspace.id, pmId, name: id,
        email: `${id}@example.test`, resource: 'TRAINEE', position: 'BACKEND',
        attendanceMode: 'ONLINE', onboardDate: new Date('2026-01-01'),
        mustChangePassword: false, archivedAt: id === archivedUserId ? new Date() : null,
      })),
    });
    const jwt = new JwtService();
    const token = async (owner: { userId: string } | { pmId: string }) => {
      const session = await prisma.session.create({
        data: {
          ...owner, workspaceId: workspace.id, tokenHash: randomUUID(), device: 'Assessment e2e',
          expiresAt: new Date(Date.now() + 600_000),
        },
      });
      return jwt.sign({ sub: 'userId' in owner ? owner.userId : owner.pmId, sid: session.id }, { secret });
    };
    [pm, otherPm, trainee, archived] = await Promise.all([
      token({ pmId }), token({ pmId: otherPmId }), token({ userId }), token({ userId: archivedUserId }),
    ]);
    const module = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ ignoreEnvFile: true, isGlobal: true }), PrismaModule, AssessmentModule],
    }).overrideProvider(ConfigService).useValue(config)
      .overrideProvider(PrismaService).useValue(prisma).compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
  }, 30_000);

  afterAll(async () => {
    try {
      if (workspaceId) {
        await prisma.session.deleteMany({ where: { workspaceId } });
        await prisma.notification.deleteMany({ where: { workspaceId } });
        await prisma.expertiseVersion.deleteMany({ where: { workspaceId } });
        await prisma.user.deleteMany({ where: { workspaceId } });
        await prisma.pm.deleteMany({ where: { workspaceId } });
        await prisma.workspace.delete({ where: { id: workspaceId } });
      }
    } finally {
      await app?.close();
      await prisma?.$disconnect();
    }
  });

  const call = (method: 'get' | 'post' | 'patch', path: string, token: string) =>
    request(app.getHttpServer())[method](`/assessment${path}`).set('Authorization', `Bearer ${token}`);

  it('returns an empty 200 before the trainee submits an intake', async () => {
    const response = await call('get', '/current', trainee).expect(200);
    expect(response.text).toBe('');
  });

  it('rejects the wrong role on every intake route', async () => {
    await call('get', '/notifications', trainee).expect(403);
    await call('get', '/intakes/missing', trainee).expect(403);
    await call('patch', '/intakes/missing/configuration', trainee).send(configuration).expect(403);
    await call('get', '/current', pm).expect(403);
    await call('get', '/intake/form', pm).expect(403);
    await call('post', '/intake/questions', pm).send({}).expect(403);
    await call('post', '/intake', pm).send(form).expect(403);
  });

  it('reuses the initial intake for identical JSON and notifies the PM only once', async () => {
    const first = await call('post', '/intake', trainee).send(form).expect(200);
    const repeated = await call('post', '/intake', trainee).send(form).expect(200);
    expect(first.body).toMatchObject({ version: 1, status: 'PENDING_CONFIGURATION' });
    expect(repeated.body).toEqual(first.body);
    await call('post', '/intake', trainee).send({ ...form, q3: ['Frontend'] }).expect(409);
    const inbox = await call('get', '/notifications', pm).expect(200);
    expect(inbox.body).toEqual([expect.objectContaining({
      title: 'About you submitted', link: `/pm/assessment/intakes/${first.body.id}`,
    })]);
  });

  it('allows only the assigned PM to configure a saved intake once', async () => {
    const intake = await call('post', '/intake', trainee).send(form).expect(200);
    const path = `/intakes/${intake.body.id}`;
    await call('get', path, otherPm).expect(404);
    await call('patch', `${path}/configuration`, otherPm).send(configuration).expect(404);
    const read = await call('get', path, pm).expect(200);
    expect(read.body.intake).toMatchObject(form);
    const configured = await call('patch', `${path}/configuration`, pm).send(configuration).expect(200);
    expect(configured.body).toMatchObject({ ...configuration, status: 'READY_TO_START' });
    await call('patch', `${path}/configuration`, pm).send(configuration).expect(409);
  });

  it('rejects an archived trainee before intake submission', async () => {
    await call('post', '/intake', archived).send(form).expect(401);
  });

  it('returns 403 when the resource is outside the assessment allowlist', async () => {
    // Every current PostgreSQL enum value is allowed. Simulate an expanded
    // enum at the eligibility lookup while retaining real session validation.
    const user = await prisma.user.findUniqueOrThrow({ where: { userId } });
    const lookup = vi.spyOn(prisma.user, 'findFirst').mockResolvedValueOnce({
      ...user, resource: 'FUTURE_RESOURCE' as UserResource,
    });
    try {
      await call('get', '/current', trainee).expect(403);
    } finally {
      lookup.mockRestore();
    }
  });

  it('refuses to configure a version with no intake JSON', async () => {
    const legacy = await prisma.expertiseVersion.create({
      data: {
        workspaceId: workspaceId!, userId, version: 2, joiningRole: 'Backend',
        experience: '', confidence: '', improvements: [], goals: '',
        status: 'PENDING_CONFIGURATION',
      },
    });
    await call('patch', `/intakes/${legacy.id}/configuration`, pm).send(configuration).expect(404);
  });

  it('limits repeated question generation by the authenticated trainee', async () => {
    for (let index = 0; index < 5; index++) {
      await call('post', '/intake/questions', trainee).send(form).expect(200);
    }
    await call('post', '/intake/questions', trainee).send(form).expect(429);
  });
});
