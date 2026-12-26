import * as Sentry from "@sentry/nextjs";
import { sentryDsnSchema } from "./env";

// Skip init when no DSN is configured (e.g. local dev) to avoid SDK warnings.
export function initSentry(dsn: unknown): void {
  const parsed = sentryDsnSchema.safeParse(dsn);
  if (!parsed.success) return;
  Sentry.init({
    dsn: parsed.data,
    environment: process.env["VERCEL_ENV"] || process.env.NODE_ENV || "development",
    tracesSampleRate: 0.1,
  });
}
