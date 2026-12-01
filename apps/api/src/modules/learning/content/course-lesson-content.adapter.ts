import { Injectable } from '@nestjs/common';

import {
    hashLessonContent,
    type LessonContent,
    type LessonContentSource,
} from './lesson-content.port.js';

/**
 * The E05 adapter over E04's lesson content.
 *
 * ## What it does
 *
 * It takes the raw lesson markdown and turns it into the {@link LessonContent} E05 works with:
 * the metadata of the lesson and the SHA-256 of its markdown.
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
 */
@Injectable()
export class CourseLessonContentAdapter implements LessonContentSource {
    constructor(private readonly source: LessonContentSource) {}

    async findLessonContent(
        workspaceId: string,
        lessonId: string,
    ): Promise<LessonContent | null> {
        const lesson = await this.source.findLessonContent(workspaceId, lessonId);
        if (!lesson) {
            return null;
        }
        return {
            ...lesson,
            contentHash: hashLessonContent(lesson.markdown),
        };
    }
}
