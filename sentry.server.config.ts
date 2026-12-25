import { initSentry } from "./src/lib/init-sentry";

initSentry(process.env["SENTRY_DSN"]);
