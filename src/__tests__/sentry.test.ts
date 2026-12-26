import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({ init: vi.fn() }));

vi.mock("@sentry/nextjs", () => ({ init: sentry.init }));

import { initSentry } from "@/lib/sentry";

const savedVercelEnv = process.env["VERCEL_ENV"];

beforeEach(() => {
  sentry.init.mockReset();
});

afterEach(() => {
  if (savedVercelEnv === undefined) delete process.env["VERCEL_ENV"];
  else process.env["VERCEL_ENV"] = savedVercelEnv;
});

describe("initSentry", () => {
  it("initialises with tuning and prefers the Vercel environment", () => {
    process.env["VERCEL_ENV"] = "preview";
    initSentry("https://key@sentry.example/1");
    expect(sentry.init).toHaveBeenCalledWith({
      dsn: "https://key@sentry.example/1",
      environment: "preview",
      tracesSampleRate: 0.1,
    });
  });

  it("falls back to NODE_ENV", () => {
    delete process.env["VERCEL_ENV"];
    initSentry("https://key@sentry.example/1");
    expect(sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({ environment: process.env.NODE_ENV ?? "development" }),
    );
  });

  it("skips init when the DSN is missing or invalid", () => {
    initSentry(undefined);
    initSentry("");
    initSentry("not-a-url");
    expect(sentry.init).not.toHaveBeenCalled();
  });

  it("warns in production when no DSN is configured", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("NODE_ENV", "production");

    initSentry(undefined);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("No valid DSN"));

    vi.unstubAllEnvs();
    warn.mockRestore();
  });

  it("stays quiet outside production", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("NODE_ENV", "development");

    initSentry(undefined);
    expect(warn).not.toHaveBeenCalled();

    vi.unstubAllEnvs();
    warn.mockRestore();
  });
});
