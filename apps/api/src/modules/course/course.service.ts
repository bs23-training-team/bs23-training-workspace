import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateCourseDto } from './dto/create-course.dto.js';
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

@Injectable()
export class CourseService {
  constructor(private readonly prisma: PrismaService,
    private readonly youtube: YoutubeService
  ) {}

  async findAll(workspaceId: string) {
    return await this.prisma.course.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Roadmap: course + modules (order e) + lessons (content chara, halka)
  async findOne(id: string) {
    const course = await this.prisma.course.findUnique({
      where: { id } ,
      include: roadmapInclude,
    });
    if (!course) throw new NotFoundException('Course not found');
    return this.withVideos(course);
  }

  async findLesson(id: string) {
    const lesson = await this.prisma.lessonContent.findUnique({ where: { id } });
    if (!lesson) throw new NotFoundException('Lesson not found');
    return lesson;
  }

  async createCourse(dto: CreateCourseDto) {
    const created = await this.prisma.course.create({
      data: {
        workspaceId: dto.workspaceId,
        title: dto.title,
        slug: dto.slug,
        description: dto.description,
        targetSkills: dto.targetSkills,
        isApproved: false,
        modules: {
          create: dto.modules.map((mod) => ({
            workspaceId: dto.workspaceId,
            title: mod.title,
            description: mod.description,
            order: mod.order,
  videos: mod.videos || [],
            lessons: {
              create: mod.lessons.map((lesson) => ({
                workspaceId: dto.workspaceId,
                title: lesson.title,
                order: lesson.order,
                filePath: lesson.filePath,
                codeExamples: lesson.codeExamples || [],
                references: lesson.references || [],
              })),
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
    .map((v: any) =>
      typeof v === 'string'
        ? v
        : v?.videoId
          ? `https://www.youtube.com/watch?v=${v.videoId}`
          : null,
    )
    .filter((u): u is string => !!u);
}


private async withVideos<T extends { modules: any[] }>(course: T): Promise<T> {
  const modules = await Promise.all(
    course.modules.map(async (m) => ({
      ...m,
      videos: await this.youtube.getByUrls(this.toUrls(m.videos)),
    })),
  );
  return { ...course, modules };
}

}