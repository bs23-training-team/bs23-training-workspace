import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

@Injectable()
export class SupabaseStorageService {
  private client?: SupabaseClient;
  private bucketName: string;

  constructor(private readonly config: ConfigService) {
    this.bucketName = this.config.get<string>('SUPABASE_BUCKET_NAME') || 'course-lessons';
  }

  // Prothom use e client toiri hoy, tai env chara-o app start hoy
  private get supabase(): SupabaseClient {
    this.client ??= createClient(
      this.config.getOrThrow<string>('SUPABASE_URL'),
      this.config.getOrThrow<string>('SUPABASE_SERVICE_ROLE_KEY'),
    );
    return this.client;
  }

  // Upload korle Supabase er file path return kore
  async uploadLessonMarkdown(filePath: string, markdownContent: string): Promise<string> {
    const fileBuffer = Buffer.from(markdownContent, 'utf-8');

    const { data, error } = await this.supabase.storage
      .from(this.bucketName)
      .upload(filePath, fileBuffer, {
        contentType: 'text/markdown; charset=utf-8',
        upsert: true,
      });

    if (error) {
      throw new InternalServerErrorException(`Supabase upload failed: ${error.message}`);
    }

    return data.path;
  }

  // Private bucket theke markdown read kore
  async downloadLessonMarkdown(filePath: string): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from(this.bucketName)
      .download(filePath);

    if (error || !data) {
      throw new InternalServerErrorException(
        `Supabase download failed: ${error?.message ?? 'no data'}`,
      );
    }

    return await data.text();
  }
}