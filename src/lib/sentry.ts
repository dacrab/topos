import * as Sentry from "@sentry/nextjs";
import { sentryDsnSchema } from "./env";

const PRODUCTION = "production";

/**
 * Initialises the SDK when a DSN is configured. A production build without one
 * has no error visibility at all, so that case is reported rather than ignored.
 */
export function initSentry(dsn: unknown): void {
  const parsed = sentryDsnSchema.safeParse(dsn);

  if (!parsed.success) {
    if (process.env.NODE_ENV === PRODUCTION) {
      // biome-ignore lint/suspicious/noConsole: boot-time diagnostic; there is no logger yet at this point
      console.warn(
        "[sentry] No valid DSN configured — server and client errors will not be reported.",
      );
    }
    return;
  }

  Sentry.init({
    dsn: parsed.data,
    environment: process.env["VERCEL_ENV"] || process.env.NODE_ENV || "development",
    tracesSampleRate: 0.1,
  });
}
