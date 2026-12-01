import {
  Body,
  ConflictException,
  Controller,
  Get,
  Logger,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { CourseService } from './course.service.js';
import { CreateCourseDto } from './dto/create-course.dto.js';
import { GenerateCourseDto } from './dto/generate-course.dto.js';
import { AiCourseService } from './ai-course.service.js';
import { SupabaseStorageService } from './supabase-storage.service.js';
import { JwtAuthGuard } from '../identity/guards/jwt-auth.guard.js';
import { RolesGuard } from '../identity/guards/roles.guard.js';
import { Roles } from '../identity/decorators/access.decorators.js';
import type { AuthenticatedRequest } from '../identity/types.js';

@UseGuards(JwtAuthGuard, RolesGuard)
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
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

  @Roles('PM')
  @Post()
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() createCourseDto: CreateCourseDto,
  ) {
    return await this.courseService.createCourse(req.user.workspaceId, {
      title: createCourseDto.title,
      slug: createCourseDto.slug,
      description: createCourseDto.description,
      targetSkills: createCourseDto.targetSkills,
      createdById: req.user.sub,
      modules: createCourseDto.modules.map((mod) => ({
        title: mod.title,
        description: mod.description,
        order: mod.order,
        videos: mod.videos ?? [],
        lessons: mod.lessons.map((lesson) => ({
          title: lesson.title,
          order: lesson.order,
          codeExamples: lesson.codeExamples,
          references: lesson.references,
        })),
      })),
    });
  }

  @Roles('PM')
  @Post('generate')
  async generateCourse(
    @Req() req: AuthenticatedRequest,
    @Body() body: GenerateCourseDto,
  ) {
    try {
      return await this.aiCourseService.generateAndSaveCourse(
        req.user.workspaceId,
        body.title,
        req.user.sub,
      );
    } catch (e: unknown) {
      this.logger.error(messageOf(e), e instanceof Error ? e.stack : undefined);
      if (isPrismaUniqueError(e)) {
        throw new ConflictException('Course title/slug already exists');
      }
      throw e;
    }
  }

  /** The content of a lesson: the markdown and the references, nothing else. */
  @Get('lessons/:lessonId')
  async getLesson(
    @Req() req: AuthenticatedRequest,
    @Param('lessonId') lessonId: string,
  ) {
    const lesson = await this.courseService.findLesson(
      req.user.workspaceId,
      lessonId,
    );
    if (!lesson.filePath)
      throw new NotFoundException('Lesson has no content file');
    const markdown = await this.storageService.downloadLessonMarkdown(
      lesson.filePath,
    );
    if (markdown === null)
      throw new NotFoundException('Lesson has no content file');
    // The workspace and the file path stay on the server.
    const { workspaceId: _workspaceId, filePath: _filePath, ...rest } = lesson;
    return { ...rest, markdown };
  }

  @Get('slug/:slug')
  async findBySlug(
    @Req() req: AuthenticatedRequest,
    @Param('slug') slug: string,
  ) {
    return await this.courseService.findBySlug(req.user.workspaceId, slug);
  }

  /** The roadmap of a course: the course, its modules and their lessons. */
  @Get(':id')
  async findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return await this.courseService.findOne(req.user.workspaceId, id);
  }
}

/** True when Prisma reports a unique constraint violation. */
function isPrismaUniqueError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

/** The message of an unknown error, for the log line. */
function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
