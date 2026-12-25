import * as Sentry from "@sentry/nextjs";
import { initSentry } from "@/lib/init-sentry";

initSentry(process.env.NEXT_PUBLIC_SENTRY_DSN);

// Without this, client-side navigations produce no transactions, so errors
// thrown after a soft navigation are never captured.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
