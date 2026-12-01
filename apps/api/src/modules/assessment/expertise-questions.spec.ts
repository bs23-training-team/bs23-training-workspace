import { validateExpertiseQuestions } from './expertise-question-output.js';
import { planExpertiseQuestions } from './expertise-question-plan.js';
import { parseIntake } from './intake-input.js';

const intake = parseIntake({
  q1: 'Currently learning',
  q2: ['Web Development'],
  q3: ['Backend'],
  q4: ['SQL'],
  skillAnswers: {
    SQL: {
      q5: 'Understand the basics',
      q6: 'Less than 1 month',
      q7: 'Have studied it but never used it',
    },
  },
  q8: ['No projects yet'],
  q10: { skills: ['SQL'] },
});

describe('planExpertiseQuestions', () => {
  it.each([[1, 1000], [3, 10], [180, 1], [180, 1000]])(
    'fits %i minutes and allocates all %i marks',
    (minutes, marks) => {
      const plan = planExpertiseQuestions(intake, minutes, marks);
      expect(plan.length).toBeGreaterThan(0);
      expect(plan.length).toBeLessThanOrEqual(12);
      expect(plan.reduce((sum, item) => sum + item.marks, 0)).toBe(marks);
      expect(plan.reduce((sum, item) => sum + item.estimatedMinutes, 0)).toBeLessThanOrEqual(minutes);
      expect(plan.every((item) => item.marks > 0)).toBe(true);
    },
  );
});

describe('validateExpertiseQuestions', () => {
  const slot = planExpertiseQuestions(intake, 1, 2)[0];
  const mcq = {
    position: slot.position,
    marks: slot.marks,
    estimatedMinutes: slot.estimatedMinutes,
    type: 'MCQ',
    text: 'Which statement is valid?',
    options: ['A', 'B', 'C', 'D'],
    correctIndex: 0,
  };

  it('accepts a complete MCQ with four distinct options', () => {
    expect(validateExpertiseQuestions({ questions: [mcq] }, [slot])).toHaveLength(1);
  });

  it.each([
    { options: ['A', 'B', 'C'] },
    { options: ['A', 'a', 'C', 'D'] },
    { correctIndex: 4 },
    { marks: 1 },
    { estimatedMinutes: 2 },
  ])('rejects invalid MCQ output %o', (changes) => {
    expect(() => validateExpertiseQuestions({ questions: [{ ...mcq, ...changes }] }, [slot])).toThrow();
  });

  it('rejects a written rubric whose marks do not match the plan', () => {
    const writtenSlot = { ...slot, formats: ['SHORT'] as const };
    const written = {
      position: slot.position, marks: slot.marks, estimatedMinutes: slot.estimatedMinutes,
      type: 'SHORT', text: 'Explain how this works.', rubric: [{ criterion: 'Explains the approach', marks: 1 }],
    };
    expect(() => validateExpertiseQuestions({ questions: [written] }, [writtenSlot])).toThrow(/add up/);
  });
});
