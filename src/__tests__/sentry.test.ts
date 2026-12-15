import { afterEach, describe, expect, it } from "vitest";
import { sentryOptions } from "@/lib/sentry";

const savedVercelEnv = process.env["VERCEL_ENV"];

afterEach(() => {
  if (savedVercelEnv === undefined) delete process.env["VERCEL_ENV"];
  else process.env["VERCEL_ENV"] = savedVercelEnv;
});

describe("sentryOptions", () => {
  it("shares tuning and prefers the Vercel environment", () => {
    process.env["VERCEL_ENV"] = "preview";
    expect(sentryOptions("https://key@sentry.example/1")).toEqual({
      dsn: "https://key@sentry.example/1",
      environment: "preview",
      tracesSampleRate: 0.1,
      debug: false,
    });

    delete process.env["VERCEL_ENV"];
    expect(sentryOptions("https://key@sentry.example/1").environment).toBe(
      process.env.NODE_ENV ?? "development",
    );
  });
});
