import {
  BadGatewayException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthUserPayload } from '../identity/types.js';
import { validateExpertiseQuestions } from './expertise-question-output.js';
import { planExpertiseQuestions } from './expertise-question-plan.js';
import { parseIntake } from './intake-input.js';
import { openRouterJson } from './openrouter.js';
import { ownedAssessment } from './expertise-timer.service.js';

const publicQuestions = {
  orderBy: { position: 'asc' },
  select: {
    position: true,
    category: true,
    topic: true,
    marks: true,
    estimatedMinutes: true,
    question: {
      select: {
        id: true,
        type: true,
        level: true,
        text: true,
        questionOptions: {
          orderBy: { order: 'asc' },
          select: { id: true, text: true },
        },
      },
    },
  },
} as const satisfies Prisma.ExpertiseVersion$allocatedQuestionsArgs;

@Injectable()
export class ExpertiseQuestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async read(actor: AuthUserPayload, id: string) {
    const assessment = await this.prisma.expertiseVersion.findFirst({
      where: ownedAssessment(actor, id),
      select: {
        id: true,
        status: true,
        startedAt: true,
        durationMin: true,
        totalMarks: true,
        allocatedQuestions: publicQuestions,
      },
    });
    if (!assessment) throw new NotFoundException('Assessment not found.');
    if (!assessment.allocatedQuestions.length)
      throw new ConflictException('Questions have not been generated.');
    const { allocatedQuestions: questions, ...summary } = assessment;
    return { ...summary, questions };
  }

  async generate(actor: AuthUserPayload, id: string) {
    if (actor.role !== 'USER') throw new ForbiddenException();
    const { sub: userId, workspaceId } = actor;
    const scope = {
      id,
      userId,
      workspaceId,
      user: { workspaceId, archivedAt: null },
    };
    const assessment = await this.prisma.expertiseVersion.findFirst({
      where: scope,
      select: {
        status: true,
        intake: true,
        durationMin: true,
        totalMarks: true,
        startedAt: true,
        allocatedQuestions: publicQuestions,
      },
    });
    if (!assessment) throw new NotFoundException('Assessment not found.');
    const { status, startedAt, durationMin, totalMarks } = assessment;
    if (
      status !== 'READY_TO_START' ||
      startedAt !== null ||
      durationMin === null ||
      durationMin < 1 ||
      durationMin > 180 ||
      totalMarks === null ||
      totalMarks < 1 ||
      totalMarks > 1000
    ) {
      throw new ConflictException(
        'Assessment is not ready for question generation.',
      );
    }
    const response = (questions: typeof assessment.allocatedQuestions) => ({
      id,
      durationMin,
      totalMarks,
      startedAt,
      questions,
    });
    if (assessment.allocatedQuestions.length)
      return response(assessment.allocatedQuestions);
    if (assessment.intake === null)
      throw new ConflictException('Assessment intake is missing.');

    const plan = planExpertiseQuestions(
      parseIntake(assessment.intake),
      durationMin,
      totalMarks,
    );
    const apiKey = this.config.get<string>('E03_OPENROUTER_API_KEY')?.trim();
    if (!apiKey)
      throw new ServiceUnavailableException(
        'Question generation is unavailable.',
      );

    const generated = await this.generateQuestions(apiKey, plan);
    return this.prisma.$transaction(
      async (tx) => {
        const ready = {
          ...scope,
          status,
          startedAt: null,
          durationMin,
          totalMarks,
        };
        // A conditional write claims the assessment only while persisting the complete set.
        const { count } = await tx.expertiseVersion.updateMany({
          where: { ...ready, questionsGeneratedAt: null },
          data: { questionsGeneratedAt: new Date() },
        });
        if (count) {
          const skills = await tx.skill.findMany({
            where: {
              workspaceId,
              isActive: true,
              name: { in: plan.map(({ topic }) => topic) },
            },
            select: { id: true, name: true },
          });
          const skillIds = new Map(
            skills.map((skill) => [skill.name, skill.id]),
          );
          for (const question of generated) {
            const skillId = skillIds.get(question.topic);
            await tx.expertiseQuestion.create({
              data: {
                expertiseVersion: { connect: { id } },
                position: question.position,
                category: question.category,
                topic: question.topic,
                marks: question.marks,
                estimatedMinutes: question.estimatedMinutes,
                rubric: question.type === 'SHORT' ? question.rubric : undefined,
                question: {
                  create: {
                    workspaceId,
                    skillId,
                    type: question.type,
                    text: question.text,
                    level: question.level,
                    questionOptions:
                      question.type === 'MCQ'
                        ? {
                            create: question.options.map((text, index) => ({
                              workspaceId,
                              order: index + 1,
                              text,
                              isCorrect: index === question.correctIndex,
                            })),
                          }
                        : undefined,
                  },
                },
              },
            });
          }
        }
        const saved = await tx.expertiseVersion.findFirst({
          where: ready,
          select: { allocatedQuestions: publicQuestions },
        });
        if (!saved?.allocatedQuestions.length) {
          throw new ConflictException(
            'Assessment is no longer ready for question generation.',
          );
        }
        return response(saved.allocatedQuestions);
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }

  private async generateQuestions(
    apiKey: string,
    plan: ReturnType<typeof planExpertiseQuestions>,
  ) {
    try {
      const result = await openRouterJson(
        apiKey,
        [
          {
            role: 'system',
            content: [
              'Write one skill-assessment question per plan item in order. Follow its topic, category, difficulty and allowed formats.',
              'Return JSON {"questions":[...]}. Every item must contain position, marks and estimatedMinutes exactly as planned, plus type and text.',
              'For MCQ provide options (exactly four distinct plausible strings) and correctIndex (one zero-based integer). Only one option may be correct.',
              'For SHORT provide rubric as an array of distinct {"criterion":"observable grading rule","marks":1} items with positive integer marks adding up to the question marks.',
              'Keep solutions, grading criteria and answer hints out of question text and option wording.',
            ].join(' '),
          },
          { role: 'user', content: JSON.stringify({ plan }) },
        ],
        45_000,
      );
      return validateExpertiseQuestions(result, plan);
    } catch {
      throw new BadGatewayException(
        'Could not generate a complete question set. Retry the request.',
      );
    }
  }
}
