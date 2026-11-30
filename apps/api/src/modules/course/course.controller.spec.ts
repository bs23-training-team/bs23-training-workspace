import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CourseController } from './course.controller.js';

const req = { user: { workspaceId: 'w1' } } as never;

function setup() {
  const courseService = {
    findAll: vi.fn(),
    findOne: vi.fn(),
    findLesson: vi.fn(),
    createCourse: vi.fn(),
    findBySlug: vi.fn(),
  };
  const aiCourseService = { generateAndSaveCourse: vi.fn() };
  const storageService = { downloadLessonMarkdown: vi.fn() };
  const controller = new CourseController(
    courseService as never,
    aiCourseService as never,
    storageService as never,
  );
  return { courseService, aiCourseService, storageService, controller };
}

describe('CourseController', () => {
  it('findAll user er workspaceId pathay', async () => {
    const { controller, courseService } = setup();
    courseService.findAll.mockResolvedValue([]);

    await controller.findAll(req);

    expect(courseService.findAll).toHaveBeenCalledWith('w1');
  });

  it('generateCourse duplicate (P2002) hole ConflictException dey', async () => {
    const { controller, aiCourseService } = setup();
    aiCourseService.generateAndSaveCourse.mockRejectedValue({ code: 'P2002', message: 'dup' });

    await expect(controller.generateCourse(req, { title: 'T' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('getLesson filePath na thakle NotFoundException dey', async () => {
    const { controller, courseService } = setup();
    courseService.findLesson.mockResolvedValue({ id: 'l1', workspaceId: 'w1', filePath: '' });

    await expect(controller.getLesson(req, 'l1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('getLesson lesson er sathe markdown ferot dey', async () => {
    const { controller, courseService, storageService } = setup();
    courseService.findLesson.mockResolvedValue({ id: 'l1', workspaceId: 'w1', filePath: 'a/b.md' });
    storageService.downloadLessonMarkdown.mockResolvedValue('# Hi');

    const result = await controller.getLesson(req, 'l1');

    expect(result).toMatchObject({ id: 'l1', markdown: '# Hi' });
  });

  it('getLesson onno workspace er lesson dey na', async () => {
    const { controller, courseService, storageService } = setup();
    courseService.findLesson.mockResolvedValue({ id: 'l1', workspaceId: 'w2', filePath: 'a/b.md' });

    await expect(controller.getLesson(req, 'l1')).rejects.toBeInstanceOf(NotFoundException);
    expect(storageService.downloadLessonMarkdown).not.toHaveBeenCalled();
  });

  it('findOne onno workspace er course dey na', async () => {
    const { controller, courseService } = setup();
    courseService.findOne.mockResolvedValue({ id: 'c1', workspaceId: 'w2' });

    await expect(controller.findOne(req, 'c1')).rejects.toBeInstanceOf(NotFoundException);
  });
});