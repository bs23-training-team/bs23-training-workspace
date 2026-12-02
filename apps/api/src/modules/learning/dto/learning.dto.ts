import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';

import {
    LEARNER_SETTABLE_TOPIC_STATES,
    type LearnerSettableTopicState,
} from '@bs23/contracts';

import { trim } from './base.dto.js';

/**
 * Set the state of one topic for the signed-in learner.
 *
 * The learner may set NOT_STARTED, SELF_DONE or SKIPPED. MASTERED is not accepted here: it is set
 * by the PM when an assessment is finalised (FR-ASM-06), so the learner can never set it and can
 * never undo it.
 *
 * `workspaceId`, `userId` and `role` are NOT accepted: the learner is always the signed-in one,
 * and the workspace comes from the session (unknown fields are stripped by the whitelist).
 */
export class SetTopicStateDto {
    /** The state to put the topic in. */
    @Transform(trim)
    @IsString()
    @IsIn(LEARNER_SETTABLE_TOPIC_STATES)
    state: LearnerSettableTopicState;
}

/**
 * Mark one lesson as done.
 *
 * `videoCompletedAt` is optional: a lesson can be finished by reading it, by watching the video,
 * or by both.
 */
export class CompleteLessonDto {
    /** True when the video of the lesson was watched to the end. */
    @IsOptional()
    @IsBoolean()
    videoCompleted?: boolean;
}
