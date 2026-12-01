import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthUserPayload } from '../identity/types.js';
import { RateLimitStore } from '../identity/rate-limit.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { parseIntake } from './intake-input.js';
import { IntakeQuestionsService } from './intake-questions.service.js';
import { skillResultScope } from './expertise-skill-results.service.js';

const initialVersion = 1;
const intakeConfiguration = {
  id: true,
  status: true,
  durationMin: true,
  totalMarks: true,
  startedAt: true,
} as const;
const allowedResources = new Set([
  'TRAINEE',
  'CENTRAL_RND',
  'INDUSTRIAL_ATTACHMENT',
  'SBU',
]);

@Injectable()
export class AssessmentService {
  private readonly intakeQuestionRequests = new RateLimitStore();

  constructor(
    private readonly prisma: PrismaService,
    private readonly questions: IntakeQuestionsService,
    private readonly notifications: NotificationsService,
  ) {}

  async current(actor: AuthUserPayload) {
    await this.requireEligibleUser(actor);
    const { sub: userId, workspaceId } = actor;
    return this.prisma.expertiseVersion.findFirst({
      where: { userId, workspaceId },
      orderBy: { version: 'desc' },
      select: {
        ...intakeConfiguration,
        version: true,
        intake: true,
        submittedAt: true,
        endReason: true,
        marksObtained: true,
        questionsGeneratedAt: true,
      },
    });
  }

  async readIntake(actor: AuthUserPayload, id: string) {
    const intake = await this.prisma.expertiseVersion.findFirst({
      where: this.pmIntakeScope(actor, id),
      select: {
        ...intakeConfiguration,
        version: true,
        intake: true,
        user: { select: { userId: true, name: true, resource: true } },
      },
    });
    if (!intake) throw new NotFoundException('Assessment intake not found.');
    return intake;
  }

  inbox(actor: AuthUserPayload) {
    if (actor.role !== 'PM') throw new ForbiddenException();
    return this.prisma.notification.findMany({
      where: {
        workspaceId: actor.workspaceId,
        pmId: actor.sub,
        category: 'Assessment',
        link: { startsWith: '/pm/assessment/intakes/' },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        message: true,
        link: true,
        createdAt: true,
      },
      take: 50,
    });
  }

  async configureIntake(actor: AuthUserPayload, id: string, raw: unknown) {
    const scope = this.pmIntakeScope(actor, id);
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      throw new BadRequestException('Provide durationMin and totalMarks.');
    }
    const { durationMin, totalMarks } = raw as Record<string, unknown>;
    if (
      typeof durationMin !== 'number' ||
      !Number.isInteger(durationMin) ||
      durationMin < 1 ||
      durationMin > 180
    ) {
      throw new BadRequestException(
        'durationMin must be an integer from 1 to 180.',
      );
    }
    if (
      typeof totalMarks !== 'number' ||
      !Number.isInteger(totalMarks) ||
      totalMarks < 1 ||
      totalMarks > 1000
    ) {
      throw new BadRequestException(
        'totalMarks must be an integer from 1 to 1000.',
      );
    }

    const [updated] = await this.prisma.expertiseVersion.updateManyAndReturn({
      where: { ...scope, status: 'PENDING_CONFIGURATION', startedAt: null },
      data: { durationMin, totalMarks, status: 'READY_TO_START' },
      select: intakeConfiguration,
    });
    if (updated) return updated;
    const visible = await this.prisma.expertiseVersion.findFirst({
      where: scope,
      select: { id: true },
    });
    if (!visible) throw new NotFoundException('Assessment intake not found.');
    throw new ConflictException('Assessment is not awaiting configuration.');
  }

  private pmIntakeScope(
    actor: AuthUserPayload,
    id: string,
  ): Prisma.ExpertiseVersionWhereInput {
    if (actor.role !== 'PM') throw new ForbiddenException();
    const { sub: pmId, workspaceId } = actor;
    return {
      id,
      workspaceId,
      intake: { not: Prisma.AnyNull },
      user: { workspaceId, pmId },
    };
  }

  async intakeQuestions(actor: AuthUserPayload, body: unknown) {
    await this.requireEligibleUser(actor);
    const key = JSON.stringify([actor.workspaceId, actor.sub]);
    if (!this.intakeQuestionRequests.hit(key, 5, 60_000).allowed) {
      throw new HttpException(
        'Too many intake question requests. Try again in a minute.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return this.questions.generate(body);
  }

  private async requireEligibleUser(
    actor: AuthUserPayload,
    db: Pick<PrismaService, 'user'> = this.prisma,
  ) {
    const { sub: userId, workspaceId } = actor;
    const user = await db.user.findFirst({
      where: { userId, workspaceId, archivedAt: null },
      select: { resource: true, name: true, pmId: true },
    });
    if (
      actor.role !== 'USER' ||
      !user ||
      !allowedResources.has(user.resource)
    ) {
      throw new ForbiddenException(
        'This account cannot access assessment intake.',
      );
    }
    return user;
  }

  async submitIntake(actor: AuthUserPayload, body: unknown) {
    const { sub: userId, workspaceId } = actor;
    return this.prisma.$transaction(
      async (tx) => {
        const user = await this.requireEligibleUser(actor, tx);
        const intake = parseIntake(body);
        // Only the request that inserts the unique initial version creates a notification.
        const { count } = await tx.expertiseVersion.createMany({
          data: {
            userId,
            workspaceId,
            version: initialVersion,
            intake,
            status: 'PENDING_CONFIGURATION',
            startedAt: null,
            joiningRole: intake.q3.join(', '),
            experience: intake.q1,
            confidence:
              intake.q10 === 'Not sure yet'
                ? intake.q10
                : intake.q10.skills.join(', '),
            improvements: [],
            goals: '',
          },
          skipDuplicates: true,
        });
        const record = await tx.expertiseVersion.findFirst({
          where: { userId, workspaceId, version: initialVersion },
          select: {
            id: true,
            version: true,
            status: true,
            startedAt: true,
            intake: true,
          },
        });
        if (!record || !isDeepStrictEqual(record.intake, intake)) {
          throw new ConflictException(
            'An initial assessment already exists for this account.',
          );
        }
        const { id, version, status, startedAt } = record;
        if (count === 1) {
          const pm = await tx.pm.findFirst({
            where: { pmId: user.pmId, workspaceId },
            select: { pmId: true },
          });
          if (!pm) {
            throw new ConflictException(
              'The assigned PM is not in this workspace.',
            );
          }
          await this.notifications.notifyPm(tx, {
            workspaceId,
            pmId: pm.pmId,
            category: 'Assessment',
            title: 'About you submitted',
            message: `${user.name} (${userId}) submitted the About you form.`,
            link: `/pm/assessment/intakes/${encodeURIComponent(id)}`,
          });
        }
        return { id, version, status, startedAt };
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  async latestGradedResult(actor: AuthUserPayload, id: string) {
    const scope = skillResultScope(actor, id);
    const anchor = await this.prisma.expertiseVersion.findFirst({
      where: scope,
      select: { userId: true },
    });
    if (!anchor) throw new NotFoundException('Assessment not found.');
    return this.prisma.expertiseVersion.findFirst({
      where: {
        workspaceId: actor.workspaceId,
        userId: anchor.userId,
        user: scope.user,
        status: 'SUBMITTED',
        marksObtained: { not: null },
      },
      orderBy: { version: 'desc' },
      select: { id: true, version: true },
    });
  }

  retakes(actor: AuthUserPayload) {
    const { workspaceId, sub } = actor;
    return this.prisma.retakeRequest.findMany({
      where: {
        workspaceId,
        user: {
          workspaceId,
          ...(actor.role === 'PM' ? { pmId: sub } : { userId: sub }),
        },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        createdAt: true,
        expertiseVersion: { select: { id: true } },
        user: { select: { name: true } },
      },
      take: 50,
    });
  }

  async requestRetake(actor: AuthUserPayload, id: string) {
    await this.requireEligibleUser(actor);
    const { workspaceId, sub: userId } = actor;
    return this.prisma.$transaction(async (tx) => {
      const previous = await tx.expertiseVersion.findFirst({
        where: { workspaceId, userId },
        orderBy: { version: 'desc' },
      });
      if (!previous || previous.id !== id)
        throw new NotFoundException('Current assessment not found.');
      await tx.expertiseVersion.update({
        where: { id, workspaceId, userId },
        data: { updatedAt: new Date() },
      });
      const newer = await tx.expertiseVersion.findFirst({
        where: { workspaceId, userId, version: { gt: previous.version } },
        select: { id: true },
      });
      if (newer)
        throw new ConflictException('A newer assessment already exists.');
      if (
        previous.status !== 'SUBMITTED' ||
        previous.marksObtained === null ||
        previous.intake === null
      ) {
        throw new ConflictException(
          'Complete grading before requesting a retake.',
        );
      }
      const scope = { workspaceId, userId };
      await tx.retakeRequest.createMany({ data: scope, skipDuplicates: true });
      return tx.retakeRequest.findFirstOrThrow({
        where: { ...scope, status: { in: ['PENDING', 'APPROVED'] } },
        select: { id: true, status: true },
      });
    });
  }

  async decideRetake(actor: AuthUserPayload, id: string, body: unknown) {
    if (actor.role !== 'PM') throw new ForbiddenException();
    const input = body as {
      approve?: unknown;
      durationMin?: unknown;
      totalMarks?: unknown;
    } | null;
    if (typeof input?.approve !== 'boolean')
      throw new BadRequestException('Provide an approve decision.');
    const { approve, durationMin, totalMarks } = input;
    if (
      approve &&
      (typeof durationMin !== 'number' ||
        !Number.isInteger(durationMin) ||
        durationMin < 1 ||
        durationMin > 180 ||
        typeof totalMarks !== 'number' ||
        !Number.isInteger(totalMarks) ||
        totalMarks < 1 ||
        totalMarks > 1000)
    ) {
      throw new BadRequestException(
        'Set minutes from 1 to 180 and total marks from 1 to 1000.',
      );
    }
    const { workspaceId, sub: pmId } = actor;
    return this.prisma.$transaction(async (tx) => {
      const scope = {
        id,
        workspaceId,
        user: { workspaceId, pmId, archivedAt: null },
      };
      const pending = await tx.retakeRequest.findFirst({
        where: { ...scope, status: 'PENDING' },
        select: { userId: true },
      });
      const previous =
        pending &&
        (await tx.expertiseVersion.findFirst({
          where: { workspaceId, userId: pending.userId },
          orderBy: { version: 'desc' },
        }));
      if (previous) {
        await tx.expertiseVersion.update({
          where: { id: previous.id, workspaceId },
          data: { updatedAt: new Date() },
        });
      }
      const [request] = await tx.retakeRequest.updateManyAndReturn({
        where: { ...scope, status: 'PENDING' },
        data: {
          status: approve ? 'USED' : 'REJECTED',
          decidedById: pmId,
          decidedAt: new Date(),
          minutes: approve ? Number(durationMin) : null,
          totalMarks: approve ? Number(totalMarks) : null,
        },
        select: { id: true, userId: true, status: true },
      });
      if (!request) {
        const saved = await tx.retakeRequest.findFirst({
          where: scope,
          select: {
            id: true,
            status: true,
            expertiseVersion: { select: { id: true } },
          },
        });
        if (!saved) throw new NotFoundException('Retake request not found.');
        return saved;
      }
      if (!approve)
        return { id, status: request.status, expertiseVersion: null };
      if (
        !previous ||
        previous.status !== 'SUBMITTED' ||
        previous.marksObtained === null ||
        previous.intake === null
      ) {
        throw new ConflictException('Previous assessment must be graded.');
      }
      const expertiseVersion = await tx.expertiseVersion.create({
        data: {
          workspaceId,
          userId: request.userId,
          version: previous.version + 1,
          retakeRequestId: id,
          status: 'READY_TO_START',
          startedAt: null,
          durationMin: Number(durationMin),
          totalMarks: Number(totalMarks),
          intake: previous.intake,
          joiningRole: previous.joiningRole,
          experience: previous.experience,
          confidence: previous.confidence,
          improvements: previous.improvements,
          goals: previous.goals,
        },
        select: { id: true },
      });
      return { id, status: request.status, expertiseVersion };
    });
  }

  async readSubmittedAnswers(actor: AuthUserPayload, id: string) {
    const scope = skillResultScope(actor, id);
    const assessment = await this.prisma.expertiseVersion.findFirst({
      where: scope,
      select: {
        status: true,
        allocatedQuestions: {
          orderBy: { position: 'asc' },
          select: {
            questionId: true,
            position: true,
            marks: true,
            question: {
              select: {
                text: true,
                questionOptions: { select: { id: true, text: true } },
              },
            },
          },
        },
        expertiseAnswers: {
          where: { workspaceId: scope.workspaceId },
          select: {
            questionId: true,
            selectedOptionId: true,
            answerText: true,
            skipped: true,
            marksAwarded: true,
          },
        },
      },
    });
    if (!assessment) throw new NotFoundException('Assessment not found.');
    if (assessment.status !== 'SUBMITTED')
      throw new ConflictException('Assessment is not submitted.');

    const answers = new Map(assessment.expertiseAnswers.map((answer) => [answer.questionId, answer]));
    return {
      questions: assessment.allocatedQuestions.map(({ question, questionId, position, marks }) => {
        const answer = answers.get(questionId);
        return {
          questionId,
          position,
          marks,
          question: question.text,
          submittedAnswer: answer?.answerText ??
            question.questionOptions.find((option) => option.id === answer?.selectedOptionId)?.text ?? null,
          skipped: !answer || answer.skipped,
          marksAwarded: answer?.marksAwarded?.toNumber() ?? null,
        };
      }),
    };
  }
}
