import type { ConfigService } from '@nestjs/config';

export function assessmentOpenRouterKey(config: Pick<ConfigService, 'get'>) {
  return config.get<string>('OPENROUTER_API_KEY')?.trim() ||
    config.get<string>('E03_OPENROUTER_API_KEY')?.trim();
}
