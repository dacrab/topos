import * as Sentry from "@sentry/nextjs";
import { sentryDsnSchema } from "@/lib/env";
import { sentryOptions } from "@/lib/sentry";

// Skip init when no DSN is configured (e.g. local dev) to avoid SDK warnings.
const parsed = sentryDsnSchema.safeParse(process.env.NEXT_PUBLIC_SENTRY_DSN);
if (parsed.success) {
  Sentry.init(sentryOptions(parsed.data));
}

// Without this, client-side navigations produce no transactions, so errors
// thrown after a soft navigation are never captured.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
