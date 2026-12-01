import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CourseService, type CreateCourseInput } from './course.service.js';

function setup() {
  const prisma = {
    course: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    lessonContent: { findUnique: vi.fn(), findFirst: vi.fn() },
  };
  const youtube = { getByUrls: vi.fn().mockResolvedValue([]) };
  const service = new CourseService(prisma as never, youtube as never);
  return { prisma, service, youtube };
}

describe('CourseService', () => {
  it('findAll returns the courses of the workspace, newest first', async () => {
    const { prisma, service } = setup();
    prisma.course.findMany.mockResolvedValue([{ id: 'c1' }]);

    const result = await service.findAll('w1');

    expect(result).toEqual([{ id: 'c1' }]);
    expect(prisma.course.findMany).toHaveBeenCalledWith({
      where: { workspaceId: 'w1' },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('findOne looks the course up by id AND workspace', async () => {
    const { prisma, service } = setup();
    prisma.course.findFirst.mockResolvedValue(null);

    await expect(service.findOne('w1', 'missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.course.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'missing', workspaceId: 'w1' } }),
    );
  });

  it('findOne does not call YouTube for a course of another workspace', async () => {
    const { prisma, service, youtube } = setup();
    prisma.course.findFirst.mockResolvedValue(null);

    await expect(service.findOne('w2', 'c1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(youtube.getByUrls).not.toHaveBeenCalled();
  });

  it('findBySlug returns NotFoundException when the course does not exist', async () => {
    const { prisma, service } = setup();
    prisma.course.findUnique.mockResolvedValue(null);

    await expect(service.findBySlug('w1', 'no-slug')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('findLesson looks the lesson up by id AND workspace', async () => {
    const { prisma, service } = setup();
    prisma.lessonContent.findFirst.mockResolvedValue(null);

    await expect(service.findLesson('w1', 'missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.lessonContent.findFirst).toHaveBeenCalledWith({
      where: { id: 'missing', workspaceId: 'w1' },
    });
  });

  it('createCourse saves isApproved false', async () => {
    const { prisma, service } = setup();
    prisma.course.create.mockResolvedValue({ id: 'c1', modules: [] });

    await service.createCourse('w1', {
      title: 'T',
      slug: 't-1',
      description: 'd',
      targetSkills: ['React'],
      modules: [],
    });

    const arg = prisma.course.create.mock.calls[0]?.[0];
    expect(arg.data.isApproved).toBe(false);
  });

  it('createCourse builds the course id, the lesson ids and the file paths on the server', async () => {
    const { prisma, service } = setup();
    prisma.course.create.mockResolvedValue({ id: 'c1', modules: [] });

    const input: CreateCourseInput = {
      title: 'T',
      slug: 't-1',
      description: 'd',
      targetSkills: ['React'],
      modules: [
        {
          title: 'M1',
          order: 1,
          lessons: [{ title: 'L1', order: 1 }],
        },
      ],
    };

    await service.createCourse('w1', input);

    const arg = prisma.course.create.mock.calls[0]?.[0];
    const courseId = arg.data.id;
    const lesson = arg.data.modules.create[0].lessons.create[0];

    expect(courseId).toMatch(/^[0-9a-f-]{36}$/);
    expect(lesson.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(lesson.filePath).toBe(`w1/${courseId}/${lesson.id}.md`);
    expect(lesson.workspaceId).toBe('w1');
  });

  it('createCourse keeps the lesson ids and the file paths it is given', async () => {
    const { prisma, service } = setup();
    prisma.course.create.mockResolvedValue({ id: 'c1', modules: [] });

    await service.createCourse('w1', {
      courseId: 'course-1',
      title: 'T',
      slug: 't-1',
      description: 'd',
      targetSkills: [],
      modules: [
        {
          title: 'M1',
          order: 1,
          lessons: [{ id: 'lesson-1', title: 'L1', order: 1 }],
        },
      ],
    });

    const arg = prisma.course.create.mock.calls[0]?.[0];
    const lesson = arg.data.modules.create[0].lessons.create[0];

    expect(arg.data.id).toBe('course-1');
    expect(lesson.id).toBe('lesson-1');
    expect(lesson.filePath).toBe('w1/course-1/lesson-1.md');
  });

  it('createCourse stores the creator of the course', async () => {
    const { prisma, service } = setup();
    prisma.course.create.mockResolvedValue({ id: 'c1', modules: [] });

    await service.createCourse('w1', {
      title: 'T',
      slug: 't-1',
      description: 'd',
      targetSkills: [],
      createdById: 'PM001',
      modules: [],
    });

    const arg = prisma.course.create.mock.calls[0]?.[0];
    expect(arg.data.createdById).toBe('PM001');
  });

  it('createCourse throws the Prisma error (duplicate title)', async () => {
    const { prisma, service } = setup();
    prisma.course.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.createCourse('w1', {
        title: 'T',
        slug: 't-1',
        description: 'd',
        targetSkills: [],
        modules: [],
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});
