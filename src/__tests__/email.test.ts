import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "@/lib/email";

const captureException = vi.hoisted(() => vi.fn());

vi.mock("@sentry/nextjs", () => ({
  captureException: (...args: unknown[]) => captureException(...args),
}));

const saved = {
  apiKey: process.env["RESEND_API_KEY"],
  from: process.env["EMAIL_FROM"],
};

beforeEach(() => {
  delete process.env["RESEND_API_KEY"];
  delete process.env["EMAIL_FROM"];
  captureException.mockReset();
  vi.unstubAllGlobals();
});

afterEach(() => {
  if (saved.apiKey === undefined) delete process.env["RESEND_API_KEY"];
  else process.env["RESEND_API_KEY"] = saved.apiKey;
  if (saved.from === undefined) delete process.env["EMAIL_FROM"];
  else process.env["EMAIL_FROM"] = saved.from;
  vi.unstubAllGlobals();
});

describe("sendEmail", () => {
  it("no-ops when Resend is not configured", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await sendEmail({ to: "a@example.com", subject: "Hi", html: "<p>Hi</p>" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the message with the configured sender and API key", async () => {
    process.env["RESEND_API_KEY"] = "re_key";
    process.env["EMAIL_FROM"] = "Topos <hello@example.com>";
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await sendEmail({ to: "a@example.com", subject: "Hi", html: "<p>Hi</p>" });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        headers: {
          Authorization: "Bearer re_key",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Topos <hello@example.com>",
          to: "a@example.com",
          subject: "Hi",
          html: "<p>Hi</p>",
        }),
      }),
    );
  });

  it("captures failures without throwing", async () => {
    process.env["RESEND_API_KEY"] = "re_key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("rate limited", { status: 429 })),
    );

    await expect(
      sendEmail({ to: "a@example.com", subject: "Hi", html: "<p>Hi</p>" }),
    ).resolves.toBeUndefined();
    expect(captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("429") }),
      expect.objectContaining({ extra: { scope: "email", subject: "Hi" } }),
    );
  });
});
