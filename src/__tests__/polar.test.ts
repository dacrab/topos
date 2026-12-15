import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const savedToken = process.env["POLAR_ACCESS_TOKEN"];

beforeEach(() => {
  delete process.env["POLAR_ACCESS_TOKEN"];
  vi.resetModules();
  vi.unstubAllGlobals();
});

afterEach(() => {
  if (savedToken === undefined) delete process.env["POLAR_ACCESS_TOKEN"];
  else process.env["POLAR_ACCESS_TOKEN"] = savedToken;
  vi.unstubAllGlobals();
});

const checkoutArgs = {
  productId: "prod_pro",
  email: "customer@example.com",
  tenantId: "tenant-a",
  planId: "pro",
  successUrl: "https://app.example.com/settings/billing?success=true",
  cancelUrl: "https://app.example.com/settings/billing?canceled=true",
};

describe("polar", () => {
  it("requires an access token", async () => {
    const { createCheckout } = await import("@/lib/polar");
    await expect(createCheckout(checkoutArgs)).rejects.toThrow("POLAR_ACCESS_TOKEN is required");
  });

  it("creates a checkout with tenant metadata and returns its URL", async () => {
    process.env["POLAR_ACCESS_TOKEN"] = "polar_token";
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ url: "https://polar.sh/checkout/1" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { createCheckout } = await import("@/lib/polar");

    await expect(createCheckout(checkoutArgs)).resolves.toEqual({
      url: "https://polar.sh/checkout/1",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.polar.sh/v1/checkouts/",
      expect.objectContaining({
        method: "POST",
        headers: {
          Authorization: "Bearer polar_token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          products: ["prod_pro"],
          customer_email: "customer@example.com",
          customer_metadata: { tenant_id: "tenant-a", plan_id: "pro" },
          success_url: checkoutArgs.successUrl,
          cancel_url: checkoutArgs.cancelUrl,
        }),
      }),
    );
  });

  it("omits customer_email when no email is provided", async () => {
    process.env["POLAR_ACCESS_TOKEN"] = "polar_token";
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ url: "https://polar.sh/checkout/2" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { createCheckout } = await import("@/lib/polar");

    await createCheckout({
      productId: "prod_pro",
      tenantId: "tenant-a",
      planId: "pro",
      successUrl: checkoutArgs.successUrl,
      cancelUrl: checkoutArgs.cancelUrl,
    });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(init.body as string) as Record<string, unknown>;
    expect(body["customer_email"]).toBeUndefined();
  });

  it("surfaces Polar API errors", async () => {
    process.env["POLAR_ACCESS_TOKEN"] = "polar_token";
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ detail: [{ msg: "bad product" }] }), { status: 400 }),
      ),
    );
    const { createCheckout } = await import("@/lib/polar");
    await expect(createCheckout(checkoutArgs)).rejects.toThrow("bad product");

    vi.resetModules();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 })),
    );
    const polar = await import("@/lib/polar");
    await expect(polar.createCheckout(checkoutArgs)).rejects.toThrow("unauthorized");
  });

  it("builds the customer portal URL", async () => {
    const { getPortalUrl } = await import("@/lib/polar");
    expect(getPortalUrl("cust_1")).toBe("https://polar.sh/customers/cust_1/portal");
  });
});
