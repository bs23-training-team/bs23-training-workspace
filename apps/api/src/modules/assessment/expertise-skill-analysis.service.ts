import {
  BadGatewayException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '../../generated/prisma/client.js';
import type { SkillStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthUserPayload } from '../identity/types.js';
import { AssessmentAiRequests } from './assessment-ai-requests.js';
import {
  ExpertiseSkillResultsService,
  skillResultScope,
} from './expertise-skill-results.service.js';
import { isIntakeSkillLabel, parseIntakeContext } from './intake-input.js';
import { assessmentOpenRouterKey } from './assessment-openrouter-config.js';
import { openRouterJson } from './openrouter.js';

const comments = {
  maintain: 'Maintain this strength with regular practice.',
  apply: 'Build on this strength by applying it in a small project.',
  review: 'Review the fundamentals and work through a guided example.',
  practice: 'Practise a focused exercise and check your reasoning afterward.',
  sample: 'Try an assessment question to establish a baseline.',
  gather: 'Collect assessment evidence before judging this skill.',
};

type Comment = keyof typeof comments;
const allowed: Record<SkillStatus, readonly Comment[]> = {
  STRONG: ['maintain', 'apply'],
  DEVELOPING: ['review', 'practice'],
  NEEDS_REVISION: ['review', 'practice'],
  NOT_ASSESSED: ['sample', 'gather'],
};

type SkillResult = Awaited<
  ReturnType<ExpertiseSkillResultsService['read']>
>['skills'][number];
type ReportItem = SkillResult & { comment: string };

function skillChoices(skills: SkillResult[]) {
  return skills.map(({ name, status, percentage }, index) => {
    const reference = index + 1;
    return {
      reference,
      label: isIntakeSkillLabel(name) ? name : undefined,
      status,
      percentage,
      allowedComments: allowed[status].map((code) => ({
        id: `skill-${reference}-${status}-${code}`,
        text: comments[code],
      })),
    };
  });
}

function selections(raw: unknown, skills: ReturnType<typeof skillChoices>) {
  if (
    typeof raw !== 'object' ||
    raw === null ||
    Object.keys(raw).length !== 1 ||
    !('observations' in raw) ||
    !Array.isArray(raw.observations) ||
    raw.observations.length !== skills.length
  )
    throw new Error('Missing skill observations.');

  const chosen = new Map<number, string>();
  for (const entry of raw.observations as unknown[]) {
    if (
      typeof entry !== 'object' ||
      entry === null ||
      Object.keys(entry).length !== 2 ||
      !('reference' in entry) ||
      !('commentId' in entry)
    )
      throw new Error('Invalid skill observation.');
    const { reference, commentId } = entry;
    if (
      typeof reference !== 'number' ||
      !Number.isInteger(reference) ||
      reference < 1 ||
      !skills[reference - 1] ||
      chosen.has(reference)
    )
      throw new Error('Unknown or repeated skill reference.');
    const option = skills[reference - 1].allowedComments.find(
      ({ id }) => id === commentId,
    );
    if (!option)
      throw new Error('Comment does not match the saved skill status.');
    chosen.set(reference, option.text);
  }
  return chosen;
}

@Injectable()
export class ExpertiseSkillAnalysisService {
  private readonly logger = new Logger(ExpertiseSkillAnalysisService.name);
  private readonly requests = new AssessmentAiRequests<Awaited<ReturnType<ExpertiseSkillAnalysisService['generateOnce']>>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly skillResults: ExpertiseSkillResultsService,
  ) {}

  async read(actor: AuthUserPayload, id: string) {
    const record = await this.find(actor, id);
    if (record.analysis === null || record.analysedAt === null) {
      throw new ConflictException('Skill analysis is not ready.');
    }
    return { id, analysedAt: record.analysedAt, analysis: record.analysis };
  }

  generate(actor: AuthUserPayload, id: string) {
    return this.requests.run(actor, id, () => this.generateOnce(actor, id));
  }

  private async generateOnce(actor: AuthUserPayload, id: string) {
    const record = await this.find(actor, id);
    if (record.analysis !== null && record.analysedAt !== null) {
      return { id, analysedAt: record.analysedAt, analysis: record.analysis };
    }
    const { marksObtained, totalMarks, skills } = await this.skillResults.read(
      actor,
      id,
    );
    let context;
    try {
      const { q1, q2, q3, selectedSkills } = parseIntakeContext(record.intake);
      context = {
        experience: q1,
        interests: q2,
        preferredRoles: q3,
        familiarSkills: selectedSkills,
      };
    } catch {
      throw new ConflictException('Saved About you answers are incomplete.');
    }
    const key = assessmentOpenRouterKey(this.config);
    if (!key)
      throw new ServiceUnavailableException('Skill analysis is unavailable.');

    const choices = skillChoices(skills);
    this.requests.checkLimit(actor);
    let chosen;
    let received = false;
    try {
      const raw = await openRouterJson(
        key,
        [
          {
            role: 'system',
            content: [
              'Use the About you selections and verified results to choose one comment per skill.',
              'Return a JSON object with only an observations array. Each observation has exactly two fields: reference and commentId.',
              'For each skill, copy its reference and copy one id verbatim from that same skill’s allowedComments array.',
              'Never reuse an id from a different reference or return the comment text. Include every reference exactly once.',
            ].join(' '),
          },
          {
            role: 'user',
            content: JSON.stringify({
              context,
              marksObtained,
              totalMarks,
              skills: choices,
            }),
          },
        ],
        45_000,
        'skill analysis',
      );
      received = true;
      chosen = selections(raw, choices);
    } catch (error) {
      this.logger.warn(received && error instanceof Error ? error.message : 'OpenRouter did not return readable skill observations.');
      throw new BadGatewayException(
        'Could not validate the skill analysis. Retry the request.',
      );
    }

    const strengths: ReportItem[] = [];
    const practice: ReportItem[] = [];
    const notAssessed: ReportItem[] = [];
    for (const [index, skill] of skills.entries()) {
      const item = { ...skill, comment: chosen.get(index + 1)! };
      if (skill.status === 'STRONG') strengths.push(item);
      else if (skill.status === 'NOT_ASSESSED') notAssessed.push(item);
      else practice.push(item);
    }
    const analysis = {
      marksObtained,
      totalMarks,
      strengths,
      practice,
      notAssessed,
    };
    const analysedAt = new Date();
    const { count } = await this.prisma.expertiseVersion.updateMany({
      where: {
        ...skillResultScope(actor, id),
        status: 'SUBMITTED',
        marksObtained: { not: null },
        analysis: { equals: Prisma.AnyNull },
        analysedAt: null,
      },
      data: { analysis, analysedAt },
    });
    if (count) return { id, analysedAt, analysis };
    return this.read(actor, id);
  }

  private async find(actor: AuthUserPayload, id: string) {
    const record = await this.prisma.expertiseVersion.findFirst({
      where: skillResultScope(actor, id),
      select: {
        status: true,
        marksObtained: true,
        analysis: true,
        analysedAt: true,
        intake: true,
      },
    });
    if (!record) throw new NotFoundException('Assessment not found.');
    if (record.status !== 'SUBMITTED' || record.marksObtained === null) {
      throw new ConflictException('Assessment grading is not complete.');
    }
    return record;
  }
}
