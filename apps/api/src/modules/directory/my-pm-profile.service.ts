import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { MyPmProfileResponse } from '@bs23/contracts';
import { PrismaService } from '../../prisma/prisma.service.js';
import { MAX_BIO_LENGTH, MAX_NAME_LENGTH } from './my-directory.service.js';

const SELECT = { pmId: true, name: true, bio: true, photoPath: true, email: true } as const;

/** The picture is kept in `Pm.photoPath` as a small data URL (there is no file storage yet). The web shrinks it first. */
export const MAX_PHOTO_BYTES = 60 * 1024;
const PHOTO_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/** A PM's own profile (Settings > Account). Only the display name, the bio and the picture can change here. */
@Injectable()
export class MyPmProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async getMine(pmId: string): Promise<MyPmProfileResponse> {
    const pm = await this.prisma.pm.findUnique({ where: { pmId }, select: SELECT });
    if (!pm) throw new NotFoundException('PM not found.');
    return pm;
  }

  async updateMine(pmId: string, rawName: string, rawBio: string): Promise<MyPmProfileResponse> {
    const name = rawName.trim();
    const bio = rawBio.trim();
    if (!name) throw new BadRequestException('Display name cannot be empty.');
    if (name.length > MAX_NAME_LENGTH) {
      throw new BadRequestException(`Display name must be at most ${MAX_NAME_LENGTH} characters.`);
    }
    if (bio.length > MAX_BIO_LENGTH) {
      throw new BadRequestException(`Bio must be at most ${MAX_BIO_LENGTH} characters.`);
    }
    const current = await this.prisma.pm.findUnique({ where: { pmId }, select: { pmId: true } });
    if (!current) throw new NotFoundException('PM not found.');
    // Only these two columns can ever change here, whatever else the caller sends.
    return this.prisma.pm.update({ where: { pmId }, data: { name, bio: bio || null }, select: SELECT });
  }

  /** Replaces the picture. Only a JPG, PNG or WebP data URL of at most MAX_PHOTO_BYTES is accepted. */
  async setPhoto(pmId: string, dataUrl: string): Promise<MyPmProfileResponse> {
    const match = PHOTO_URL.exec(dataUrl);
    if (!match) throw new BadRequestException('Choose a JPG, PNG or WebP image.');
    if (Buffer.from(match[2]!, 'base64').length > MAX_PHOTO_BYTES) {
      throw new BadRequestException(`The picture must be at most ${MAX_PHOTO_BYTES / 1024} KB.`);
    }
    return this.savePhoto(pmId, dataUrl);
  }

  async removePhoto(pmId: string): Promise<MyPmProfileResponse> {
    return this.savePhoto(pmId, null);
  }

  private async savePhoto(pmId: string, photoPath: string | null): Promise<MyPmProfileResponse> {
    const current = await this.prisma.pm.findUnique({ where: { pmId }, select: { pmId: true } });
    if (!current) throw new NotFoundException('PM not found.');
    return this.prisma.pm.update({ where: { pmId }, data: { photoPath }, select: SELECT });
  }
}
