import {
  ConflictException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiCourseService } from './ai-course.service.js';

/** A lesson of enough characters to be accepted as a written lesson. */
const LONG_MARKDOWN = `# Lesson\n\n${'a'.repeat(300)}`;

const outline = {
  description: 'A course',
  targetSkills: ['React'],
  modules: [
    {
      title: 'Basics',
      description: 'The basics',
      lessons: ['Introduction'],
    },
  ],
};

/** A stand-in for the OpenAI client the service builds. */
function fakeOpenAI() {
  const create = vi
    .fn()
    .mockImplementation(async (args: { messages: { content: string }[] }) => {
      const prompt = args.messages[0]?.content ?? '';
      if (prompt.startsWith('Create a course outline')) {
        return {
          choices: [
            {
              finish_reason: 'stop',
              message: { content: JSON.stringify(outline) },
            },
          ],
        };
      }
      return {
        choices: [
          { finish_reason: 'stop', message: { content: LONG_MARKDOWN } },
        ],
      };
    });
  return { chat: { completions: { create } } };
}

function setup(env: Record<string, string> = {}) {
  const config = new ConfigService({
    OPENROUTER_API_KEY: 'key-123',
    AI_SKIP_REFERENCES: 'true',
    ...env,
  });

  const storage = {
    uploadLessonMarkdown: vi
      .fn()
      .mockImplementation(async (path: string) => path),
    downloadLessonMarkdown: vi.fn(),
  };
  const courseService = {
    findByTitle: vi.fn().mockResolvedValue(null),
    findOne: vi.fn().mockResolvedValue({ id: 'c1' }),
    createCourse: vi.fn().mockResolvedValue({ id: 'c1', modules: [] }),
  };
  const youtube = { findBestVideos: vi.fn().mockResolvedValue([]) };

  const service = new AiCourseService(
    config,
    storage as never,
    courseService as never,
    youtube as never,
  );

  // The service builds the OpenAI client itself, so it is replaced here.
  (service as unknown as { client: unknown }).client = fakeOpenAI();

  return { service, storage, courseService, youtube, config };
}

describe('AiCourseService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('throws a ServiceUnavailableException when OPENROUTER_API_KEY is missing', async () => {
    const { service } = setup({ OPENROUTER_API_KEY: '' });
    (service as unknown as { client: unknown }).client = undefined;

    await expect(
      service.generateAndSaveCourse('w1', 'React', 'PM-no-key'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('throws a ConflictException when the same title is already being generated', async () => {
    const { service, courseService } = setup();
    // The first generation is still running: the lookup never answers.
    courseService.findByTitle.mockImplementation(() => new Promise(() => {}));

    const first = service.generateAndSaveCourse(
      'w-conflict',
      'React',
      'PM-conflict',
    );
    await expect(
      service.generateAndSaveCourse('w-conflict', 'react', 'PM-conflict-2'),
    ).rejects.toBeInstanceOf(ConflictException);

    // The first generation is released, so a later one is allowed again.
    void first.catch(() => undefined);
  });

  it('throws 429 when a PM starts too many generations in an hour', async () => {
    const { service, courseService } = setup();
    courseService.findByTitle.mockResolvedValue({ id: 'c1' });

    // The course already exists, so each call returns at once.
    for (let i = 0; i < 3; i += 1) {
      await service.generateAndSaveCourse('w-limit', `React ${i}`, 'PM-limit');
    }

    const error = await service
      .generateAndSaveCourse('w-limit', 'React 4', 'PM-limit')
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);
  });

  it('uploads the lesson to <workspaceId>/<courseId>/<lessonId>.md', async () => {
    const { service, storage, courseService } = setup();

    await service.generateAndSaveCourse('w-upload', 'React', 'PM-upload');

    const uploadedPath = storage.uploadLessonMarkdown.mock
      .calls[0]?.[0] as string;
    const courseId = courseService.createCourse.mock.calls[0]?.[1]
      .courseId as string;

    expect(uploadedPath).toMatch(
      new RegExp(`^w-upload/${courseId}/[0-9a-f-]{36}\\.md$`),
    );
  });

  it('returns the existing course when it is already there', async () => {
    const { service, courseService, storage } = setup();
    courseService.findByTitle.mockResolvedValue({ id: 'c-existing' });

    const result = await service.generateAndSaveCourse(
      'w-existing',
      'React',
      'PM-existing',
    );

    expect(result).toEqual({ id: 'c1' });
    expect(courseService.findOne).toHaveBeenCalledWith(
      'w-existing',
      'c-existing',
    );
    expect(storage.uploadLessonMarkdown).not.toHaveBeenCalled();
  });
});
