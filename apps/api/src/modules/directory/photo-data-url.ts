import { BadRequestException } from '@nestjs/common';

/**
 * A profile picture is kept in `photoPath` as a small data URL (there is no file storage yet). The web shrinks it first.
 * 60 KB decoded stays under the default 100 KB JSON body limit; keep both in mind if either is raised.
 */
export const MAX_PHOTO_BYTES = 60 * 1024;
const PHOTO_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/** Throws 400 unless `dataUrl` is a JPG, PNG or WebP data URL of at most MAX_PHOTO_BYTES. */
export function checkPhotoDataUrl(dataUrl: string): void {
  const match = PHOTO_URL.exec(dataUrl);
  if (!match) throw new BadRequestException('Choose a JPG, PNG or WebP image.');
  if (Buffer.from(match[2]!, 'base64').length > MAX_PHOTO_BYTES) {
    throw new BadRequestException(`The picture must be at most ${MAX_PHOTO_BYTES / 1024} KB.`);
  }
}
