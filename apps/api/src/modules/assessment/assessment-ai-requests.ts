import { HttpException, HttpStatus } from '@nestjs/common';
import { RateLimitStore } from '../identity/rate-limit.js';
import type { AuthUserPayload } from '../identity/types.js';

export class AssessmentAiRequests<T> {
  private readonly requests = new RateLimitStore();
  private readonly inFlight = new Map<string, Promise<T>>();

  async run(actor: AuthUserPayload, assessmentId: string, work: () => Promise<T>) {
    const key = JSON.stringify([actor.workspaceId, actor.role, actor.sub, assessmentId]);
    const current = this.inFlight.get(key);
    if (current) return current;
    const pending = work();
    this.inFlight.set(key, pending);
    try {
      return await pending;
    } finally {
      this.inFlight.delete(key);
    }
  }

  checkLimit(actor: AuthUserPayload) {
    const key = JSON.stringify([actor.workspaceId, actor.role, actor.sub]);
    if (!this.requests.hit(key, 5, 60_000).allowed)
      throw new HttpException('Too many requests. Try again in a minute.', HttpStatus.TOO_MANY_REQUESTS);
  }
}
