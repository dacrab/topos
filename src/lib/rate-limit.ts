import * as Sentry from "@sentry/nextjs";
import { lt, sql } from "drizzle-orm";
import { rateLimit } from "@/db/schema";
import { API_RATE_LIMIT, API_RATE_WINDOW, INQUIRY_RATE_LIMIT, INQUIRY_RATE_WINDOW } from "./config";
import { db } from "./db";

const SWEEP_EVERY = 100;

// Atomic upsert shares the fixed-window count across serverless instances.
/** Fixed-window counter backed by Postgres, shared across serverless instances. */
export class DatabaseRateLimitStore {
  private hits = 0;
  private warned = false;

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  async hit(key: string): Promise<boolean> {
    const now = new Date();
    const resetAt = new Date(now.getTime() + this.windowMs);

    try {
      const [row] = await db
        .insert(rateLimit)
        .values({ key, count: 1, resetAt })
        .onConflictDoUpdate({
          target: rateLimit.key,
          set: {
            count: sql<number>`case when ${rateLimit.resetAt} <= ${now} then 1 else ${rateLimit.count} + 1 end`,
            resetAt: sql<Date>`case when ${rateLimit.resetAt} <= ${now} then ${resetAt} else ${rateLimit.resetAt} end`,
          },
        })
        .returning({ count: rateLimit.count });

      if (++this.hits % SWEEP_EVERY === 0) void this.sweep(now);

      return (row?.count ?? 1) <= this.limit;
    } catch (error) {
      this.warnOnce(error);
      // Fail open so a database hiccup never blocks genuine inquiries.
      return true;
    }
  }

  private warnOnce(error: unknown) {
    if (this.warned) return;
    this.warned = true;
    Sentry.captureException(error, { extra: { scope: "rate-limit" } });
  }

  private async sweep(now: Date) {
    try {
      await db.delete(rateLimit).where(lt(rateLimit.resetAt, now));
    } catch {
      // Best-effort; a later request retries.
    }
  }
}

export function createInquiryRateLimiter(): DatabaseRateLimitStore {
  return new DatabaseRateLimitStore(INQUIRY_RATE_LIMIT, INQUIRY_RATE_WINDOW);
}

export function createApiRateLimiter(): DatabaseRateLimitStore {
  return new DatabaseRateLimitStore(API_RATE_LIMIT, API_RATE_WINDOW);
}
