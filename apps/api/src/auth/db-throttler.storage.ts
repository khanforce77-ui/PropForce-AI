import type { ThrottlerStorage } from '@nestjs/throttler';
import type { PrismaClient } from '@propforce/db';

interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

/**
 * Rate-limit counters in Postgres (table `public_rate_hit`), so limits hold across serverless
 * instances. In-memory counters reset with every cold start and are split between instances,
 * which makes login and two-factor brute-force limits easy to get around.
 *
 * Sliding window: a request is refused while `limit` hits already exist inside the last `ttl`
 * milliseconds. Refused requests are not stored, so a client is let through again as soon as
 * its oldest hit leaves the window. Keys from @nestjs/throttler are already hashes, so no IP
 * address or user id is stored.
 */
export class DbThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly prisma: PrismaClient) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    _blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const bucket = `throttle:${throttlerName}:${key}`;
    const now = Date.now();
    const since = new Date(now - ttl);
    const used = await this.prisma.publicRateHit.count({
      where: { bucket, createdAt: { gt: since } },
    });
    if (used >= limit) {
      const oldest = await this.prisma.publicRateHit.findFirst({
        where: { bucket, createdAt: { gt: since } },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      });
      const wait = oldest ? oldest.createdAt.getTime() + ttl - now : ttl;
      const seconds = Math.max(1, Math.ceil(wait / 1000));
      return {
        totalHits: used + 1,
        timeToExpire: seconds,
        isBlocked: true,
        timeToBlockExpire: seconds,
      };
    }
    await this.prisma.publicRateHit.createMany({ data: [{ bucket }] });
    // Occasionally clear out old hits so the table stays small (same rule as the portal limits).
    if (Math.random() < 0.02) {
      await this.prisma.publicRateHit.deleteMany({
        where: { createdAt: { lt: new Date(now - 2 * 86_400_000) } },
      });
    }
    return {
      totalHits: used + 1,
      timeToExpire: Math.ceil(ttl / 1000),
      isBlocked: false,
      timeToBlockExpire: 0,
    };
  }
}
