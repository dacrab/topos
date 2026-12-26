import * as Sentry from "@sentry/nextjs";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { contact, listing, teamMember, user } from "@/db/schema";
import { logActivity, logAudit } from "@/lib/activity";
import { appUrl, rootDomainWithoutPort } from "@/lib/config";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { newLeadAlert } from "@/lib/email-templates";
import { getTenant } from "@/lib/getTenant";
import { parseNotificationSettings } from "@/lib/json";
import { createInquiryRateLimiter } from "@/lib/rate-limit";
import { dispatchWebhook } from "@/lib/webhook";

const inquirySchema = z.object({
  listingId: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().pipe(z.email().max(320)),
  phone: z.string().trim().max(50).optional(),
  message: z.string().trim().max(5000).optional(),
  subdomain: z.string().trim().toLowerCase().min(1),
});

const rateLimiter = createInquiryRateLimiter();

function clientIp(request: Request): string {
  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function checkOrigin(request: Request): boolean {
  const origin = request.headers.get("origin") || request.headers.get("referer") || "";
  if (!origin) return true;
  try {
    const url = new URL(origin);
    if (url.host === new URL(request.url).host) return true;
    if (url.host === new URL(appUrl()).host) return true;
    const rootDomain = rootDomainWithoutPort().toLowerCase();
    return url.hostname === rootDomain || url.hostname.endsWith(`.${rootDomain}`);
  } catch {
    return false;
  }
}

type InquiryPayload = z.infer<typeof inquirySchema>;

async function createInquiryContact(tenantId: string, data: InquiryPayload) {
  const [firstName, ...rest] = data.name.trim().split(" ");
  const [created] = await db
    .insert(contact)
    .values({
      firstName: firstName || data.name,
      lastName: rest.join(" ") || null,
      email: data.email,
      phone: data.phone || null,
      type: "LEAD",
      source: "website",
      notes: data.message || null,
      tenantId,
    })
    .returning();
  return created ?? null;
}

async function notifyAgent(
  listingData: typeof listing.$inferSelect,
  inquirerName: string,
  email: string,
) {
  if (!listingData.agentId) return;
  const [agent] = await db
    .select({ name: user.name, email: user.email, notifications: user.notifications })
    .from(teamMember)
    .leftJoin(user, eq(teamMember.userId, user.id))
    .where(
      and(eq(teamMember.id, listingData.agentId), eq(teamMember.tenantId, listingData.tenantId)),
    )
    .limit(1);
  if (!agent?.email) return;
  // Older users may have no stored preferences — default to sending.
  if (parseNotificationSettings(agent.notifications).emailNewLead === false) return;

  await sendEmail({
    to: agent.email,
    subject: `New inquiry on ${listingData.title}`,
    html: newLeadAlert(agent.name ?? "Agent", inquirerName, email, listingData.title),
  });
}

export async function POST(request: Request) {
  if (!checkOrigin(request)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!(await rateLimiter.hit(`inquiry:${clientIp(request)}`))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  }

  const parsed = inquirySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid data" }, { status: 400 });
  }

  const tenant = await getTenant(parsed.data.subdomain);
  if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });

  const [listingData] = await db
    .select()
    .from(listing)
    .where(
      and(
        eq(listing.id, parsed.data.listingId),
        eq(listing.tenantId, tenant.id),
        eq(listing.status, "PUBLISHED"),
      ),
    )
    .limit(1);
  if (!listingData) return NextResponse.json({ error: "Listing not found" }, { status: 404 });

  const newContact = await createInquiryContact(tenant.id, parsed.data);

  await logActivity({
    tenantId: tenant.id,
    type: "INQUIRY",
    title: `New inquiry on ${listingData.title}`,
    description: parsed.data.message || null,
    listingId: parsed.data.listingId,
    contactId: newContact?.id ?? null,
  });
  await logAudit({
    tenantId: tenant.id,
    action: "CREATE",
    entity: "contact",
    entityId: newContact?.id ?? null,
  });
  await dispatchWebhook(tenant.id, "contact.created", {
    contactId: newContact?.id,
    source: "website",
  });

  // The contact is already recorded; an alert failure must not cause a retry and duplicate it.
  try {
    await notifyAgent(listingData, parsed.data.name, parsed.data.email);
  } catch (err) {
    Sentry.captureException(err, { extra: { scope: "inquiry-agent-alert" } });
  }

  return NextResponse.json({ success: true });
}
