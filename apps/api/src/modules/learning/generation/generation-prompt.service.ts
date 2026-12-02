import { Injectable } from '@nestjs/common';

import type { LessonGenerationKind } from '@bs23/contracts';

import type { GenerationPromptMessage } from './generation-provider.port.js';

/**
 * One version of a prompt.
 *
 * A prompt version is **immutable**. Changing what the AI is asked for means adding a version,
 * never editing one: the version is recorded on the generation job
 * (`LessonGenerationRecordDto.promptVersion`), so a job can always be traced back to the exact
 * wording that produced it.
 */
export interface GenerationPromptTemplate {
    /** The version tag recorded on the job, e.g. 'assignment.v1'. */
    version: string;
    /** The kind of content this template produces. */
    kind: LessonGenerationKind;
    /** The system message: the role, the task and the output format. */
    system: string;
    /** The user message: the lesson the work is set from. */
    user: (input: { lessonTitle: string; lessonContent: string }) => string;
}

/**
 * The version of the prompt the engine uses when nothing else is asked for.
 *
 * This is the version recorded on every job unless a caller asks for another one explicitly.
 */
export const DEFAULT_ASSIGNMENT_PROMPT_VERSION = 'assignment.v1';

/**
 * The version of the job shape. It changes when the *job* changes — what is asked of the
 * provider — and not when only the wording of the prompt changes.
 */
export const GENERATION_JOB_VERSION = 'assignment-job.v1';

/**
 * Builds the prompt for a generation, from a set of immutable versioned templates.
 *
 * ## Why prompt construction is separate from orchestration
 *
 * The prompt is a versioned artefact with a history of its own. Mixing it into the orchestration
 * would make the recorded `promptVersion` a claim about code rather than a fact about the prompt
 * that was sent, and it would make it impossible to test the prompt without running a generation.
 *
 * ## Why the output format is stated in the prompt
 *
 * The prompt tells the model exactly which fields to return, and the validator enforces the same
 * shape afterwards. The two must agree: a prompt that asks for a field the validator rejects
 * wastes an attempt, and a validator that accepts a field the prompt never asks for accepts
 * output nobody can account for.
 */
@Injectable()
export class GenerationPromptService {
    /** Every known template, by version. */
    private readonly templates = new Map<string, GenerationPromptTemplate>();

    constructor() {
        this.register({
            version: DEFAULT_ASSIGNMENT_PROMPT_VERSION,
            kind: 'ASSIGNMENT',
            system: [
                'You write practical assignments for a technical training course.',
                '',
                'Return one JSON object and nothing else. It must have exactly these fields:',
                '',
                'instructions: a string. What the trainee is asked to do.',
                'deliverables: an array of 1 to 5 objects, each with "title" (string) and',
                '  "description" (string). What the trainee is asked to hand in.',
                'outcome: a string. What the assignment is meant to achieve.',
                'rubric: an object with "criteria" (an array of 1 to 10 objects, each with',
                '  "criterion" (string), "description" (string), "marks" (a positive integer) and',
                '  "weight" (a number between 0 and 1)) and "totalMarks" (a positive integer).',
                '',
                'The sum of the criteria\'s "marks" must equal "totalMarks", and the sum of the',
                'criteria\'s "weight" must equal 1.',
                '',
                'The assignment must follow from the lesson it is set from. Do not invent facts',
                'that the lesson does not contain.',
            ].join('\n'),
            user: (input: { lessonTitle: string; lessonContent: string }) =>
                [
                    `Lesson title: ${input.lessonTitle}`,
                    '',
                    'Lesson content:',
                    input.lessonContent,
                ].join('\n'),
        });
    }

    /** Add a template. An existing version is never overwritten: versions are immutable. */
    register(template: GenerationPromptTemplate): void {
        if (this.templates.has(template.version)) {
            throw new Error(`Prompt version ${template.version} is already registered.`);
        }
        this.templates.set(template.version, template);
    }

    /** The versions that exist, in the order they were registered. */
    versions(): string[] {
        return [...this.templates.keys()];
    }

    /** Whether a version exists. */
    has(version: string): boolean {
        return this.templates.has(version);
    }

    /**
     * The template of a version, or the default one when the version is unknown.
     *
     * An unknown version falls back to the default rather than failing: a job recorded with a
     * version this build does not know must still be generatable, and the fallback is recorded
     * in the result so the difference is visible.
     */
    template(version?: string): GenerationPromptTemplate {
        const wanted = version ?? DEFAULT_ASSIGNMENT_PROMPT_VERSION;
        return (
            this.templates.get(wanted) ??
            this.templates.get(DEFAULT_ASSIGNMENT_PROMPT_VERSION) as GenerationPromptTemplate
        );
    }

    /**
     * Build the messages of a generation.
     *
     * The result is ordered system-first, which is what the provider expects.
     */
    build(
        input: { lessonTitle: string; lessonContent: string },
        version?: string,
    ): { messages: GenerationPromptMessage[]; promptVersion: string } {
        const template = this.template(version);
        return {
            messages: [
                { role: 'system', content: template.system },
                { role: 'user', content: template.user(input) },
            ],
            promptVersion: template.version,
        };
    }
}
