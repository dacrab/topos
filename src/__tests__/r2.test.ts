import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const aws = vi.hoisted(() => ({ fetch: vi.fn() }));

vi.mock("aws4fetch", () => ({
  AwsClient: class {
    fetch(...args: unknown[]) {
      return aws.fetch(...args);
    }
  },
}));

const ENV_KEYS = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_PUBLIC_URL",
] as const;
let saved: Record<string, string | undefined>;

function setEnv() {
  process.env["R2_ACCOUNT_ID"] = "acct";
  process.env["R2_ACCESS_KEY_ID"] = "access";
  process.env["R2_SECRET_ACCESS_KEY"] = "secret";
  process.env["R2_BUCKET_NAME"] = "bucket";
  process.env["R2_PUBLIC_URL"] = "https://cdn.example.com/";
}

async function loadR2() {
  vi.resetModules();
  return import("@/lib/r2");
}

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  for (const key of ENV_KEYS) delete process.env[key];
  aws.fetch.mockReset();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  vi.restoreAllMocks();
});

describe("storageKey", () => {
  it("sanitizes filenames and scopes keys by tenant and folder", async () => {
    vi.spyOn(Date, "now").mockReturnValue(1234);
    const { storageKey } = await loadR2();

    expect(storageKey("tenant-1", "logo", "my logo/../evil.png")).toBe(
      "tenant-1/logo/1234-my_logo_.._evil.png",
    );
  });
});

describe("uploadToR2", () => {
  it("uploads the object and returns its public URL", async () => {
    setEnv();
    aws.fetch.mockResolvedValue({ ok: true, status: 200 });
    const { uploadToR2 } = await loadR2();

    const url = await uploadToR2("tenant-1/logo/1-file.png", new Uint8Array([1, 2]), "image/png");

    expect(url).toBe("https://cdn.example.com/tenant-1/logo/1-file.png");
    expect(aws.fetch).toHaveBeenCalledWith(
      "https://acct.r2.cloudflarestorage.com/bucket/tenant-1/logo/1-file.png",
      expect.objectContaining({
        method: "PUT",
        headers: { "Content-Type": "image/png" },
        body: expect.any(Uint8Array),
      }),
    );
  });

  it("retries transient failures and fails fast on client errors", async () => {
    setEnv();
    aws.fetch
      .mockResolvedValueOnce({ ok: false, status: 500, text: async () => "oops" })
      .mockResolvedValueOnce({ ok: false, status: 429, text: async () => "slow down" })
      .mockResolvedValueOnce({ ok: true, status: 200 });
    const { uploadToR2 } = await loadR2();

    await expect(uploadToR2("key", new Uint8Array([1]), "text/plain")).resolves.toBe(
      "https://cdn.example.com/key",
    );
    expect(aws.fetch).toHaveBeenCalledTimes(3);

    aws.fetch.mockReset();
    aws.fetch.mockResolvedValue({ ok: false, status: 400, text: async () => "bad request" });
    await expect(uploadToR2("key", new Uint8Array([1]), "text/plain")).rejects.toThrow(
      "R2 upload failed (HTTP 400: bad request)",
    );
    expect(aws.fetch).toHaveBeenCalledTimes(1);
  });

  it("reports missing configuration", async () => {
    const { uploadToR2 } = await loadR2();
    await expect(uploadToR2("key", new Uint8Array([1]), "text/plain")).rejects.toThrow(
      "R2_ACCOUNT_ID is required",
    );
    expect(aws.fetch).not.toHaveBeenCalled();
  });
});

describe("deleteObjectByUrl", () => {
  it("deletes objects that live under the public base URL", async () => {
    setEnv();
    aws.fetch.mockResolvedValue({ ok: true, status: 204 });
    const { deleteObjectByUrl } = await loadR2();

    await deleteObjectByUrl("https://cdn.example.com/tenant/listing/1-a.png");
    expect(aws.fetch).toHaveBeenCalledWith(
      "https://acct.r2.cloudflarestorage.com/bucket/tenant/listing/1-a.png",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("treats 404 as already deleted", async () => {
    setEnv();
    aws.fetch.mockResolvedValue({ ok: false, status: 404 });
    const { deleteObjectByUrl } = await loadR2();
    await expect(deleteObjectByUrl("https://cdn.example.com/x.png")).resolves.toBeUndefined();
  });

  it("surfaces real failures", async () => {
    setEnv();
    aws.fetch.mockResolvedValue({ ok: false, status: 500 });
    const { deleteObjectByUrl } = await loadR2();
    await expect(deleteObjectByUrl("https://cdn.example.com/x.png")).rejects.toThrow(
      "R2 delete failed (HTTP 500)",
    );
  });

  it("ignores URLs outside the bucket", async () => {
    setEnv();
    const { deleteObjectByUrl } = await loadR2();
    await deleteObjectByUrl("https://elsewhere.example.com/x.png");
    expect(aws.fetch).not.toHaveBeenCalled();
  });
});
