import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["POLAR_PRODUCT_ID_PRO"] = "prod_pro";
  process.env["POLAR_PRODUCT_ID_ENTERPRISE"] = "prod_enterprise";
});

import { POST } from "@/app/api/billing/webhook/route";
import { tenant } from "@/db/schema";
import { compileSql } from "./sql";

type Update = {
  table: unknown;
  values: Record<string, unknown>;
  sql: string;
  params: unknown[];
};

const state = vi.hoisted(() => ({
  verify: vi.fn(),
  verifySecret: undefined as string | undefined,
  updates: [] as Update[],
}));

vi.mock("standardwebhooks", () => ({
  Webhook: class {
    constructor(secret: string) {
      state.verifySecret = secret;
    }
    verify(payload: string, headers: unknown) {
      return state.verify(payload, headers);
    }
  },
}));

vi.mock("@/lib/db", () => {
  return {
    db: {
      update: (table: unknown) => ({
        set: (values: Record<string, unknown>) => ({
          where: (condition: unknown) => {
            state.updates.push({ table, values, ...compileSql(condition) });
            return Promise.resolve();
          },
        }),
      }),
    },
  };
});

const savedSecret = process.env["POLAR_WEBHOOK_SECRET"];

function request(payload: unknown) {
  return new Request("http://localhost:3000/api/billing/webhook", {
    method: "POST",
    headers: {
      "webhook-id": "msg_1",
      "webhook-timestamp": "1234567890",
      "webhook-signature": "v1,abc",
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

beforeEach(() => {
  process.env["POLAR_WEBHOOK_SECRET"] = "whsec_test";
  state.verify.mockReset().mockReturnValue({ type: "unknown.event" });
  state.verifySecret = undefined;
  state.updates = [];
});

afterEach(() => {
  if (savedSecret === undefined) delete process.env["POLAR_WEBHOOK_SECRET"];
  else process.env["POLAR_WEBHOOK_SECRET"] = savedSecret;
});

describe("POST /api/billing/webhook", () => {
  it("returns 500 when the webhook secret is not configured", async () => {
    delete process.env["POLAR_WEBHOOK_SECRET"];
    const res = await POST(request({ type: "unknown.event" }));
    expect(res.status).toBe(500);
    expect(state.verify).not.toHaveBeenCalled();
  });

  it("rejects invalid signatures", async () => {
    state.verify.mockImplementation(() => {
      throw new Error("bad signature");
    });
    const res = await POST(request({ type: "unknown.event" }));
    expect(res.status).toBe(400);
    expect(state.verifySecret).toBe("whsec_test");
  });

  it("rejects malformed payloads and acknowledges unknown events", async () => {
    state.verify.mockReturnValue("not-an-object");
    expect((await POST(request({}))).status).toBe(400);

    state.verify.mockReturnValue({ type: "unknown.event" });
    expect((await POST(request({ type: "unknown.event" }))).status).toBe(200);
    expect(state.updates).toEqual([]);
  });

  it("updates the tenant referenced by signed checkout metadata", async () => {
    state.verify.mockReturnValue({
      type: "checkout.updated",
      data: {
        status: "succeeded",
        customer_metadata: { tenant_id: "tenant-a", plan_id: "pro" },
        subscription_id: "sub_1",
        customer_id: "cust_1",
        current_period_end: "2026-01-01T00:00:00.000Z",
      },
    });

    const res = await POST(request({}));
    expect(res.status).toBe(200);
    expect(state.updates).toHaveLength(1);

    const update = state.updates[0];
    expect(update?.table).toBe(tenant);
    expect(update?.sql).toContain('"tenant"."id"');
    expect(update?.params).toEqual(["tenant-a"]);
    expect(update?.values).toMatchObject({
      plan: "pro",
      status: "active",
      polarSubscriptionId: "sub_1",
      polarCustomerId: "cust_1",
    });
    expect(update?.values["currentPeriodEnd"]).toEqual(new Date("2026-01-01T00:00:00.000Z"));
  });

  it("ignores unfinished checkouts and metadata without a tenant", async () => {
    state.verify.mockReturnValue({
      type: "checkout.updated",
      data: { status: "pending", customer_metadata: { tenant_id: "tenant-a" } },
    });
    expect((await POST(request({}))).status).toBe(200);

    state.verify.mockReturnValue({
      type: "checkout.updated",
      data: { status: "succeeded", customer_metadata: {} },
    });
    expect((await POST(request({}))).status).toBe(200);
    expect(state.updates).toEqual([]);
  });

  it("maps subscription.active products to plans for that tenant", async () => {
    state.verify.mockReturnValue({
      type: "subscription.active",
      data: {
        status: "active",
        product_id: "prod_enterprise",
        customer_metadata: { tenant_id: "tenant-b" },
        customer_id: "cust_b",
        current_period_end: "2026-02-01T00:00:00.000Z",
      },
    });

    const res = await POST(request({}));
    expect(res.status).toBe(200);
    expect(state.updates[0]?.params).toEqual(["tenant-b"]);
    expect(state.updates[0]?.values).toMatchObject({
      plan: "enterprise",
      status: "active",
      polarCustomerId: "cust_b",
    });
  });

  it("keeps the current plan when an active subscription has an unknown product", async () => {
    state.verify.mockReturnValue({
      type: "subscription.updated",
      data: {
        status: "active",
        product_id: "prod_unknown",
        subscription_id: "sub_9",
        customer_metadata: { tenant_id: "tenant-d" },
        customer_id: "cust_d",
      },
    });

    const res = await POST(request({}));
    expect(res.status).toBe(200);
    expect(state.updates[0]?.values).not.toHaveProperty("plan");
    expect(state.updates[0]?.values).toMatchObject({
      status: "active",
      polarSubscriptionId: "sub_9",
    });
  });

  it("downgrades a canceled subscription for that tenant only", async () => {
    state.verify.mockReturnValue({
      type: "subscription.canceled",
      data: { customer_metadata: { tenant_id: "tenant-c" } },
    });

    const res = await POST(request({}));
    expect(res.status).toBe(200);
    expect(state.updates[0]?.sql).toContain('"tenant"."id"');
    expect(state.updates[0]?.params).toEqual(["tenant-c"]);
    expect(state.updates[0]?.values).toEqual({
      plan: "free",
      status: "canceled",
      polarSubscriptionId: null,
      currentPeriodEnd: null,
    });
  });
});
