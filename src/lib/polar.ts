import { z } from "zod";
import { polarAccessEnv } from "./env";

const POLAR_BASE = "https://api.polar.sh/v1";

let _polarHeaders: Record<string, string> | null = null;
function polarHeaders(): Record<string, string> {
  if (!_polarHeaders) {
    _polarHeaders = {
      Authorization: `Bearer ${polarAccessEnv().POLAR_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    };
  }
  return _polarHeaders;
}

const polarErrorSchema = z.object({
  detail: z.array(z.object({ msg: z.string() })).optional(),
  error: z.string().optional(),
});

async function polarPost(path: string, body: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${POLAR_BASE}${path}`, {
    method: "POST",
    headers: polarHeaders(),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = polarErrorSchema.safeParse(data);
    const err = parsed.success ? parsed.data : {};
    throw new Error(err.detail?.[0]?.msg || err.error || `Polar API error (${res.status})`);
  }
  if (data === null) throw new Error("Polar API returned an invalid response");
  return data;
}

const checkoutSchema = z.object({ url: z.string().url() });

export async function createCheckout(args: {
  productId: string;
  email?: string;
  tenantId: string;
  planId: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<{ url: string }> {
  const checkout = checkoutSchema.parse(
    await polarPost("/checkouts/", {
      products: [args.productId],
      ...(args.email ? { customer_email: args.email } : {}),
      customer_metadata: { tenant_id: args.tenantId, plan_id: args.planId },
      success_url: args.successUrl,
      cancel_url: args.cancelUrl,
    }),
  );
  return checkout;
}

export function getPortalUrl(customerId: string): string {
  return `https://polar.sh/customers/${encodeURIComponent(customerId)}/portal`;
}
