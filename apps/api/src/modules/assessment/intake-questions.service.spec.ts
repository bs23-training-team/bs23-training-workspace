import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abilities, durations, recencies } from './intake-input.js';
import { IntakeQuestionsService } from './intake-questions.service.js';

const input = {
  q1: 'Currently learning',
  q2: ['Web Development'],
  q3: ['Backend'],
  q4: ['JavaScript', 'SQL'],
};
const selections = {
  JavaScript: { q5: 1, q6: 2, q7: 1 },
  SQL: { q5: 2, q6: 1, q7: 2 },
};
const completion = (value: unknown) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(value) } }] });
const configured = () =>
  new IntakeQuestionsService(
    new ConfigService({ E03_OPENROUTER_API_KEY: 'example-test-key' }),
  );

afterEach(() => vi.unstubAllGlobals());

describe('Step 1 question wording', () => {
  it('returns distinct Q5–Q7 sets with the original options and sends only form selections', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(completion(selections));
    vi.stubGlobal('fetch', fetch);

    const result = await configured().generate({
      ...input,
      userId: 'ignored',
      workspaceId: 'ignored',
      q9: 'ignored',
    });

    expect(result.questions.map(({ skill }) => skill)).toEqual(input.q4);
    for (const set of result.questions) {
      expect(set.questions.map(({ id }) => id)).toEqual(['q5', 'q6', 'q7']);
      expect(set.questions.map(({ options }) => options)).toEqual([
        abilities,
        durations,
        recencies,
      ]);
      expect(set.questions.every(({ text }) => text.includes(set.skill))).toBe(
        true,
      );
    }
    expect(result.questions[0].questions[0].text).toBe(
      'How independently can you work with JavaScript?',
    );
    expect(result.questions[1].questions[0].text).toBe(
      'Which option best describes what you can do with SQL?',
    );
    const [url, request] = fetch.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(request?.body).toEqual(
      expect.stringContaining('openai/gpt-4o-mini'),
    );
    expect(request?.body).not.toEqual(expect.stringContaining('ignored'));
  });

  it('skips OpenRouter when the no-skills option is selected', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await expect(
      configured().generate({
        ...input,
        q4: ['I have not learned any of these yet'],
      }),
    ).resolves.toEqual({ questions: [] });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['missing skill', () => completion({ JavaScript: selections.JavaScript })],
    [
      'missing question',
      () => completion({ ...selections, SQL: { q5: 2, q6: 1 } }),
    ],
    [
      'invalid structure',
      () =>
        completion({
          ...selections,
          SQL: { ...selections.SQL, q5: 'rewrite' },
        }),
    ],
    ['provider error', () => new Response(null, { status: 503 })],
    [
      'network failure',
      () => {
        throw new Error('network failure');
      },
    ],
  ] as const)(
    'returns all standard questions for %s',
    async (_case, response) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => response()),
      );
      const result = await configured().generate(input);
      expect(
        result.questions.map(({ skill, questions }) => [
          skill,
          questions.map(({ text }) => text),
        ]),
      ).toEqual(
        input.q4.map((skill) => [
          skill,
          [
            `What can you do with ${skill}?`,
            `How long have you been learning or using ${skill}?`,
            `When did you last use ${skill}?`,
          ],
        ]),
      );
    },
  );
});
