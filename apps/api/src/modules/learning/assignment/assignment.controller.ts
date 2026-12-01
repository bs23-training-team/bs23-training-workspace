import {
    Body,
    Controller,
    Get,
    HttpCode,
    Param,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';

import { Roles } from '../../identity/decorators/access.decorators.js';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../identity/guards/roles.guard.js';
import { learningValidation } from '../dto/base.dto.js';

import {
    pmActor,
    traineeActor,
    type AssignmentRequest,
} from './assignment.actor.js';
import {
    AssignmentService,
    type AssignmentPmView,
    type AssignmentTraineeView,
} from './assignment.service.js';
import {
    CreateAssignmentDto,
    GenerateAssignmentDto,
    GradeSubmissionDto,
    RejectAssignmentDto,
    SubmitAssignmentDto,
} from './dto/assignment.dto.js';

/**
 * The HTTP routes of the assignment workflow.
 *
 * ## Two audiences, two sets of routes
 *
 * - `/learning/assignments/**` — the **PM** routes: create, generate, review, approve, reject,
 *   publish, grade.
 * - `/learning/my/assignments/**` — the **trainee** routes: read, hand in, read the status.
 *
 * The split is in the path as well as in the role, so a trainee can never reach a PM route by
 * accident and the two sets cannot drift into each other.
 *
 * Every route is behind E01's `JwtAuthGuard` and `RolesGuard`, and every query is scoped to
 * `req.user.workspaceId`.
 */
@Controller('learning')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AssignmentController {
    constructor(private readonly assignments: AssignmentService) {}

    // ------------------------------------------------------------------
    // PM routes
    // ------------------------------------------------------------------

    /** Every assignment of the workspace. */
    @Get('assignments')
    @Roles('PM')
    listAssignments(
        @Req() req: AssignmentRequest,
        @Query('lessonId') lessonId?: string,
        @Query('status') status?: string,
    ): Promise<AssignmentPmView[]> {
        return this.assignments.listAssignments(
            pmActor(req),
            lessonId || status ? { lessonId, status } : undefined,
        );
    }

    /** One assignment of the workspace, with its rubric. */
    @Get('assignments/:assignmentId')
    @Roles('PM')
    getAssignment(
        @Req() req: AssignmentRequest,
        @Param('assignmentId') assignmentId: string,
    ): Promise<AssignmentPmView> {
        return this.assignments.getAssignment(pmActor(req), assignmentId);
    }

    /** Create a draft assignment for a lesson. */
    @Post('assignments')
    @Roles('PM')
    createAssignment(
        @Req() req: AssignmentRequest,
        @Body(learningValidation(CreateAssignmentDto)) dto: CreateAssignmentDto,
    ): Promise<AssignmentPmView> {
        return this.assignments.createAssignment(pmActor(req), {
            lessonId: dto.lessonId,
            dueDate: dto.dueDate ?? null,
            maxSubmissions: dto.maxSubmissions,
        });
    }

    /** Generate the content of an assignment and send it for review. */
    @Post('assignments/:assignmentId/generate')
    @Roles('PM')
    generateAssignment(
        @Req() req: AssignmentRequest,
        @Param('assignmentId') assignmentId: string,
        @Body(learningValidation(GenerateAssignmentDto)) dto: GenerateAssignmentDto,
    ): Promise<AssignmentPmView> {
        return this.assignments.generateAssignment(pmActor(req), assignmentId, {
            lessonTitle: dto.lessonTitle,
            lessonContent: dto.lessonContent,
            sourceEventId: dto.sourceEventId ?? null,
        });
    }

    /** Approve an assignment that is waiting for a review. */
    @Post('assignments/:assignmentId/approve')
    @Roles('PM')
    @HttpCode(200)
    approveAssignment(
        @Req() req: AssignmentRequest,
        @Param('assignmentId') assignmentId: string,
    ): Promise<AssignmentPmView> {
        return this.assignments.approveAssignment(pmActor(req), assignmentId);
    }

    /** Reject an assignment that is waiting for a review. */
    @Post('assignments/:assignmentId/reject')
    @Roles('PM')
    @HttpCode(200)
    rejectAssignment(
        @Req() req: AssignmentRequest,
        @Param('assignmentId') assignmentId: string,
        @Body(learningValidation(RejectAssignmentDto)) dto: RejectAssignmentDto,
    ): Promise<AssignmentPmView> {
        return this.assignments.rejectAssignment(pmActor(req), assignmentId, dto.reason);
    }

    /** Ask for a new version of an assignment. */
    @Post('assignments/:assignmentId/revision')
    @Roles('PM')
    @HttpCode(200)
    requestRevision(
        @Req() req: AssignmentRequest,
        @Param('assignmentId') assignmentId: string,
    ): Promise<AssignmentPmView> {
        return this.assignments.requestRevision(pmActor(req), assignmentId);
    }

    /** Publish an approved assignment to the trainees. */
    @Post('assignments/:assignmentId/publish')
    @Roles('PM')
    @HttpCode(200)
    publishAssignment(
        @Req() req: AssignmentRequest,
        @Param('assignmentId') assignmentId: string,
    ): Promise<AssignmentPmView> {
        return this.assignments.publishAssignment(pmActor(req), assignmentId);
    }

    /** Mark a submission with the AI's opinion of the grade. */
    @Post('submissions/:submissionId/evaluate')
    @Roles('PM')
    @HttpCode(200)
    evaluateSubmission(
        @Req() req: AssignmentRequest,
        @Param('submissionId') submissionId: string,
    ): Promise<unknown> {
        return this.assignments.evaluateSubmission(pmActor(req), submissionId);
    }

    /** The evaluations of a submission. */
    @Get('submissions/:submissionId/evaluations')
    @Roles('PM')
    listEvaluations(
        @Req() req: AssignmentRequest,
        @Param('submissionId') submissionId: string,
    ): Promise<unknown[]> {
        return this.assignments.listEvaluations(pmActor(req), submissionId);
    }

    /** Set the PM's final mark of a submission. */
    @Post('submissions/:submissionId/grade')
    @Roles('PM')
    @HttpCode(200)
    gradeSubmission(
        @Req() req: AssignmentRequest,
        @Param('submissionId') submissionId: string,
        @Body(learningValidation(GradeSubmissionDto)) dto: GradeSubmissionDto,
    ): Promise<unknown> {
        return this.assignments.gradeSubmission(pmActor(req), submissionId, {
            pmScore: dto.pmScore,
            pmComment: dto.pmComment,
            feedback: dto.feedback,
        });
    }

    // ------------------------------------------------------------------
    // Trainee routes
    // ------------------------------------------------------------------

    /** The assignments the trainee may answer. */
    @Get('my/assignments')
    @Roles('USER')
    listMyAssignments(@Req() req: AssignmentRequest): Promise<AssignmentTraineeView[]> {
        return this.assignments.listTraineeAssignments(traineeActor(req));
    }

    /** One assignment the trainee may answer, with its instructions and deliverables. */
    @Get('my/assignments/:assignmentId')
    @Roles('USER')
    getMyAssignment(
        @Req() req: AssignmentRequest,
        @Param('assignmentId') assignmentId: string,
    ): Promise<AssignmentTraineeView> {
        return this.assignments.getTraineeAssignment(traineeActor(req), assignmentId);
    }

    /** Hand in an answer to an assignment. */
    @Post('my/assignments/:assignmentId/submissions')
    @Roles('USER')
    submitAssignment(
        @Req() req: AssignmentRequest,
        @Param('assignmentId') assignmentId: string,
        @Body(learningValidation(SubmitAssignmentDto)) dto: SubmitAssignmentDto,
    ): Promise<unknown> {
        return this.assignments.submitAssignment(traineeActor(req), assignmentId, {
            body: dto.body,
            attachments: dto.attachments ?? null,
        });
    }

    /** The submissions the trainee made for an assignment, oldest first. */
    @Get('my/assignments/:assignmentId/submissions')
    @Roles('USER')
    listMySubmissions(
        @Req() req: AssignmentRequest,
        @Param('assignmentId') assignmentId: string,
    ): Promise<unknown[]> {
        return this.assignments.listSubmissions(traineeActor(req), assignmentId);
    }
}
