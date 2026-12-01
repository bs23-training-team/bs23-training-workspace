import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { YoutubeService } from './youtube.service.js';

const roadmapInclude = {
  modules: {
    orderBy: { order: 'asc' as const },
    include: {
      lessons: {
        orderBy: { order: 'asc' as const },
        select: { id: true, title: true, order: true, createdAt: true },
      },
    },
  },
};

/**
 * The trusted input of `createCourse`. The client never chooses the ids or
 * the file paths: the server builds both.
 */
export type CreateCourseInput = {
  title: string;
  slug: string;
  description: string;
  targetSkills: string[];
  /** The id of the PM who creates the course. */
  createdById?: string;
  /** The id of the course. The server generates one when it is not given. */
  courseId?: string;
  modules: {
    title: string;
    description?: string;
    order: number;
    videos?: string[];
    lessons: {
      title: string;
      order: number;
      /** The id of the lesson. The server generates one when it is not given. */
      id?: string;
      /** The path of the lesson file, relative to the workspace. */
      filePath?: string;
      codeExamples?: unknown;
      references?: unknown;
    }[];
  }[];
};

/** The path of a lesson file inside the storage bucket. */
export function lessonFilePath(
  workspaceId: string,
  courseId: string,
  lessonId: string,
): string {
  return `${workspaceId}/${courseId}/${lessonId}.md`;
}

@Injectable()
export class CourseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly youtube: YoutubeService,
  ) {}

  async findAll(workspaceId: string) {
    return await this.prisma.course.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** The roadmap of a course: the course, its modules (in order) and their lessons. */
  async findOne(workspaceId: string, id: string) {
    const course = await this.prisma.course.findFirst({
      where: { id, workspaceId },
      include: roadmapInclude,
    });
    if (!course) throw new NotFoundException('Course not found');
    return this.withVideos(course);
  }

  async findLesson(workspaceId: string, id: string) {
    const lesson = await this.prisma.lessonContent.findFirst({
      where: { id, workspaceId },
    });
    if (!lesson) throw new NotFoundException('Lesson not found');
    return lesson;
  }

  /**
   * Creates a course with its modules and lessons. The ids and the lesson file
   * paths are built on the server, so two workspaces can never share a file.
   */
  async createCourse(workspaceId: string, input: CreateCourseInput) {
    const courseId = input.courseId ?? randomUUID();

    const created = await this.prisma.course.create({
      data: {
        id: courseId,
        workspaceId,
        title: input.title,
        slug: input.slug,
        description: input.description,
        targetSkills: input.targetSkills,
        isApproved: false,
        ...(input.createdById ? { createdById: input.createdById } : {}),
        modules: {
          create: input.modules.map((mod) => ({
            workspaceId,
            title: mod.title,
            description: mod.description,
            order: mod.order,
            videos: mod.videos ?? [],
            lessons: {
              create: mod.lessons.map((lesson) => {
                const lessonId = lesson.id ?? randomUUID();
                return {
                  id: lessonId,
                  workspaceId,
                  title: lesson.title,
                  order: lesson.order,
                  filePath:
                    lesson.filePath ??
                    lessonFilePath(workspaceId, courseId, lessonId),
                  codeExamples: lesson.codeExamples ?? [],
                  references: lesson.references ?? [],
                };
              }),
            },
          })),
        },
      },
      include: {
        modules: {
          include: {
            lessons: true,
          },
        },
      },
    });
    return this.withVideos(created);
  }

  async findBySlug(workspaceId: string, slug: string) {
    const course = await this.prisma.course.findUnique({
      where: { workspaceId_slug: { workspaceId, slug } },
      include: roadmapInclude,
    });
    if (!course) throw new NotFoundException('Course not found');

    return this.withVideos(course);
  }

  async findByTitle(workspaceId: string, title: string) {
    return await this.prisma.course.findUnique({
      where: { workspaceId_title: { workspaceId, title } },
    });
  }

  private toUrls(videos: unknown): string[] {
    if (!Array.isArray(videos)) return [];
    return videos
      .map((v) =>
        typeof v === 'string'
          ? v
          : v && typeof v === 'object' && 'videoId' in v
            ? `https://www.youtube.com/watch?v=${String(
                (v as { videoId: unknown }).videoId,
              )}`
            : null,
      )
      .filter((u): u is string => !!u);
  }

  private async withVideos<T extends { modules: unknown[] }>(
    course: T,
  ): Promise<T> {
    const modules = await Promise.all(
      course.modules.map(async (m) => {
        const module = m as { videos?: unknown };
        return {
          ...module,
          videos: await this.youtube.getByUrls(this.toUrls(module.videos)),
        };
      }),
    );
    return { ...course, modules };
  }
}
