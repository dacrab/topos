import { initSentry } from "./src/lib/sentry";

initSentry(process.env["SENTRY_DSN"]);
