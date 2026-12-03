import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  abilities,
  durations,
  parseIntakeContext,
  recencies,
} from './intake-input.js';
import { assessmentOpenRouterKey } from './assessment-openrouter-config.js';
import { openRouterJson } from './openrouter.js';

const questions = [
  {
    id: 'q5',
    options: abilities,
    prompts: [
      'What can you do with {skill}?',
      'How independently can you work with {skill}?',
      'Which option best describes what you can do with {skill}?',
    ],
  },
  {
    id: 'q6',
    options: durations,
    prompts: [
      'How long have you been learning or using {skill}?',
      'For how long have you learned or used {skill}?',
      'Which time range describes how long you have learned or used {skill}?',
    ],
  },
  {
    id: 'q7',
    options: recencies,
    prompts: [
      'When did you last use {skill}?',
      'How recently have you used {skill}?',
      'Which option describes the last time you used {skill}?',
    ],
  },
] as const;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readSelections(value: unknown, skills: string[]) {
  if (!isObject(value) || Object.keys(value).length !== skills.length) return;

  const selections = new Map<string, Map<string, number>>();
  for (const skill of skills) {
    const entry = value[skill];
    if (!isObject(entry) || Object.keys(entry).length !== questions.length)
      return;
    const indices = new Map<string, number>();
    for (const { id, prompts } of questions) {
      const index = entry[id];
      if (
        typeof index !== 'number' ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= prompts.length
      )
        return;
      indices.set(id, index);
    }
    selections.set(skill, indices);
  }
  return selections;
}

@Injectable()
export class IntakeQuestionsService {
  constructor(private readonly config: ConfigService) {}

  async generate(body: unknown) {
    const { q1, q2, q3, selectedSkills } = parseIntakeContext(body);
    if (!selectedSkills.length) return { questions: [] };

    const selections = await this.selectPrompts({
      q1,
      q2,
      q3,
      skills: selectedSkills,
    });
    return {
      questions: selectedSkills.map((skill) => ({
        skill,
        questions: questions.map(({ id, options, prompts }) => ({
          id,
          text: prompts[selections?.get(skill)?.get(id) ?? 0].replace(
            '{skill}',
            skill,
          ),
          options,
        })),
      })),
    };
  }

  private async selectPrompts(context: {
    q1: string;
    q2: string[];
    q3: string[];
    skills: string[];
  }) {
    const apiKey = assessmentOpenRouterKey(this.config);
    if (!apiKey) return;

    try {
      const result = await openRouterJson(
        apiKey,
        [
          {
            role: 'system',
            content:
              'For each skill, choose the clearest phrasing for the learner given their experience (q1), interests (q2), and preferred roles (q3). Return a JSON object keyed by exact skill label, each with q5, q6, and q7 set to a zero-based index into the phrasing list for that question.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              ...context,
              phrasings: Object.fromEntries(
                questions.map(({ id, prompts }) => [id, prompts]),
              ),
            }),
          },
        ],
        5000,
      );
      return readSelections(result, context.skills);
    } catch {
      // The form can continue with the standard questions.
    }
  }
}
