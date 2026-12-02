import { Inject, Injectable } from '@nestjs/common';

import { CourseService } from '../../course/course.service.js';

import {
    hashLessonContent,
    type LessonContent,
    type LessonContentPort,
} from './lesson-content.port.js';

/**
 * The E05 adapter over E04's lesson content.
 *
 * ## What it does
 *
 * It asks E04's `CourseService` for the lesson and its markdown, and turns the answer into the
 * {@link LessonContent} E05 works with: the metadata of the lesson and the SHA-256 of its
 * markdown.
 *
 * ## What it does not do
 *
 * It does not read a lesson itself, and it does not know where the markdown is stored. E04 owns
 * the courses and the lessons, and E04 owns the private bucket the markdown lives in: this
 * adapter is the one authorized call E05 makes, and E04 applies the workspace rule.
 *
 * That rule is **E04's**, not E05's: the workspace E05 passes is the one of the signed-in user,
 * and a lesson of another workspace is simply not found by E04. The adapter does not widen that,
 * and it does not second-guess it.
 *
 * ## The failures are E04's
 *
 * A `null` from E04 means "no such lesson": there is no lesson with that id in that workspace,
 * or the lesson has no content file yet. The adapter passes that `null` on, so the caller can
 * tell "there is nothing there" from "something went wrong".
 *
 * Anything else — a storage service that is not configured, a download that failed — is an error
 * E04 raised, and the adapter lets it **propagate**. Swallowing it and answering `null` would
 * turn a broken storage bucket into a 404 that says "this lesson does not exist", which is a
 * different and much more misleading answer. The error keeps its own status, so the caller
 * reports a 503 for a service that is down and a 404 for a lesson that is not there.
 *
 * ## Why the hash is computed here
 *
 * E04 **overwrites** lesson markdown in place (`uploadLessonMarkdown` uses `upsert: true`), so
 * there is no lesson revision to point at. The hash of the markdown is the only honest binding
 * between a piece of generated content and the text it was generated from: when E04 replaces the
 * markdown, the hash changes, and the generated content is visibly stale.
 *
 * The hash is of the **markdown**, never of the lesson row: the row changes when the title
 * changes, the text is what the content was made from.
 *
 * ## Why the service is injected
 *
 * E04 owns `CourseModule`, and `CourseModule` exports `CourseService`, so the adapter takes it
 * as an ordinary constructor dependency — the same way every other module takes a service from
 * another module. `LearningModule` imports `CourseModule`, and NestJS wires the two together.
 *
 * The method E05 calls — `getLessonContent(workspaceId, lessonId)` — is E04's, and the shape of
 * what it returns is declared **here**, in E05's own file, so that E05 states exactly what it
 * needs and E04 can answer it without E05 reaching into E04's tables or types.
 */
@Injectable()
export class CourseLessonContentAdapter implements LessonContentPort {
    constructor(
        @Inject(CourseService)
        private readonly courseService: E04LessonContentSource,
    ) {}

    async findLessonContent(
        workspaceId: string,
        lessonId: string,
    ): Promise<LessonContent | null> {
        // A storage failure is not caught here: it is E04's error and it keeps its own status.
        const lesson = await this.courseService.getLessonContent(workspaceId, lessonId);

        if (!lesson) {
            return null;
        }

        return {
            workspaceId: lesson.workspaceId,
            courseId: lesson.courseId,
            moduleId: lesson.moduleId,
            lessonId: lesson.lessonId,
            title: lesson.title,
            markdown: lesson.markdown,
            contentHash: hashLessonContent(lesson.markdown),
        };
    }
}

/**
 * The lesson content E04 returns.
 *
 * This is **E05's statement of what it needs from E04**, not E04's type: E04 owns the courses and
 * the lessons, and E05 must not change E04's files. The six fields are the ones the generation
 * flow reads — the ids say which lesson the content is, the markdown is what the questions are
 * written from, and the title is what the prompt names.
 *
 * E04's `getLessonContent` answers with this shape, or with `null` when there is no such lesson
 * in that workspace.
 */
export interface E04LessonContent {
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
    /** The markdown of the lesson. */
    markdown: string;
}

/**
 * The E04 call E05 makes.
 *
 * `null` means "no such lesson in that workspace". A failure of E04's storage is **not** a
 * `null`: it is raised, and the adapter lets it through.
 */
export interface E04LessonContentSource {
    getLessonContent(
        workspaceId: string,
        lessonId: string,
    ): Promise<E04LessonContent | null>;
}
