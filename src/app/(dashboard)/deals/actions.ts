"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { commission, contact, deal, listing, teamMember } from "@/db/schema";
import { withTenant } from "@/lib/action-wrapper";
import { checkRefs, logActivity, logAudit } from "@/lib/activity";
import { DEAL_STATUSES } from "@/lib/config";
import { db } from "@/lib/db";
import { pipelineStages } from "@/lib/json";
import { type ActionResult, fail, ok, parseInput } from "@/lib/validation";
import { dispatchWebhook } from "@/lib/webhook";

const dealSchema = z.object({
  name: z.string().trim().min(1),
  stage: z.string().trim().min(1).max(60).default("new"),
  status: z.enum(DEAL_STATUSES).default("active"),
  price: z.number().nonnegative().optional(),
  commission: z.number().nonnegative().optional(),
  listingId: z.string().optional(),
  contactId: z.string().optional(),
  agentId: z.string().optional(),
});

export async function createDeal(data: unknown): Promise<ActionResult> {
  return withTenant(async ({ tenantId, tenant }) => {
    const t = await getTranslations("Actions");
    const parsed = parseInput(dealSchema, data);
    if ("result" in parsed) return parsed.result;
    const v = parsed.data;

    if (!pipelineStages(tenant.pipelineStages).some((stage) => stage.name === v.stage)) {
      return fail(t("invalidStage"));
    }

    const missing = await checkRefs(tenantId, [
      { table: listing, id: v.listingId, label: t("entityListing") },
      { table: contact, id: v.contactId, label: t("entityContact") },
      { table: teamMember, id: v.agentId, label: t("entityAgent") },
    ]);
    if (missing) return fail(t("notFoundInWorkspace", { entity: missing }));

    const [created] = await db
      .insert(deal)
      .values({ ...v, tenantId })
      .returning();

    await logActivity({
      tenantId,
      type: "DEAL_CREATED",
      title: `Deal created: ${v.name}`,
    });
    await logAudit({ tenantId, action: "CREATE", entity: "deal", entityId: created?.id });
    after(() =>
      dispatchWebhook(tenantId, "deal.created", {
        id: created?.id,
        name: created?.name,
        stage: created?.stage,
      }),
    );

    revalidatePath("/deals");
    return ok(t("dealCreated"));
  });
}

const dealUpdateSchema = dealSchema.extend({ id: z.string().min(1) });

export async function updateDeal(data: unknown): Promise<ActionResult> {
  return withTenant(async ({ tenantId, tenant }) => {
    const t = await getTranslations("Actions");
    const parsed = parseInput(dealUpdateSchema, data);
    if ("result" in parsed) return parsed.result;
    const { id, ...fields } = parsed.data;

    if (!pipelineStages(tenant.pipelineStages).some((stage) => stage.name === fields.stage)) {
      return fail(t("invalidStage"));
    }

    const missing = await checkRefs(tenantId, [
      { table: listing, id: fields.listingId, label: t("entityListing") },
      { table: contact, id: fields.contactId, label: t("entityContact") },
      { table: teamMember, id: fields.agentId, label: t("entityAgent") },
    ]);
    if (missing) return fail(t("notFoundInWorkspace", { entity: missing }));

    const [updated] = await db
      .update(deal)
      .set(fields)
      .where(and(eq(deal.id, id), eq(deal.tenantId, tenantId)))
      .returning();
    if (!updated) return fail(t("notFound"));

    await logAudit({ tenantId, action: "UPDATE", entity: "deal", entityId: id });
    revalidatePath("/deals");
    return ok(t("dealUpdated"));
  });
}

/** Stage-only transition, so the kanban can move a card without a full form. */
export async function moveDealStage(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ tenantId, tenant }) => {
    const t = await getTranslations("Actions");
    const parsed = parseInput(
      z.object({
        id: z.string().min(1),
        stage: z.string().trim().min(1).max(60),
      }),
      {
        id: formData.get("dealId")?.toString() ?? "",
        stage: formData.get("stage")?.toString() ?? "",
      },
    );
    if ("result" in parsed) return parsed.result;

    if (!pipelineStages(tenant.pipelineStages).some((s) => s.name === parsed.data.stage)) {
      return fail(t("invalidStage"));
    }

    const [updated] = await db
      .update(deal)
      .set({ stage: parsed.data.stage })
      .where(and(eq(deal.id, parsed.data.id), eq(deal.tenantId, tenantId)))
      .returning({ id: deal.id });
    if (!updated) return fail(t("notFound"));

    await logAudit({ tenantId, action: "UPDATE", entity: "deal", entityId: updated.id });
    revalidatePath("/deals");
    return ok(t("dealMoved"));
  });
}

export async function deleteDeal(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const id = formData.get("dealId")?.toString();
    if (!id) return fail(t("notFound"));

    // commissions cascade on delete, so refuse rather than silently wiping them.
    const [attached] = await db
      .select({ id: commission.id })
      .from(commission)
      .where(and(eq(commission.dealId, id), eq(commission.tenantId, tenantId)))
      .limit(1);
    if (attached) return fail(t("dealHasCommissions"));

    const [deleted] = await db
      .delete(deal)
      .where(and(eq(deal.id, id), eq(deal.tenantId, tenantId)))
      .returning({ id: deal.id });
    if (!deleted) return fail(t("notFound"));

    await logAudit({ tenantId, action: "DELETE", entity: "deal", entityId: id });
    revalidatePath("/deals");
    return ok(t("dealDeleted"));
  });
}
