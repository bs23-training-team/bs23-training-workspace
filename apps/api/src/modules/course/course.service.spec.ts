import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CourseService } from './course.service.js';
import type { CreateCourseDto } from './dto/create-course.dto.js';

function setup() {
  const prisma = {
    course: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    lessonContent: { findUnique: vi.fn() },
  };
    const youtube = { getByUrls: vi.fn().mockResolvedValue([]) };
  const service = new CourseService(prisma as never, youtube as never);
  return { prisma, service, youtube };
}

describe('CourseService', () => {
  it('findAll workspace onujayi course ferot dey', async () => {
    const { prisma, service } = setup();
    prisma.course.findMany.mockResolvedValue([{ id: 'c1' }]);

    const result = await service.findAll('w1');

    expect(result).toEqual([{ id: 'c1' }]);
    expect(prisma.course.findMany).toHaveBeenCalledWith({
      where: { workspaceId: 'w1' },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('findOne course na pele NotFoundException dey', async () => {
    const { prisma, service } = setup();
    prisma.course.findUnique.mockResolvedValue(null);

    await expect(service.findOne('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('findBySlug course na pele NotFoundException dey', async () => {
    const { prisma, service } = setup();
    prisma.course.findUnique.mockResolvedValue(null);

    await expect(service.findBySlug('w1', 'no-slug')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('findLesson lesson na pele NotFoundException dey', async () => {
    const { prisma, service } = setup();
    prisma.lessonContent.findUnique.mockResolvedValue(null);

    await expect(service.findLesson('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('createCourse isApproved false diye save kore', async () => {
    const { prisma, service } = setup();
    prisma.course.create.mockResolvedValue({ id: 'c1', modules: [] });
    const dto = {
      workspaceId: 'w1',
      title: 'T',
      slug: 't-1',
      description: 'd',
      targetSkills: ['React'],
      modules: [
        {
          workspaceId: 'w1',
          title: 'M1',
          order: 1,
          lessons: [{ workspaceId: 'w1', title: 'L1', order: 1, filePath: 't-1/mod-1-lesson-1.md' }],
        },
      ],
    } as unknown as CreateCourseDto;

    await service.createCourse(dto);

    const arg = prisma.course.create.mock.calls[0]?.[0];
    expect(arg.data.isApproved).toBe(false);
    expect(arg.data.modules.create).toHaveLength(1);
  });

  it('createCourse Prisma error hole error ta fele (duplicate title)', async () => {
    const { prisma, service } = setup();
    prisma.course.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.createCourse({ modules: [] } as unknown as CreateCourseDto),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});