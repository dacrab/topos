import * as Sentry from "@sentry/nextjs";
import { sentryDsnSchema } from "./src/lib/env";
import { sentryOptions } from "./src/lib/sentry";

// Skip init when no DSN is configured (e.g. local dev) to avoid SDK warnings.
const parsed = sentryDsnSchema.safeParse(process.env["SENTRY_DSN"]);
if (parsed.success) {
  Sentry.init(sentryOptions(parsed.data));
}
