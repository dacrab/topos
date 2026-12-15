import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appUrl, rootDomainWithoutPort, supportEmail } from "@/lib/config";
import {
  clerkWebhookEnv,
  databaseEnv,
  emailEnv,
  polarAccessEnv,
  polarProductsEnv,
  polarWebhookEnv,
  r2Env,
} from "@/lib/env";

const KEYS = [
  "DATABASE_URL",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_PUBLIC_URL",
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "POLAR_ACCESS_TOKEN",
  "POLAR_WEBHOOK_SECRET",
  "POLAR_PRODUCT_ID_PRO",
  "POLAR_PRODUCT_ID_ENTERPRISE",
  "CLERK_WEBHOOK_SECRET",
  "NEXT_PUBLIC_ROOT_DOMAIN",
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_SUPPORT_EMAIL",
] as const;

let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));
  for (const key of KEYS) delete process.env[key];
});

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("databaseEnv", () => {
  it("accepts a PostgreSQL URL", () => {
    process.env["DATABASE_URL"] = "postgresql://user:pass@host:5432/db";
    expect(databaseEnv().DATABASE_URL).toBe("postgresql://user:pass@host:5432/db");
  });

  it("rejects missing, malformed, and non-PostgreSQL URLs", () => {
    expect(() => databaseEnv()).toThrow("DATABASE_URL is required");

    process.env["DATABASE_URL"] = "not-a-url";
    expect(() => databaseEnv()).toThrow("must be a valid URL");

    process.env["DATABASE_URL"] = "https://example.com";
    expect(() => databaseEnv()).toThrow("must be a PostgreSQL URL");

    process.env["DATABASE_URL"] = "mysql://user:pass@host/db";
    expect(() => databaseEnv()).toThrow("must be a PostgreSQL URL");
  });
});

describe("r2Env", () => {
  it("requires every R2 setting and a valid public URL", () => {
    expect(() => r2Env()).toThrow("R2_ACCOUNT_ID is required");

    process.env["R2_ACCOUNT_ID"] = "account";
    process.env["R2_ACCESS_KEY_ID"] = "access";
    process.env["R2_SECRET_ACCESS_KEY"] = "secret";
    process.env["R2_BUCKET_NAME"] = "bucket";
    process.env["R2_PUBLIC_URL"] = "not-a-url";
    expect(() => r2Env()).toThrow("R2_PUBLIC_URL must be a valid URL");

    process.env["R2_PUBLIC_URL"] = "https://cdn.example.com";
    expect(r2Env()).toEqual({
      R2_ACCOUNT_ID: "account",
      R2_ACCESS_KEY_ID: "access",
      R2_SECRET_ACCESS_KEY: "secret",
      R2_BUCKET_NAME: "bucket",
      R2_PUBLIC_URL: "https://cdn.example.com",
    });
  });
});

describe("optional service env", () => {
  it("allows unset email settings but defaults the sender", () => {
    expect(emailEnv()).toEqual({
      RESEND_API_KEY: undefined,
      EMAIL_FROM: "Topos <onboarding@resend.dev>",
    });
  });

  it("rejects empty values when a variable is present", () => {
    process.env["RESEND_API_KEY"] = "";
    expect(() => emailEnv()).toThrow("RESEND_API_KEY must not be empty");

    process.env["POLAR_WEBHOOK_SECRET"] = "";
    expect(() => polarWebhookEnv()).toThrow("POLAR_WEBHOOK_SECRET must not be empty");

    process.env["CLERK_WEBHOOK_SECRET"] = "";
    expect(() => clerkWebhookEnv()).toThrow("CLERK_WEBHOOK_SECRET must not be empty");

    process.env["POLAR_PRODUCT_ID_PRO"] = "";
    expect(() => polarProductsEnv()).toThrow("POLAR_PRODUCT_ID_PRO must not be empty");
  });

  it("accepts configured values", () => {
    process.env["RESEND_API_KEY"] = "re_key";
    process.env["EMAIL_FROM"] = "Topos <hello@example.com>";
    expect(emailEnv()).toEqual({
      RESEND_API_KEY: "re_key",
      EMAIL_FROM: "Topos <hello@example.com>",
    });

    process.env["POLAR_WEBHOOK_SECRET"] = "whsec";
    expect(polarWebhookEnv().POLAR_WEBHOOK_SECRET).toBe("whsec");

    process.env["POLAR_PRODUCT_ID_PRO"] = "pro-product";
    expect(polarProductsEnv().POLAR_PRODUCT_ID_PRO).toBe("pro-product");

    process.env["CLERK_WEBHOOK_SECRET"] = "whsec_clerk";
    expect(clerkWebhookEnv().CLERK_WEBHOOK_SECRET).toBe("whsec_clerk");
  });
});

describe("polarAccessEnv", () => {
  it("requires an access token", () => {
    expect(() => polarAccessEnv()).toThrow("POLAR_ACCESS_TOKEN is required");
    process.env["POLAR_ACCESS_TOKEN"] = "polar_token";
    expect(polarAccessEnv().POLAR_ACCESS_TOKEN).toBe("polar_token");
  });
});

describe("public app config", () => {
  it("uses defaults when unset", () => {
    expect(rootDomainWithoutPort()).toBe("localhost");
    expect(appUrl()).toBe("https://localhost");
    expect(supportEmail()).toBe("support@example.com");
  });

  it("normalizes and validates configured values", () => {
    process.env["NEXT_PUBLIC_ROOT_DOMAIN"] = "Example.COM:3000";
    expect(rootDomainWithoutPort()).toBe("Example.COM");

    process.env["NEXT_PUBLIC_APP_URL"] = "https://app.example.com";
    expect(appUrl()).toBe("https://app.example.com");

    process.env["NEXT_PUBLIC_SUPPORT_EMAIL"] = "help@example.com";
    expect(supportEmail()).toBe("help@example.com");
  });

  it("rejects malformed public values", () => {
    process.env["NEXT_PUBLIC_ROOT_DOMAIN"] = "https://bad.domain";
    expect(() => rootDomainWithoutPort()).toThrow("NEXT_PUBLIC_ROOT_DOMAIN must be a hostname");

    delete process.env["NEXT_PUBLIC_ROOT_DOMAIN"];
    process.env["NEXT_PUBLIC_APP_URL"] = "not-a-url";
    expect(() => appUrl()).toThrow("NEXT_PUBLIC_APP_URL must be a valid URL");

    process.env["NEXT_PUBLIC_APP_URL"] = "ftp://example.com";
    expect(() => appUrl()).toThrow("NEXT_PUBLIC_APP_URL must be an http(s) URL");

    process.env["NEXT_PUBLIC_SUPPORT_EMAIL"] = "not-an-email";
    expect(() => supportEmail()).toThrow("NEXT_PUBLIC_SUPPORT_EMAIL must be a valid email");
  });
});
