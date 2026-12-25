import * as Sentry from "@sentry/nextjs";
import { sentryDsnSchema } from "./env";
import { sentryOptions } from "./sentry";

// Skip init when no DSN is configured (e.g. local dev) to avoid SDK warnings.
export function initSentry(dsn: unknown): void {
  const parsed = sentryDsnSchema.safeParse(dsn);
  if (parsed.success) Sentry.init(sentryOptions(parsed.data));
}
