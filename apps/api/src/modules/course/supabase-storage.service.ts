import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseStorageService {
  private client?: SupabaseClient;
  private bucketName: string;

  constructor(private readonly config: ConfigService) {
    this.bucketName =
      this.config.get<string>('SUPABASE_BUCKET_NAME') || 'course-lessons';
  }

  /**
   * The client is created on first use, so the API still starts without the
   * credentials. A missing credential means the lesson files cannot be stored.
   */
  private get supabase(): SupabaseClient {
    if (!this.client) {
      const url = this.config.get<string>('SUPABASE_URL');
      const serviceRoleKey = this.config.get<string>(
        'SUPABASE_SERVICE_ROLE_KEY',
      );
      if (!url || !serviceRoleKey) {
        throw new ServiceUnavailableException(
          'File storage is not configured.',
        );
      }
      this.client = createClient(url, serviceRoleKey);
    }
    return this.client;
  }

  /** Uploads the lesson markdown and returns the path it was stored under. */
  async uploadLessonMarkdown(
    filePath: string,
    markdownContent: string,
  ): Promise<string> {
    const fileBuffer = Buffer.from(markdownContent, 'utf-8');

    const { data, error } = await this.supabase.storage
      .from(this.bucketName)
      .upload(filePath, fileBuffer, {
        contentType: 'text/markdown; charset=utf-8',
        upsert: true,
      });

    if (error) {
      throw new InternalServerErrorException(
        `Supabase upload failed: ${error.message}`,
      );
    }

    return data.path;
  }

  /**
   * Reads the markdown of a lesson from the private bucket.
   *
   * Returns null when the file is not there: a lesson created by hand has a
   * file path but no file yet.
   */
  async downloadLessonMarkdown(filePath: string): Promise<string | null> {
    const { data, error } = await this.supabase.storage
      .from(this.bucketName)
      .download(filePath);

    if (error || !data) {
      if (isNotFound(error)) return null;
      throw new InternalServerErrorException(
        `Supabase download failed: ${error?.message ?? 'no data'}`,
      );
    }

    return await data.text();
  }
}

/** True when Supabase reports that the file does not exist. */
function isNotFound(
  error: { statusCode?: string | number; message?: string } | null,
): boolean {
  if (!error) return false;
  return (
    String(error.statusCode ?? '') === '404' ||
    /not found/i.test(error.message ?? '')
  );
}
