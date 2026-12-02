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
  return skills
    .filter((skill) => skill.total > skill.skipped && skill.marksAwarded < skill.marksPossible)
    .map((skill) => ({
      skill: skill.name,
      status: skill.status,
      percentage: skill.percentage,
      analysisSection: verifiedSection(analysis, skill),
      priority: priorityForStatus[skill.status],
    }))
    .sort(
      (a, b) =>
        recommendationPriority[a.priority] - recommendationPriority[b.priority],
    )
    .map((entry, index) => ({ ...entry, reference: index + 1 }));
}

export function validateCourseProposals(
  raw: unknown,
  evidence: ReturnType<typeof proposalEvidence>,
) {
  if (!record(raw) || !Array.isArray(raw.recommendations))
    throw new Error('Invalid set of course proposals.');

  const choices = new Map<number, { title: string; reason: string }>();
  for (const entry of raw.recommendations) {
    if (!record(entry)) continue;
    const { title, skillReference, reason } = entry;
    const skill =
      typeof skillReference === 'number' && Number.isInteger(skillReference)
        ? evidence[skillReference - 1]
        : undefined;
    if (
      typeof title !== 'string' ||
      title.trim().length > 64 ||
      typeof reason !== 'string' ||
      !reason.trim() ||
      reason.trim().length > 400 ||
      !skill ||
      !normalized(title).includes(normalized(skill.skill)) ||
      choices.has(skill.reference)
    ) continue;
    choices.set(skill.reference, { title: title.trim(), reason: reason.trim() });
  }
  return evidence.map(({ reference, skill, priority }) => {
    const choice = choices.get(reference);
    return {
      proposedTitle: choice?.title ?? `${skill} Practice`,
      proposedSkill: skill,
      reason: choice?.reason ?? `Practise ${skill} to improve on the assessed areas where you lost marks.`,
      priority,
    };
  });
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
