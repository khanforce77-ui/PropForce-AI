import { applyDecorators, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../auth/auth.guard';

/**
 * Per-account limit for costly or abusable routes (AI calls, uploads, imports, outbound sends).
 * Counted per signed-in user (see {@link UserThrottlerGuard}), so colleagues in one office do
 * not share a budget. Put it on routes whose controller already runs AuthGuard.
 */
export const UserRateLimit = (limit: number, ttlMs = 60_000) =>
  applyDecorators(UseGuards(UserThrottlerGuard), Throttle({ default: { limit, ttl: ttlMs } }));
