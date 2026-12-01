import { Module } from '@nestjs/common';
import { CourseController } from './course.controller.js';
import { CourseService } from './course.service.js';
import { SupabaseStorageService } from './supabase-storage.service.js';
import { AiCourseService } from './ai-course.service.js';
import { YoutubeService } from './youtube.service.js';
import { IdentityModule } from '../identity/identity.module.js';

@Module({
  controllers: [CourseController],
  providers: [
    CourseService,
    SupabaseStorageService,
    AiCourseService,
    YoutubeService,
  ],
  // IdentityModule exports JwtAuthGuard and RolesGuard.
  imports: [IdentityModule],
})
export class CourseModule {}
