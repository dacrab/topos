import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { dispatchWebhook } from "@/lib/webhook";

type QueryInfo = {
  sql: string;
  params: unknown[];
};

const state = vi.hoisted(() => ({
  conditions: [] as QueryInfo[],
  hooks: [] as unknown[],
  captureException: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: (...args: unknown[]) => state.captureException(...args),
}));

vi.mock("@/lib/db", async () => {
  const { PgDialect } = await import("drizzle-orm/pg-core");
  const dialect = new PgDialect();
  return {
    db: {
      select: () => ({
        from: () => ({
          where: (condition: unknown) => {
            const compiled = dialect.sqlToQuery(condition as never);
            state.conditions.push({
              sql: compiled.sql,
              params: compiled.params as unknown[],
            });
            return Promise.resolve(state.hooks);
          },
        }),
      }),
    },
  };
});

beforeEach(() => {
  state.conditions = [];
  state.hooks = [];
  state.captureException.mockReset();
  vi.unstubAllGlobals();
});

describe("dispatchWebhook", () => {
  it("signs and posts only active hooks subscribed to the event", async () => {
    state.hooks = [
      {
        id: "hook-1",
        url: "https://hooks.example/a",
        events: ["contact.created"],
        secret: "secret-1",
        active: true,
      },
      {
        id: "hook-2",
        url: "https://hooks.example/inactive",
        events: ["contact.created"],
        secret: "secret-2",
        active: false,
      },
      {
        id: "hook-3",
        url: "https://hooks.example/other",
        events: ["deal.created"],
        secret: "secret-3",
        active: true,
      },
    ];
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await dispatchWebhook("tenant-a", "contact.created", { contactId: "c1" });

    expect(state.conditions[0]?.sql).toContain('"webhook"."tenantId"');
    expect(state.conditions[0]?.params).toEqual(["tenant-a"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://hooks.example/a");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
    const body = init.body as string;
    const expected = createHmac("sha256", "secret-1").update(body).digest("hex");
    expect(headers["X-Webhook-Signature"]).toBe(expected);
    expect(JSON.parse(body)).toEqual({
      event: "contact.created",
      data: { contactId: "c1" },
      timestamp: expect.any(Number),
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("captures non-ok responses without throwing", async () => {
    state.hooks = [
      {
        id: "hook-1",
        url: "https://hooks.example/a",
        events: ["deal.created"],
        secret: "secret-1",
        active: true,
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("down", { status: 503 })),
    );

    await expect(dispatchWebhook("tenant-a", "deal.created", {})).resolves.toBeUndefined();
    expect(state.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Webhook responded with 503" }),
      expect.objectContaining({
        extra: { webhookUrl: "https://hooks.example/a", event: "deal.created" },
      }),
    );
  });

  it("captures network failures without throwing", async () => {
    state.hooks = [
      {
        id: "hook-1",
        url: "https://hooks.example/a",
        events: ["deal.created"],
        secret: "secret-1",
        active: true,
      },
    ];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );

    await expect(dispatchWebhook("tenant-a", "deal.created", {})).resolves.toBeUndefined();
    expect(state.captureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({
        extra: { webhookUrl: "https://hooks.example/a", event: "deal.created" },
      }),
    );
  });

  it("does not query or fetch for a tenant with no hooks", async () => {
    state.hooks = [];
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await dispatchWebhook("tenant-a", "contact.created", {});
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
