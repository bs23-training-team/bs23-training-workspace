import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../../prisma/prisma.service.js';

/**
 * The user E05 needs to see to decide who may grade a submission.
 *
 * ## What it is
 *
 * One trainee, with the id of the PM who **manages** them. Nothing else: E05 never needs a
 * user's name, their email or their position, and it does not read them.
 *
 * ## Why this port exists
 *
 * The `User` table is owned by identity and directory (E01, E02). E05 reads it for exactly one
 * question: *may this PM act on this trainee's submission?* — and the answer is the `pmId`
 * column, which says which PM manages the user.
 *
 * Reading it through a port, rather than injecting `PrismaService` into the assignment service,
 * keeps two things true:
 *
 * - the assignment service stays testable without a database, like the rest of E05's workflow;
 * - the one place that knows the `User` table's shape is one file, so a change to the column
 *   lands in one place.
 *
 * It follows the same pattern as the lesson-content port next door (`content/lesson-content.port.ts`):
 * a token, a port, and an implementation that reads the real table.
 */

/**
 * The port through which E05 reaches the `User` table.
 */
export interface UserDirectoryPort {
    /**
     * The trainee, with the PM who manages them, or null when there is no such trainee.
     *
     * A `null` means "not there": a user of another workspace, or a user that does not exist.
     * It does not throw, because the caller wants to tell "no such trainee" from "the database
     * is down".
     */
    findManagingPm(workspaceId: string, userId: string): Promise<ManagingPm | null>;
}

/** The trainee, and the PM who manages them. */
export interface ManagingPm {
    /** The trainee's own id. */
    userId: string;
    /** The id of the PM who manages this trainee. */
    pmId: string;
}

/** A trainee as the in-memory directory holds them. */
export interface RegisteredUser extends ManagingPm {
    /** The workspace the trainee belongs to. */
    workspaceId: string;
}

/** The token the user directory is bound to. */
export const USER_DIRECTORY_PORT = Symbol('E05_USER_DIRECTORY_PORT');

/**
 * The user directory that reads the real `User` table.
 *
 * It reads only two columns: `userId` and `pmId`. The lookup is scoped to the workspace, so a
 * user of another workspace is not found — the same rule the directory module applies, and the
 * same rule the in-memory lesson content applies.
 */
@Injectable()
export class PrismaUserDirectory implements UserDirectoryPort {
    constructor(private readonly prisma: PrismaService) {}

    async findManagingPm(workspaceId: string, userId: string): Promise<ManagingPm | null> {
        const user = await this.prisma.user.findFirst({
            where: { userId, workspaceId },
            select: { userId: true, pmId: true },
        });

        if (!user) {
            return null;
        }

        return { userId: user.userId, pmId: user.pmId };
    }
}

/**
 * The user directory that runs in a test, with no database.
 *
 * It holds the trainees a test sets up and answers the same way the Prisma-backed one does: a
 * trainee of another workspace is not found, and a trainee with no managing PM is not found too.
 */
@Injectable()
export class InMemoryUserDirectory implements UserDirectoryPort {
    private readonly users = new Map<string, RegisteredUser>();

    /** Register a trainee and the PM who manages them. A test uses it to set up the ownership. */
    registerUser(user: RegisteredUser): void {
        this.users.set(user.userId, user);
    }

    async findManagingPm(workspaceId: string, userId: string): Promise<ManagingPm | null> {
        const user = this.users.get(userId);

        // A trainee of another workspace is not found here, not merely refused.
        if (!user || user.workspaceId !== workspaceId) {
            return null;
        }

        return { userId: user.userId, pmId: user.pmId };
    }
}
