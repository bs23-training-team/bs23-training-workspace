import { describe, expect, it } from 'vitest';
import { summarizeLessonQuizzes, type SubmittedAttemptRow } from './lesson-quiz-summary.js';

const row = (over: Partial<SubmittedAttemptRow>): SubmittedAttemptRow => ({
    lessonId: 'l1',
    lessonTitle: 'Lesson 1',
    courseId: 'c1',
    courseTitle: 'Course 1',
    score: 10,
    totalMarks: 15,
    submittedAt: new Date('2026-12-01T10:00:00Z'),
    ...over,
});

describe('summarizeLessonQuizzes', () => {
    it('answers zeros and a null average when nothing was handed in', () => {
        expect(summarizeLessonQuizzes([])).toEqual({ quizzesTaken: 0, attempts: 0, averageBestPct: null, items: [] });
    });

    it('keeps the best and the latest percentage of one quiz apart', () => {
        const result = summarizeLessonQuizzes([
            row({ score: 12, submittedAt: new Date('2026-12-01T10:00:00Z') }),
            row({ score: 6, submittedAt: new Date('2026-12-02T10:00:00Z') }),
        ]);
        expect(result.items).toHaveLength(1);
        expect(result.items[0]).toMatchObject({ attempts: 2, bestPct: 80, latestPct: 40 });
        expect(result.attempts).toBe(2);
    });

    it('averages the best percentage of each quiz and lists the newest hand-in first', () => {
        const result = summarizeLessonQuizzes([
            row({ lessonId: 'l1', score: 15, submittedAt: new Date('2026-12-01T10:00:00Z') }),
            row({ lessonId: 'l2', lessonTitle: 'Lesson 2', score: 6, submittedAt: new Date('2026-12-03T10:00:00Z') }),
        ]);
        expect(result.quizzesTaken).toBe(2);
        expect(result.averageBestPct).toBe(70);
        expect(result.items.map((i) => i.lessonId)).toEqual(['l2', 'l1']);
    });

    it('gives 0 for a quiz worth no marks instead of dividing by zero', () => {
        expect(summarizeLessonQuizzes([row({ score: 0, totalMarks: 0 })]).items[0]!.bestPct).toBe(0);
    });
});
