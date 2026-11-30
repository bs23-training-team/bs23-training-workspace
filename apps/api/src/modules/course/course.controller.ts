import {
  Body,
  ConflictException,
  Controller,
  Get,
  Logger,
  Param,
  Post,
  Req,        // NEW
  UseGuards,  // NEW
  NotFoundException
} from '@nestjs/common';
import { CourseService } from './course.service.js';
import { CreateCourseDto } from './dto/create-course.dto.js';
import { AiCourseService } from './ai-course.service.js';
import { SupabaseStorageService } from './supabase-storage.service.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';        // NEW
import { RolesGuard } from '../identity/guards/roles.guard.js';             // NEW
import { Roles } from '../identity/decorators/access.decorators.js';        // NEW
import type { AuthenticatedRequest } from '../identity/types.js';           // NEW

@UseGuards(JwtAuthGuard, RolesGuard) // NEW: login required
@Controller('courses')
export class CourseController {
  private readonly logger = new Logger(CourseController.name);

  constructor(
    private readonly courseService: CourseService,
    private readonly aiCourseService: AiCourseService,
    private readonly storageService: SupabaseStorageService,
  ) {}

  @Get()
  async findAll(@Req() req: AuthenticatedRequest) {
    return await this.courseService.findAll(req.user.workspaceId);
  }

  @Roles('PM') // NEW
  @Post()
  async create(@Req() req: AuthenticatedRequest, @Body() createCourseDto: CreateCourseDto) {
    return await this.courseService.createCourse({
      ...createCourseDto,
      workspaceId: req.user.workspaceId,
    });
  }

  @Roles('PM') // NEW
  @Post('generate')
  async generateCourse(@Req() req: AuthenticatedRequest, @Body() body: { title: string }) {
    try {
      return await this.aiCourseService.generateAndSaveCourse(req.user.workspaceId, body.title);
    } catch (e: any) {
      this.logger.error(e?.message, e?.stack);
      if (e?.code === 'P2002') {
        throw new ConflictException('Course title/slug already exists');
      }
      throw e;
    }
  }

  // Lesson content (markdown shoho). ':id' er AGE thakte hobe
  @Get('lessons/:lessonId')
  async getLesson(@Req() req: AuthenticatedRequest, @Param('lessonId') lessonId: string) {
    const lesson = await this.courseService.findLesson(lessonId);
    if (lesson.workspaceId !== req.user.workspaceId) {
      throw new NotFoundException('Lesson not found');
    }
    if (!lesson.filePath) throw new NotFoundException('Lesson has no content file');
    const markdown = await this.storageService.downloadLessonMarkdown(lesson.filePath);
    return { ...lesson, markdown };
  }

  @Get('slug/:slug')
  async findBySlug(@Req() req: AuthenticatedRequest, @Param('slug') slug: string) {
    return await this.courseService.findBySlug(req.user.workspaceId, slug);
  }

  // Roadmap: course + modules + lessons
  @Get(':id')
  async findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const course = await this.courseService.findOne(id);
    if (course.workspaceId !== req.user.workspaceId) {
      throw new NotFoundException('Course not found');
    }
    return course;
  }
}