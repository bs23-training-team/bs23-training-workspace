import type { SkillStatus } from '../../generated/prisma/enums.js';
import type { ExpertiseSkillResultsService } from './expertise-skill-results.service.js';

type Skill = Awaited<
  ReturnType<ExpertiseSkillResultsService['read']>
>['skills'][number];
type CatalogCourse = { id: string; title: string; targetSkills: string[] };
const priorityForStatus = {
  NEEDS_REVISION: 'HIGH',
  DEVELOPING: 'MEDIUM',
  STRONG: 'LOW',
  NOT_ASSESSED: 'LOW',
} as const;
const sectionForStatus = {
  NEEDS_REVISION: 'practice',
  DEVELOPING: 'practice',
  STRONG: 'strengths',
  NOT_ASSESSED: 'notAssessed',
} as const;
export const recommendationPriority = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;

function normalized(value: string) {
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function verifiedSection(analysis: unknown, skill: Skill) {
  if (!record(analysis)) return undefined;
  const section = sectionForStatus[skill.status];
  const items = analysis[section];
  if (
    Array.isArray(items) &&
    items.some(
      (item: unknown) =>
        record(item) &&
        item.skillId === skill.skillId &&
        item.status === skill.status,
    )
  )
    return section;
}

export function proposalEvidence(analysis: unknown, skills: Skill[]) {
  const ordered = skills
    .map((skill) => ({
      skill: skill.name,
      status: skill.status,
      percentage: skill.percentage,
      analysisSection: verifiedSection(analysis, skill),
      priority: priorityForStatus[skill.status],
      neutralReason: neutralReason(skill.status, skill.name),
    }))
    .sort(
      (a, b) =>
        recommendationPriority[a.priority] - recommendationPriority[b.priority],
    );

  if (!ordered.length) {
    ordered.push({
      skill: 'Software fundamentals',
      status: 'NOT_ASSESSED',
      percentage: null,
      analysisSection: undefined,
      priority: 'LOW',
      neutralReason: neutralReason('NOT_ASSESSED', 'Software fundamentals'),
    });
  }
  return ordered
    .filter(
      ({ priority }) => ordered[0].priority === 'LOW' || priority !== 'LOW',
    )
    .slice(0, 12)
    .map((entry, index) => ({ ...entry, reference: index + 1 }));
}

function neutralReason(status: SkillStatus, skill: string) {
  if (status === 'NOT_ASSESSED')
    return `Explore ${skill} to establish a baseline for future assessment.`;
  if (status === 'STRONG')
    return `Extend your assessed strength in ${skill} through further practice.`;
}

export function validateCourseProposals(
  raw: unknown,
  evidence: ReturnType<typeof proposalEvidence>,
) {
  if (
    !record(raw) ||
    !Array.isArray(raw.recommendations) ||
    raw.recommendations.length < 1 ||
    raw.recommendations.length > 3
  )
    throw new Error('Invalid set of course proposals.');

  const titles = new Set<string>();
  const choices = raw.recommendations.map((entry: unknown) => {
    if (!record(entry) || Object.keys(entry).length !== 3)
      throw new Error('Invalid course proposal.');
    const { title, skillReference, reason } = entry;
    const skill =
      typeof skillReference === 'number' && Number.isInteger(skillReference)
        ? evidence[skillReference - 1]
        : undefined;
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      title.trim().length > 160 ||
      typeof reason !== 'string' ||
      !reason.trim() ||
      reason.trim().length > 400 ||
      !skill
    )
      throw new Error('Invalid course proposal or unsupported skill evidence.');

    const key = normalized(title);
    if (titles.has(key)) throw new Error('Duplicate course proposal.');
    titles.add(key);
    return {
      proposedTitle: title.trim(),
      proposedSkill: skill.skill,
      reason: skill.neutralReason ?? reason.trim(),
      priority: skill.priority,
    };
  });
  if (!choices.some(({ priority }) => priority === evidence[0].priority)) {
    throw new Error('No proposal addresses the highest-priority evidence.');
  }
  return choices;
}

export function matchCatalogCourse(
  title: string,
  skill: string,
  approved: CatalogCourse[],
) {
  const titleKey = normalized(title);
  const skillKey = normalized(skill);
  const matches = approved.filter(
    (course) =>
      normalized(course.title) === titleKey &&
      course.targetSkills.some((target) => normalized(target) === skillKey),
  );
  const exact = matches.find((course) => course.title === title);
  return exact?.id ?? (matches.length === 1 ? matches[0].id : null);
}
