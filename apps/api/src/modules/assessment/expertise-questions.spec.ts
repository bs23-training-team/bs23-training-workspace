import { validateExpertiseQuestions } from './expertise-question-output.js';
import { planExpertiseQuestions, questionRequest } from './expertise-question-plan.js';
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
  it('includes all ten answers and plans custom skills and roles', () => {
    const answers = {
      ...intake,
      q2: ['Other'], q2Other: 'Robotics',
      q3: ['Other'], q3Other: 'ML Engineer',
      q4: ['SQL', 'Other'], q4Other: 'Python, Model Training',
      skillAnswers: {
        ...intake.skillAnswers,
        Other: { ...intake.skillAnswers.SQL, q5: 'Have used it for complex tasks' },
      },
      q8: ['Worked on team projects'],
      q9: 'Trained a classifier\nTensorFlow, Pandas',
      q10: { skills: ['SQL'], details: 'Cross-validation' },
    };
    const request = questionRequest(parseIntake(answers), 30, 30);
    expect(request.intake).toEqual(answers);
    expect(request.plan).toEqual(expect.arrayContaining([
      expect.objectContaining({ topic: 'Python', level: 'ADVANCED' }),
      expect.objectContaining({ topic: 'Model Training', level: 'ADVANCED' }),
      expect.objectContaining({ topic: 'ML Engineer' }),
      expect.objectContaining({ topic: 'SQL', level: 'BEGINNER' }),
    ]));
    expect(request.plan.some(item => item.topic === 'Other')).toBe(false);
  });

  it('uses custom interests when no skill or role is known', () => {
    const answers = parseIntake({
      ...intake, q2: ['Other'], q2Other: 'Robotics', q3: ['Not sure yet'],
      q4: ['I have not learned any of these yet'], skillAnswers: {}, q10: 'Not sure yet',
    });
    expect(planExpertiseQuestions(answers, 1, 1)[0].topic).toBe('Robotics');
  });

  it.each([[60, 10, 10], [60, 15, 15], [60, 50, 20], [180, 1000, 60], [240, 100, 80]])(
    'plans %i minutes and %i marks as %i questions',
    (minutes, marks, count) => {
      expect(planExpertiseQuestions(intake, minutes, marks)).toHaveLength(count);
    },
  );

  it.each([[1, 1000], [3, 10], [180, 1], [180, 1000]])(
    'fits %i minutes and allocates all %i marks',
    (minutes, marks) => {
      const plan = planExpertiseQuestions(intake, minutes, marks);
      expect(plan.length).toBeGreaterThan(0);
      expect(plan.length).toBeLessThanOrEqual(marks);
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
