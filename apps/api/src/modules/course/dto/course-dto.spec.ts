import { ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CreateCourseDto } from './create-course.dto.js';
import { GenerateCourseDto } from './generate-course.dto.js';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

/** A body that passes the validation. */
const validCourse = {
  title: 'React',
  slug: 'react',
  description: 'A course about React',
  targetSkills: ['React'],
  modules: [
    {
      title: 'Basics',
      description: 'The basics',
      order: 1,
      videos: ['https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
      lessons: [{ title: 'Introduction', order: 1 }],
    },
  ],
};

describe('CreateCourseDto', () => {
  it('accepts a valid body', async () => {
    const result = await pipe.transform(validCourse, {
      type: 'body',
      metatype: CreateCourseDto,
    });

    expect(result).toMatchObject({
      title: 'React',
      modules: validCourse.modules,
    });
  });

  it('rejects a body without modules', async () => {
    const withoutModules = { ...validCourse, modules: undefined };

    await expect(
      pipe.transform(withoutModules, {
        type: 'body',
        metatype: CreateCourseDto,
      }),
    ).rejects.toThrow();
  });

  it('rejects an unknown field', async () => {
    await expect(
      pipe.transform(
        { ...validCourse, workspaceId: 'w1' },
        { type: 'body', metatype: CreateCourseDto },
      ),
    ).rejects.toThrow();
  });

  it('rejects a video URL that is not a YouTube watch URL', async () => {
    const body = {
      ...validCourse,
      modules: [
        {
          ...validCourse.modules[0],
          videos: ['https://example.com/watch?v=dQw4w9WgXcQ'],
        },
      ],
    };

    await expect(
      pipe.transform(body, { type: 'body', metatype: CreateCourseDto }),
    ).rejects.toThrow();
  });

  it('accepts the short youtu.be form of a YouTube URL', async () => {
    const body = {
      ...validCourse,
      modules: [
        {
          ...validCourse.modules[0],
          videos: ['https://youtu.be/dQw4w9WgXcQ'],
        },
      ],
    };

    const result = await pipe.transform(body, {
      type: 'body',
      metatype: CreateCourseDto,
    });

    expect(result).toMatchObject({
      modules: [{ videos: ['https://youtu.be/dQw4w9WgXcQ'] }],
    });
  });

  it('rejects a lesson that chooses its own file path', async () => {
    const body = {
      ...validCourse,
      modules: [
        {
          ...validCourse.modules[0],
          lessons: [
            { title: 'Introduction', order: 1, filePath: 'w1/other.md' },
          ],
        },
      ],
    };

    await expect(
      pipe.transform(body, { type: 'body', metatype: CreateCourseDto }),
    ).rejects.toThrow();
  });
});

describe('GenerateCourseDto', () => {
  it('accepts a title', async () => {
    const result = await pipe.transform(
      { title: 'React' },
      {
        type: 'body',
        metatype: GenerateCourseDto,
      },
    );

    expect(result).toEqual({ title: 'React' });
  });

  it('trims the title', async () => {
    const result = await pipe.transform(
      { title: '  React  ' },
      {
        type: 'body',
        metatype: GenerateCourseDto,
      },
    );

    expect(result).toEqual({ title: 'React' });
  });

  it('rejects an empty title', async () => {
    await expect(
      pipe.transform(
        { title: '   ' },
        { type: 'body', metatype: GenerateCourseDto },
      ),
    ).rejects.toThrow();
  });

  it('rejects a title longer than 100 characters', async () => {
    await expect(
      pipe.transform(
        { title: 'a'.repeat(101) },
        {
          type: 'body',
          metatype: GenerateCourseDto,
        },
      ),
    ).rejects.toThrow();
  });

  it('rejects an unknown field', async () => {
    await expect(
      pipe.transform(
        { title: 'React', workspaceId: 'w1' },
        {
          type: 'body',
          metatype: GenerateCourseDto,
        },
      ),
    ).rejects.toThrow();
  });
});
