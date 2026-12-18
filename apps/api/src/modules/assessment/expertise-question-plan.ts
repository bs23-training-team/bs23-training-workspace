import type {
  ExpertiseQuestionCategory,
  QuestionLevel,
  QuestionType,
} from '../../generated/prisma/enums.js';
import { abilities, parseIntake } from './intake-input.js';

type Topic = { topic: string; level: QuestionLevel };
type Section = {
  category: ExpertiseQuestionCategory;
  estimatedMinutes: number;
  formats: readonly QuestionType[];
};
export type PlannedQuestion = Section &
  Topic & { position: number; marks: number };

const sections: Section[] = [
  { category: 'THEORY', estimatedMinutes: 1, formats: ['MCQ'] },
  { category: 'ANALYSIS', estimatedMinutes: 2, formats: ['MCQ'] },
  {
    category: 'PROBLEM_SOLVING',
    estimatedMinutes: 4,
    formats: ['MCQ', 'SHORT'],
  },
  { category: 'PSEUDOCODE', estimatedMinutes: 5, formats: ['MCQ', 'SHORT'] },
];

const roleTopics: Record<string, string[]> = {
  Frontend: ['Web accessibility', 'Browser events'],
  Backend: ['HTTP APIs', 'Data validation'],
  'Full Stack': ['HTTP APIs', 'Browser events'],
  'Software Engineer': ['Algorithms', 'Debugging'],
  QA: ['Test design', 'Boundary cases'],
  DevOps: ['CI/CD', 'Deployment troubleshooting'],
};

function assessmentTopics(intake: ReturnType<typeof parseIntake>): Topic[] {
  const skills = new Map<string, string>();
  for (const key of intake.q4) {
    if (!intake.skillAnswers[key]) continue;
    const names = key === 'Other' ? (intake.q4Other ?? '').split(/[,;\n]+/) : [key];
    for (const name of names) {
      const topic = name.trim();
      if (topic && (key !== 'Other' || !skills.has(topic))) skills.set(topic, key);
    }
  }
  const lowConfidence = intake.q10 === 'Not sure yet' ? [] : intake.q10.skills;
  const weak: Topic[] = [];
  const familiar: Topic[] = [];
  for (const [topic, key] of skills) {
    const ability = intake.skillAnswers[key].q5;
    if (lowConfidence.includes(key) || ability === abilities[0]) {
      weak.push({ topic, level: 'BEGINNER' });
    } else {
      familiar.push({ topic, level: ability === abilities[3] ? 'ADVANCED' : 'INTERMEDIATE' });
    }
  }
  const adjacent = [
    ...new Set(intake.q3.flatMap((role) =>
      role === 'Other' && intake.q3Other ? [intake.q3Other] : roleTopics[role] ?? [],
    )),
  ].filter((topic) => !skills.has(topic));
  if (!skills.size && !adjacent.length) {
    adjacent.push(...intake.q2.flatMap((interest) =>
      interest === 'Other' ? (intake.q2Other ? [intake.q2Other] : []) : [interest],
    ));
  }
  const topics: Topic[] = [];
  for (
    let index = 0;
    index < Math.max(weak.length, familiar.length, adjacent.length);
    index++
  ) {
    const weakSkill = weak[index];
    const familiarSkill = familiar[index];
    const adjacentTopic = adjacent[index];
    if (weakSkill) topics.push(weakSkill);
    if (familiarSkill) topics.push(familiarSkill);
    if (adjacentTopic) topics.push({ topic: adjacentTopic, level: 'BEGINNER' });
  }
  return topics.length
    ? topics
    : [{ topic: 'Programming fundamentals', level: 'BEGINNER' }];
}

export function questionRequest(intake: ReturnType<typeof parseIntake>, minutes: number, marks: number) {
  return { plan: planExpertiseQuestions(intake, minutes, marks), intake };
}

export function planExpertiseQuestions(
  intake: ReturnType<typeof parseIntake>,
  durationMin: number,
  totalMarks: number,
): PlannedQuestion[] {
  const topics = assessmentTopics(intake);
  const slots: Section[] = [];
  let remainingMinutes = durationMin;
  // Reserve at least one whole mark for each question.
  while (remainingMinutes > 0 && slots.length < totalMarks) {
    for (const section of sections) {
      if (slots.length === totalMarks) break;
      if (section.estimatedMinutes <= remainingMinutes) {
        slots.push(section);
        remainingMinutes -= section.estimatedMinutes;
      }
    }
  }

  const marksPerQuestion = Math.floor(totalMarks / slots.length);
  const remainder = totalMarks % slots.length;
  return slots.map((section, index) => ({
    ...section,
    ...topics[index % topics.length],
    position: index + 1,
    marks: marksPerQuestion + (index < remainder ? 1 : 0),
  }));
}
