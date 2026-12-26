import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/action-wrapper";
import { appUrl } from "@/lib/config";
import { PLANS } from "@/lib/plans";
import { createCheckout } from "@/lib/polar";

const checkoutSchema = z.object({
  planId: z.string().min(1),
});

export async function POST(req: Request) {
  const ctx = await getAuthenticatedTenant();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const { planId } = parsed.data;
  const plan = PLANS.find((candidate) => candidate.id === planId);
  if (!plan) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }
  if (!plan.productId) {
    return NextResponse.json(
      {
        error:
          plan.id === "free"
            ? "Free plan cannot be purchased"
            : "Plan is not configured for checkout",
      },
      { status: 400 },
    );
  }

  const checkout = await createCheckout({
    productId: plan.productId,
    tenantId: ctx.tenantId,
    planId,
    successUrl: `${appUrl()}/settings/billing?success=true`,
    cancelUrl: `${appUrl()}/settings/billing?canceled=true`,
  });

  return NextResponse.json({ url: checkout.url });
}
