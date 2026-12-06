type CatalogCourse = { id: string; title: string; targetSkills: string[] };
function normalized(value: string) {
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function proposalEvidence(
  questions: { questionId: string; topic: string; marks: number }[],
  answers: { questionId: string; marksAwarded: { toNumber(): number } | null }[],
) {
  const awarded = new Map(answers.map(({ questionId, marksAwarded }) =>
    [questionId, Math.round((marksAwarded?.toNumber() ?? 0) * 100)],
  ));
  const topics = new Map<string, { skill: string; earned: number; possible: number }>();
  for (const { topic, questionId, marks } of questions) {
    const key = normalized(topic);
    if (!key) continue;
    const result = topics.get(key) ?? { skill: topic.trim(), earned: 0, possible: 0 };
    result.earned += awarded.get(questionId) ?? 0;
    result.possible += marks;
    topics.set(key, result);
  }
  return [...topics.values()]
    .filter(({ earned, possible }) => possible > 0 && earned < possible * 80)
    .sort((a, b) => a.earned * b.possible - b.earned * a.possible || a.skill.localeCompare(b.skill))
    .map(({ skill, earned, possible }, index) => ({
      skill,
      percentage: earned / possible,
      priority: earned < possible * 60 ? 'HIGH' as const : 'MEDIUM' as const,
      reference: index + 1,
    }));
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
