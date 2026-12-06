import { Module } from '@nestjs/common';
import { CourseController } from './course.controller.js';
import { CourseService } from './course.service.js';
import { SupabaseStorageService } from './supabase-storage.service.js';
import { AiCourseService } from './ai-course.service.js';
import { YoutubeService } from './youtube.service.js';
import { IdentityModule } from '../identity/identity.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';

@Module({
  controllers: [CourseController],
  providers: [
    CourseService,
    SupabaseStorageService,
    AiCourseService,
    YoutubeService,
  ],
  // IdentityModule exports JwtAuthGuard and RolesGuard. NotificationsModule exports the bell notice sender.
  imports: [IdentityModule, NotificationsModule],
  // CourseService is the way in for the other modules: it keeps the database tables
  // and the storage bucket private to E04.
  exports: [CourseService],
})
export class CourseModule {}
