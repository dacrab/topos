import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { Webhook } from "standardwebhooks";
import { z } from "zod";
import { tenant } from "@/db/schema";
import { db } from "@/lib/db";
import { polarWebhookEnv } from "@/lib/env";
import { getPlan, PLANS } from "@/lib/plans";

const customerMetadataSchema = z.record(z.string(), z.string()).optional();

const checkoutDataSchema = z.object({
  status: z.string().optional(),
  customer_metadata: customerMetadataSchema,
  subscription_id: z.string().nullish(),
  customer_id: z.string().nullish(),
  current_period_end: z.string().nullish(),
});

const subscriptionDataSchema = z.object({
  status: z.string().optional(),
  product_id: z.string().optional(),
  subscription_id: z.string().nullish(),
  current_period_end: z.string().optional(),
  customer_id: z.string().nullish(),
  customer_metadata: customerMetadataSchema,
});

const polarEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("checkout.created"), data: checkoutDataSchema }),
  z.object({ type: z.literal("checkout.updated"), data: checkoutDataSchema }),
  z.object({ type: z.literal("subscription.active"), data: subscriptionDataSchema }),
  z.object({ type: z.literal("subscription.updated"), data: subscriptionDataSchema }),
  z.object({ type: z.literal("subscription.canceled"), data: subscriptionDataSchema }),
]);

type CheckoutEventData = z.infer<typeof checkoutDataSchema>;
type SubscriptionEventData = z.infer<typeof subscriptionDataSchema>;

const handledEventTypes = new Set<string>(polarEventSchema.options.map((o) => o.shape.type.value));

function extractTenantId(eventData: SubscriptionEventData): string | null {
  return eventData.customer_metadata?.["tenant_id"] ?? null;
}

async function handleCheckoutEvent(eventData: CheckoutEventData) {
  if (eventData.status !== "succeeded") return;
  const meta = eventData.customer_metadata ?? {};
  const tenantId = meta["tenant_id"];
  const planId = meta["plan_id"];
  if (!tenantId) return;

  const plan = planId ? getPlan(planId) : undefined;
  const periodEnd = eventData.current_period_end;

  await db
    .update(tenant)
    .set({
      plan: plan?.id ?? "free",
      status: "active",
      polarSubscriptionId: eventData.subscription_id ?? "",
      polarCustomerId: eventData.customer_id ?? "",
      currentPeriodEnd: periodEnd ? new Date(periodEnd) : undefined,
    })
    .where(eq(tenant.id, tenantId));
}

async function handleSubscriptionActive(eventData: SubscriptionEventData) {
  const tenantId = extractTenantId(eventData);
  if (!tenantId) return;

  const productId = eventData.product_id;
  const matched = productId ? PLANS.find((p) => p.productId === productId) : undefined;
  const periodEnd = eventData.current_period_end;
  await db
    .update(tenant)
    .set({
      status: eventData.status || "active",
      ...(matched && { plan: matched.id }),
      polarSubscriptionId: eventData.subscription_id ?? undefined,
      polarCustomerId: eventData.customer_id ?? "",
      currentPeriodEnd: periodEnd ? new Date(periodEnd) : undefined,
    })
    .where(eq(tenant.id, tenantId));
}

async function handleSubscriptionCanceled(eventData: SubscriptionEventData) {
  const tenantId = extractTenantId(eventData);
  if (!tenantId) return;

  await db
    .update(tenant)
    .set({
      plan: "free",
      status: "canceled",
      polarSubscriptionId: null,
      currentPeriodEnd: null,
    })
    .where(eq(tenant.id, tenantId));
}

export async function POST(req: Request) {
  let secret: string | undefined;
  try {
    secret = polarWebhookEnv().POLAR_WEBHOOK_SECRET;
  } catch {
    return NextResponse.json({ error: "Service not configured" }, { status: 500 });
  }
  if (!secret) {
    return NextResponse.json({ error: "Service not configured" }, { status: 500 });
  }

  const body = await req.text();
  let payload: unknown;
  try {
    payload = new Webhook(secret).verify(body, {
      "webhook-id": req.headers.get("webhook-id") ?? "",
      "webhook-timestamp": req.headers.get("webhook-timestamp") ?? "",
      "webhook-signature": req.headers.get("webhook-signature") ?? "",
    });
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const envelope = z.object({ type: z.string() }).safeParse(payload);
  if (!envelope.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  if (!handledEventTypes.has(envelope.data.type)) {
    return NextResponse.json({ received: true });
  }

  const parsed = polarEventSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  switch (parsed.data.type) {
    case "checkout.created":
    case "checkout.updated": {
      await handleCheckoutEvent(parsed.data.data);
      break;
    }
    case "subscription.active":
    case "subscription.updated": {
      await handleSubscriptionActive(parsed.data.data);
      break;
    }
    case "subscription.canceled": {
      await handleSubscriptionCanceled(parsed.data.data);
      break;
    }
  }

  return NextResponse.json({ received: true });
}
