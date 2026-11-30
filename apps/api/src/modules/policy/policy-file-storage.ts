import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

/**
 * Where the original PDF lives. The policy service only knows this interface, so moving the files to
 * S3 / R2 later means writing one new class and changing one provider in policy.module.ts.
 * Storage names are generated here (the version id); the client's file name is never used as a key.
 */
export interface PolicyFileStorage {
  put(input: { workspaceId: string; versionId: string; data: Buffer }): Promise<void>;
  get(input: { workspaceId: string; versionId: string }): Promise<Buffer | null>;
}

export const POLICY_FILE_STORAGE = 'POLICY_FILE_STORAGE';

/**
 * Keeps the PDF in the `PolicyFile` table (bytea). The repo has no object store yet and Neon free has no
 * file system to rely on. `PolicyFile` is a separate table so list and detail queries never load the blob.
 */
@Injectable()
export class DatabasePolicyFileStorage implements PolicyFileStorage {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async put({ workspaceId, versionId, data }: { workspaceId: string; versionId: string; data: Buffer }): Promise<void> {
    await this.prisma.policyFile.create({
      data: {
        workspaceId,
        versionId,
        sha256: createHash('sha256').update(data).digest('hex'),
        data: new Uint8Array(data),
      },
    });
  }

  async get({ workspaceId, versionId }: { workspaceId: string; versionId: string }): Promise<Buffer | null> {
    const file = await this.prisma.policyFile.findFirst({ where: { versionId, workspaceId }, select: { data: true } });
    return file ? Buffer.from(file.data) : null;
  }
}
