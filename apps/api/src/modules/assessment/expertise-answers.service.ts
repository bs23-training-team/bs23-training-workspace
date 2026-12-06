import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QuestionType } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthUserPayload } from '../identity/types.js';
import { ownedAssessment, timing } from './expertise-timer.service.js';

function parseAnswer(raw: unknown, type: QuestionType) {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new BadRequestException('Provide an answer object.');
  }
  const { selectedOptionId, text } = raw as Record<string, unknown>;
  if (type === 'MCQ') {
    if (
      typeof selectedOptionId !== 'string' ||
      !selectedOptionId.trim() ||
      text !== undefined
    ) {
      throw new BadRequestException(
        'Provide selectedOptionId for an MCQ answer.',
      );
    }
    return { selectedOptionId, answerText: null };
  }
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 20_000 ||
    selectedOptionId !== undefined
  ) {
    throw new BadRequestException(
      'Provide non-blank text up to 20000 characters for a written answer.',
    );
  }
  return { selectedOptionId: null, answerText: text };
}

@Injectable()
export class ExpertiseAnswersService {
  constructor(private readonly prisma: PrismaService) {}

  async read(actor: AuthUserPayload, id: string) {
    const record = await this.prisma.expertiseVersion.findFirst({
      where: ownedAssessment(actor, id),
      select: {
        allocatedQuestions: {
          where: { question: { workspaceId: actor.workspaceId } },
          orderBy: { position: 'asc' },
          select: { questionId: true },
        },
        expertiseAnswers: {
          where: { workspaceId: actor.workspaceId, skipped: false },
          select: {
            questionId: true,
            selectedOptionId: true,
            answerText: true,
          },
        },
      },
    });
    if (!record) throw new NotFoundException('Assessment not found.');
    const saved = new Map(
      record.expertiseAnswers.map((answer) => [answer.questionId, answer]),
    );
    return {
      id,
      answers: record.allocatedQuestions.map(({ questionId }) => {
        const answer = saved.get(questionId);
        return {
          questionId,
          answer: answer
            ? {
                selectedOptionId: answer.selectedOptionId,
                text: answer.answerText,
              }
            : null,
        };
      }),
    };
  }

  save(actor: AuthUserPayload, id: string, questionId: string, body: unknown) {
    return this.change(actor, id, questionId, { body });
  }

  clear(actor: AuthUserPayload, id: string, questionId: string) {
    return this.change(actor, id, questionId, null);
  }

  private change(
    actor: AuthUserPayload,
    id: string,
    questionId: string,
    input: { body: unknown } | null,
  ) {
    const scope = ownedAssessment(actor, id);
    const { workspaceId } = actor;
    return this.prisma.$transaction(
      async (tx) => {
        const assessment = await tx.expertiseVersion.findFirst({
          where: scope,
          select: {
            id: true,
            status: true,
            startedAt: true,
            durationMin: true,
          },
        });
        if (!assessment) throw new NotFoundException('Assessment not found.');
        const timer = timing(assessment);
        if (!timer.remainingMs)
          throw new ConflictException('Assessment time has expired.');

        const allocation = await tx.expertiseQuestion.findFirst({
          where: {
            expertiseVersionId: id,
            questionId,
            question: { workspaceId },
          },
          select: { question: { select: { type: true, skillId: true } } },
        });
        if (!allocation)
          throw new NotFoundException(
            'Question is not allocated to this assessment.',
          );

        const answer =
          input && parseAnswer(input.body, allocation.question.type);
        if (answer?.selectedOptionId) {
          const option = await tx.questionOption.findFirst({
            where: { id: answer.selectedOptionId, questionId, workspaceId },
            select: { id: true },
          });
          if (!option)
            throw new BadRequestException(
              'The selected option does not belong to this question.',
            );
        }

        // Serialize edits with assessment status changes and recheck the deadline after waiting.
        const { count } = await tx.expertiseVersion.updateMany({
          where: {
            ...scope,
            status: 'IN_PROGRESS',
            startedAt: timer.startedAt,
            durationMin: assessment.durationMin,
          },
          data: { updatedAt: new Date() },
        });
        if (!count)
          throw new ConflictException('Assessment is no longer in progress.');
        if (Date.now() >= timer.expiresAt.getTime())
          throw new ConflictException('Assessment time has expired.');

        const key = { expertiseVersionId: id, questionId };
        if (answer) {
          const data = { ...answer, correct: null, skipped: false };
          await tx.expertiseAnswer.upsert({
            where: { expertiseVersionId_questionId: key, workspaceId },
            create: {
              ...key,
              ...data,
              workspaceId,
              skillId: allocation.question.skillId,
            },
            update: data,
          });
        } else {
          await tx.expertiseAnswer.deleteMany({
            where: { ...key, workspaceId },
          });
        }
        if (Date.now() >= timer.expiresAt.getTime())
          throw new ConflictException('Assessment time has expired.');
        return {
          questionId,
          answer: answer
            ? {
                selectedOptionId: answer.selectedOptionId,
                text: answer.answerText,
              }
            : null,
        };
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }
}
