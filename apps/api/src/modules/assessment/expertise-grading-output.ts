import { Prisma } from '../../generated/prisma/client.js';

type Criterion = { criterion: string; marks: number };
type CriterionGrade = { criterionIndex: number; marks: number; reason: string };

export type WrittenAnswer = {
  position: number;
  question: string;
  answer: string;
  rubric: Criterion[];
};

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Expected a grading object.');
  }
  return value as Record<string, unknown>;
}

export function gradingRubric(raw: unknown, maxMarks: number): Criterion[] {
  if (!Array.isArray(raw) || !raw.length)
    throw new Error('Missing written rubric.');
  const rubric = raw.map((item: unknown) => {
    const { criterion, marks } = object(item);
    if (
      typeof criterion !== 'string' ||
      !criterion.trim() ||
      typeof marks !== 'number' ||
      !Number.isInteger(marks) ||
      marks < 1
    )
      throw new Error('Invalid written rubric.');
    return { criterion, marks };
  });
  if (rubric.reduce((sum, item) => sum + item.marks, 0) !== maxMarks) {
    throw new Error('Rubric marks do not match the question.');
  }
  return rubric;
}

export function validateWrittenGrades(raw: unknown, written: WrittenAnswer[]) {
  const { questions } = object(raw);
  if (!Array.isArray(questions) || questions.length !== written.length) {
    throw new Error('Incomplete written question grades.');
  }
  const expected = new Map(
    written.map(({ position, rubric }) => [position, rubric]),
  );
  const results = new Map<
    number,
    { marksAwarded: Prisma.Decimal; criterionGrades: CriterionGrade[] }
  >();
  for (const item of questions) {
    const { position, grades } = object(item);
    const rubric =
      typeof position === 'number' ? expected.get(position) : undefined;
    if (
      typeof position !== 'number' ||
      !rubric ||
      results.has(position) ||
      !Array.isArray(grades) ||
      grades.length !== rubric.length
    )
      throw new Error('Missing, duplicate or unknown written question grade.');

    const seen = new Set<number>();
    const criterionGrades = grades
      .map((entry: unknown) => {
        const { criterionIndex, marks, reason } = object(entry);
        if (
          typeof criterionIndex !== 'number' ||
          !Number.isInteger(criterionIndex) ||
          !rubric[criterionIndex] ||
          seen.has(criterionIndex) ||
          typeof marks !== 'number' ||
          !Number.isFinite(marks) ||
          marks < 0 ||
          marks > rubric[criterionIndex].marks ||
          typeof reason !== 'string' ||
          !reason.trim() ||
          reason.length > 1000
        )
          throw new Error('Invalid written criterion grade.');
        if (new Prisma.Decimal(marks).decimalPlaces() > 2) {
          throw new Error(
            'Written marks must have at most two decimal places.',
          );
        }
        seen.add(criterionIndex);
        return { criterionIndex, marks, reason: reason.trim() };
      })
      .sort((first, second) => first.criterionIndex - second.criterionIndex);
    const marksAwarded = criterionGrades.reduce(
      (sum, grade) => sum.plus(grade.marks),
      new Prisma.Decimal(0),
    );
    results.set(position, { marksAwarded, criterionGrades });
  }
  return results;
}
