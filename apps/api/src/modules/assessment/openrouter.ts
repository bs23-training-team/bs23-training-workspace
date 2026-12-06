import { Logger } from '@nestjs/common';

type Message = { role: 'system' | 'user'; content: string };
const logger = new Logger('AssessmentOpenRouter');

export async function openRouterJson(
  apiKey: string,
  messages: Message[],
  timeoutMs: number,
  operation = 'question generation',
): Promise<unknown> {
  const started = performance.now();
  try {
    const result = await requestJson(apiKey, messages, timeoutMs);
    logger.log(`${operation} completed in ${Math.round(performance.now() - started)} ms`);
    return result;
  } catch (error) {
    logger.warn(`${operation} failed after ${Math.round(performance.now() - started)} ms`);
    throw error;
  }
}

async function requestJson(
  apiKey: string,
  messages: Message[],
  timeoutMs: number,
): Promise<unknown> {
  const response = await fetch(
    'https://openrouter.ai/api/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model: 'openai/gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages,
      }),
    },
  );
  if (!response.ok) throw new Error('OpenRouter rejected the request.');
  const result = (await response.json()) as {
    choices?: { message?: { content?: unknown } }[];
  };
  const content = result?.choices?.[0]?.message?.content;
  if (typeof content !== 'string')
    throw new Error('OpenRouter returned no JSON content.');
  return JSON.parse(content) as unknown;
}
