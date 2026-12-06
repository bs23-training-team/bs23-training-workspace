import { ServiceUnavailableException } from '@nestjs/common';

import { CourseLessonContentAdapter } from './course-lesson-content.adapter.js';
import { hashLessonContent } from './lesson-content.port.js';

/**
 * The adapter over E04's lesson content.
 *
 * ## What these tests are about
 *
 * The adapter is E05's only authorized way of reaching E04's lesson markdown. Three things must
 * hold, and each of them is a rule rather than a detail:
 *
 *  1. **The workspace is E04's.** The adapter passes the workspace it is given and does not widen
 *     it. The rule itself is E04's, and E04 applies it.
 *  2. **A missing lesson stays a `null`.** "There is no such lesson" and "the storage is down"
 *     are different answers, and the caller has to be able to tell them apart.
 *  3. **A storage failure propagates.** It must not be swallowed into a `null`, because that
 *     would report a broken bucket as a lesson that does not exist.
 */
describe('CourseLessonContentAdapter', () => {
    const LESSON = {
        workspaceId: 'ws1',
        courseId: 'course-1',
        moduleId: 'module-1',
        lessonId: 'lesson-1',
        title: 'Async JavaScript',
        markdown: '# Async JavaScript\n\nA promise represents a future value.',
    };

    /** A stub of E04's `getLessonContent`. */
    function sourceReturning(lesson: typeof LESSON | null) {
        return {
            getLessonContent: vi.fn(async () => lesson),
        };
    }

    it('returns the lesson content of a lesson that exists', async () => {
        const source = sourceReturning(LESSON);
        const adapter = new CourseLessonContentAdapter(source);

        const result = await adapter.findLessonContent('ws1', 'lesson-1');

        expect(result).not.toBeNull();
        expect(result?.workspaceId).toBe('ws1');
        expect(result?.courseId).toBe('course-1');
        expect(result?.moduleId).toBe('module-1');
        expect(result?.lessonId).toBe('lesson-1');
        expect(result?.title).toBe('Async JavaScript');
        expect(result?.markdown).toBe(LESSON.markdown);
    });

    it('asks E04 for the lesson with the workspace it was given', async () => {
        const source = sourceReturning(LESSON);
        const adapter = new CourseLessonContentAdapter(source);

        await adapter.findLessonContent('ws1', 'lesson-1');

        expect(source.getLessonContent).toHaveBeenCalledWith('ws1', 'lesson-1');
    });

    it('computes the content hash of the markdown', async () => {
        const adapter = new CourseLessonContentAdapter(sourceReturning(LESSON));

        const result = await adapter.findLessonContent('ws1', 'lesson-1');

        expect(result?.contentHash).toBe(hashLessonContent(LESSON.markdown));
        expect(result?.contentHash).toMatch(/^[0-9a-f]{64}$/);
    });

    it('changes the hash when the markdown changes', async () => {
        const adapter = new CourseLessonContentAdapter(sourceReturning(LESSON));

        const first = await adapter.findLessonContent('ws1', 'lesson-1');

        const changed = new CourseLessonContentAdapter(
            sourceReturning({ ...LESSON, markdown: `${LESSON.markdown}\n\nMore text.` }),
        );
        const second = await changed.findLessonContent('ws1', 'lesson-1');

        expect(second?.contentHash).not.toBe(first?.contentHash);
    });

    it('answers null when there is no such lesson', async () => {
        const adapter = new CourseLessonContentAdapter(sourceReturning(null));

        await expect(adapter.findLessonContent('ws1', 'lesson-1')).resolves.toBeNull();
    });

    it('answers null for a lesson of another workspace, because E04 does not find it', async () => {
        // E04 is the one that applies the workspace rule, so the stub refuses a foreign lesson
        // the way E04 does.
        const source = {
            getLessonContent: vi.fn(async (workspaceId: string, lessonId: string) =>
                workspaceId === 'ws1' && lessonId === 'lesson-1' ? LESSON : null,
            ),
        };
        const adapter = new CourseLessonContentAdapter(source);

        await expect(adapter.findLessonContent('ws2', 'lesson-1')).resolves.toBeNull();
        expect(source.getLessonContent).toHaveBeenCalledWith('ws2', 'lesson-1');
    });

    it('lets a storage failure through instead of turning it into a null', async () => {
        // E04's storage service is not configured: the caller must be told the service is down,
        // not that the lesson does not exist.
        const failure = new ServiceUnavailableException('File storage is not configured.');
        const source = {
            getLessonContent: vi.fn(async () => {
                throw failure;
            }),
        };
        const adapter = new CourseLessonContentAdapter(source);

        await expect(adapter.findLessonContent('ws1', 'lesson-1')).rejects.toThrow(
            'File storage is not configured.',
        );
        await expect(adapter.findLessonContent('ws1', 'lesson-1')).rejects.toBe(failure);
    });

    it('keeps the status of the failure E04 raised', async () => {
        const source = {
            getLessonContent: vi.fn(async () => {
                throw new ServiceUnavailableException('File storage is not configured.');
            }),
        };
        const adapter = new CourseLessonContentAdapter(source);

        const error = await adapter.findLessonContent('ws1', 'lesson-1').catch((e: unknown) => e);

        expect((error as { getStatus?: () => number }).getStatus?.()).toBe(503);
    });
});
