import { createHash } from 'node:crypto';

import { Injectable } from '@nestjs/common';

/**
 * The lesson content E05 generates from.
 *
 * ## What it is
 *
 * One lesson, with the markdown that was written for it, plus the ids that say **which** lesson
 * it is: the course, the module and the lesson itself.
 *
 * The `contentHash` is the SHA-256 of the markdown. It is what says *which version* of the lesson
 * text the generated content came from. E04 stores lesson markdown in a private Supabase bucket
 * and **overwrites it in place** (`uploadLessonMarkdown` uses `upsert: true`), so there is no
 * lesson revision to point at — the hash is the only honest binding between a piece of generated
 * content and the text it was generated from.
 *
 * ## Why this port exists
 *
 * The lesson markdown lives in E04's private Supabase bucket, behind E04's storage service. E05
 * does not have the bucket name, the credential, or the path convention, and it must not have
 * them.
 *
 * The dependency E05 needs from E04 is a single authorized call:
 *
 * ```ts
 * CourseService.getLessonContent(workspaceId: string, lessonId: string): Promise<LessonContent | null>
 * ```
 *
 * **That method does not exist yet.** `CourseService` on `origin/develop` has `findLesson`, which
 * returns the lesson row (including `filePath`) but not the markdown; the markdown is fetched by
 * `CourseController.getLesson`, which reaches into `SupabaseStorageService` directly. E03's
 * pattern of composing the two calls belongs in E04's service, not in E05's controller.
 *
 * So the port is declared here, with a deterministic in-memory implementation, and the E04 call
 * becomes a one-line adapter once E04 exports the method. **Nothing above this line changes.**
 *
 * ## What it does not do
 *
 * It does not authorize by itself. The workspace check belongs to E04, which owns the courses and
 * the lessons; E05 passes its own `workspaceId` and lets E04 refuse what is not in it. The
 * in-memory implementation below applies the same rule, because a mock that is more permissive
 * than the real thing is worse than no mock at all.
 */
export interface LessonContent {
    /** The workspace the lesson belongs to. */
    workspaceId: string;
    /** The course the lesson belongs to. */
    courseId: string;
    /** The module (topic) the lesson belongs to. */
    moduleId: string;
    /** The lesson itself. */
    lessonId: string;
    /** The title of the lesson. */
    title: string;
    /** The markdown of the lesson. This is what the generation runs on. */
    markdown: string;
    /** The SHA-256 of `markdown`, lowercase hex. */
    contentHash: string;
}

/**
 * The port through which E05 reaches E04's lesson content.
 */
export interface LessonContentPort {
    /**
     * The lesson content of one lesson, or null when there is no such lesson in the workspace.
     *
     * A `null` means "not there": a lesson of another workspace, a lesson that does not exist, or
     * a lesson whose file has not been uploaded yet. It does not throw, because the caller wants
     * to tell "no such lesson" from "the storage is down".
     */
    findLessonContent(workspaceId: string, lessonId: string): Promise<LessonContent | null>;
}

/**
 * The E04 call this port stands for.
 *
 * E04's `CourseService.getLessonContent(workspaceId, lessonId)` does not exist yet. When it does,
 * it will have this shape, and the adapter in `course-lesson-content.adapter.ts` will delegate to
 * it directly.
 */
export type LessonContentSource = LessonContentPort;

/** The token the E04 adapter is bound to. */
export const LESSON_CONTENT_PORT = Symbol('E05_LESSON_CONTENT_PORT');

/**
 * The lesson content that runs until E04 exports `getLessonContent`.
 *
 * ## What it is
 *
 * A deterministic, in-memory implementation of {@link LessonContentPort}. It holds lessons in the
 * memory of the API process and applies the same workspace rule the real adapter will: a lesson
 * of another workspace is not found, not merely refused.
 *
 * ## What it is not
 *
 * It is not a storage for lesson content. E04 owns the lesson content; E05 borrows it. This
 * implementation exists so the generation pipeline can be built, run and tested now, and it goes
 * away when E04's real call is bound to the token.
 */
@Injectable()
export class InMemoryLessonContentPort implements LessonContentPort {
    /**
     * The lessons, by their id.
     *
     * The key is the workspace **and** the lesson id, because two workspaces may hold a lesson
     * with the same id — E04's ids are only unique within a workspace — and one workspace must
     * never see another's lesson.
     */
    private readonly lessons = new Map<string, LessonContent>();

    /** Register a lesson. A test uses it to set up a lesson to generate from. */
    registerLesson(lesson: LessonContent): void {
        this.lessons.set(this.lessonKey(lesson.workspaceId, lesson.lessonId), lesson);
    }

    /** The lessons that are registered. A test uses it to check the setup. */
    registeredLessonIds(): string[] {
        return [...this.lessons.values()].map((lesson) => lesson.lessonId);
    }

    async findLessonContent(
        workspaceId: string,
        lessonId: string,
    ): Promise<LessonContent | null> {
        const lesson = this.lessons.get(this.lessonKey(workspaceId, lessonId));

        // A lesson of another workspace is not found here, not merely refused.
        if (!lesson) {
            return null;
        }

        return lesson;
    }

    /** The key a lesson is stored under. */
    private lessonKey(workspaceId: string, lessonId: string): string {
        return `${workspaceId}::${lessonId}`;
    }
}

/**
 * The SHA-256 of a piece of lesson content, lowercase hex.
 *
 * The same function is used by the assignment generation and by the quiz generation, so the two
 * bind to the same text in the same way. It is the hash of the **markdown**, never of the lesson
 * row: the row changes when the title changes, the text is what the content was made from.
 */
export function hashLessonContent(markdown: string): string {
    return createHash('sha256').update(markdown, 'utf8').digest('hex');
}
