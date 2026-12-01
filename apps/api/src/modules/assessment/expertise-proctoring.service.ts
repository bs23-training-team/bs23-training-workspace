import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthUserPayload } from '../identity/types.js';
import { ExpertiseSubmissionService } from './expertise-submission.service.js';
import {
  assessmentReviewScope,
  expertiseDeadline,
  ownedAssessment,
} from './expertise-timer.service.js';

const rules = ['AWAY', 'QUESTION_COPY', 'ANSWER_PASTE'] as const;
const maxEventsPerAssessment = 200;

function parseEvent(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new BadRequestException('Provide a proctoring event.');
  const { eventId, rule, questionId } = raw as Record<string, unknown>;
  if (typeof eventId !== 'string' || !/^[\w-]{1,128}$/.test(eventId))
    throw new BadRequestException('Invalid event ID.');
  const accepted = rules.find((value) => value === rule);
  if (!accepted) throw new BadRequestException('Unsupported proctoring rule.');
  if (
    accepted === 'ANSWER_PASTE' &&
    (typeof questionId !== 'string' || !questionId)
  ) {
    throw new BadRequestException('A written question ID is required.');
  }
  return {
    eventId,
    rule: accepted,
    questionId:
      accepted === 'ANSWER_PASTE' && typeof questionId === 'string'
        ? questionId
        : null,
  };
}

@Injectable()
export class ExpertiseProctoringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly submissions: ExpertiseSubmissionService,
  ) {}

  read(actor: AuthUserPayload, id: string) {
    return this.snapshot(this.prisma, assessmentReviewScope(actor, id));
  }

  record(actor: AuthUserPayload, id: string, body: unknown) {
    const scope = ownedAssessment(actor, id);
    const { eventId, rule, questionId } = parseEvent(body);
    return this.prisma.$transaction(async (tx) => {
      const active = await this.submissions.lockActive(tx, scope);
      if (!active) {
        const report = await this.snapshot(tx, scope);
        if (report.status === 'SUBMITTED') return report;
        throw new ConflictException('Assessment is not in progress.');
      }
      const occurredAt = new Date();
      if (
        occurredAt.getTime() >=
        expertiseDeadline(active.startedAt, active.durationMin)
      ) {
        return this.snapshot(tx, scope);
      }
      const eventCount = await tx.proctoringViolation.count({
        where: { expertiseVersionId: id, workspaceId: scope.workspaceId },
      });
      if (eventCount >= maxEventsPerAssessment) return this.snapshot(tx, scope);
      if (questionId) {
        const allocation = await tx.expertiseQuestion.findFirst({
          where: {
            expertiseVersionId: id,
            questionId,
            question: { workspaceId: scope.workspaceId, type: 'SHORT' },
          },
          select: { questionId: true },
        });
        if (!allocation)
          throw new BadRequestException(
            'Provide a written question from this assessment.',
          );
      }
      await tx.proctoringViolation.createMany({
        data: {
          workspaceId: scope.workspaceId,
          expertiseVersionId: id,
          eventId,
          rule,
          questionId,
          occurredAt,
        },
        skipDuplicates: true,
      });
      return this.snapshot(tx, scope);
    });
  }

  private async snapshot(
    db: Pick<PrismaService, 'expertiseVersion'>,
    scope: ReturnType<typeof assessmentReviewScope>,
  ) {
    const assessment = await db.expertiseVersion.findFirst({
      where: scope,
      select: {
        id: true,
        status: true,
        endReason: true,
        proctoringViolations: {
          where: { workspaceId: scope.workspaceId, rule: { in: [...rules] } },
          orderBy: { occurredAt: 'asc' },
          select: {
            rule: true,
            occurredAt: true,
            questionId: true,
            question: { select: { text: true } },
          },
        },
      },
    });
    if (!assessment) throw new NotFoundException('Assessment not found.');
    const { proctoringViolations: events, ...summary } = assessment;
    return {
      ...summary,
      events,
      counts: Object.fromEntries(
        rules.map((rule) => [
          rule,
          events.filter((event) => event.rule === rule).length,
        ]),
      ),
    };
  }
}
