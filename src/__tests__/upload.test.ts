import { afterEach, describe, expect, it, vi } from "vitest";
import { MAX_FILE_SIZE } from "@/lib/config";
import { uploadFile, validateImage } from "@/lib/upload";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("validateImage", () => {
  it("rejects non-images and oversized files", () => {
    expect(validateImage(new File(["x"], "a.txt", { type: "text/plain" }))).toBe("imageTypeError");
    expect(validateImage(new File(["<svg/>"], "a.svg", { type: "image/svg+xml" }))).toBe(
      "imageTypeError",
    );

    const oversized = new File([new Uint8Array(MAX_FILE_SIZE + 1)], "big.png", {
      type: "image/png",
    });
    expect(validateImage(oversized)).toBe("imageSizeError");

    expect(validateImage(new File(["x"], "ok.png", { type: "image/png" }))).toBeNull();
  });
});

describe("uploadFile", () => {
  it("uploads a file and returns its URL", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(input).toBe("/api/upload");
      expect(init?.method).toBe("POST");
      const body = init?.body;
      expect(body).toBeInstanceOf(FormData);
      expect((body as FormData).get("type")).toBe("listing");
      return new Response(JSON.stringify({ url: "https://cdn.example.com/file.png" }), {
        status: 200,
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const file = new File(["x"], "file.png", { type: "image/png" });
    await expect(uploadFile(file, "listing")).resolves.toBe("https://cdn.example.com/file.png");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("throws the server error message on failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "File too large" }), { status: 400 })),
    );
    const file = new File(["x"], "file.png", { type: "image/png" });
    await expect(uploadFile(file, "listing")).rejects.toThrow("File too large");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({}), { status: 200 })),
    );
    await expect(uploadFile(file, "listing")).rejects.toThrow("Upload failed");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>error</html>", { status: 502 })),
    );
    await expect(uploadFile(file, "listing")).rejects.toThrow("Upload failed");
  });
});
