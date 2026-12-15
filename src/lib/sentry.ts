export function sentryOptions(dsn: string) {
  return {
    dsn,
    environment: process.env["VERCEL_ENV"] || process.env.NODE_ENV || "development",
    tracesSampleRate: 0.1,
    debug: false,
  };
}
