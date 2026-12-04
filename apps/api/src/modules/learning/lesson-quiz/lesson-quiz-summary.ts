import type { LessonQuizSummary, LessonQuizSummaryItem } from '@bs23/contracts';

/** One handed-in attempt with the lesson and course it belongs to. */
export interface SubmittedAttemptRow {
    lessonId: string;
    lessonTitle: string;
    courseId: string;
    courseTitle: string;
    score: number;
    totalMarks: number;
    submittedAt: Date;
}

const pct = (score: number, total: number) => (total > 0 ? Math.round((score / total) * 100) : 0);

/** Groups handed-in attempts into one row per lesson quiz, newest hand-in first. */
export function summarizeLessonQuizzes(rows: SubmittedAttemptRow[]): LessonQuizSummary {
    const byLesson = new Map<string, SubmittedAttemptRow[]>();
    for (const row of rows) byLesson.set(row.lessonId, [...(byLesson.get(row.lessonId) ?? []), row]);

    const items: LessonQuizSummaryItem[] = [...byLesson.values()].map((attempts) => {
        const newest = attempts.reduce((a, b) => (b.submittedAt > a.submittedAt ? b : a));
        return {
            courseId: newest.courseId,
            courseTitle: newest.courseTitle,
            lessonId: newest.lessonId,
            lessonTitle: newest.lessonTitle,
            attempts: attempts.length,
            bestPct: Math.max(...attempts.map((a) => pct(a.score, a.totalMarks))),
            latestPct: pct(newest.score, newest.totalMarks),
            lastSubmittedAt: newest.submittedAt.toISOString(),
        };
    });
    items.sort((a, b) => b.lastSubmittedAt.localeCompare(a.lastSubmittedAt));

    return {
        quizzesTaken: items.length,
        attempts: rows.length,
        averageBestPct: items.length ? Math.round(items.reduce((sum, i) => sum + i.bestPct, 0) / items.length) : null,
        items,
    };
}
