"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { contact, deal, listing, teamMember } from "@/db/schema";
import { withTenant } from "@/lib/action-wrapper";
import { checkRefs, logActivity, logAudit } from "@/lib/activity";
import { DEAL_STATUSES } from "@/lib/config";
import { db } from "@/lib/db";
import { pipelineStages } from "@/lib/pipeline";
import type { ActionResult } from "@/lib/types";
import { validationError } from "@/lib/validation";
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
    const parsed = dealSchema.safeParse(data);
    if (!parsed.success) return validationError(parsed.error);
    const v = parsed.data;

    if (!pipelineStages(tenant.pipelineStages).some((stage) => stage.name === v.stage)) {
      return { success: false, message: t("invalidStage") };
    }

    const missing = await checkRefs(tenantId, [
      { table: listing, id: v.listingId, label: t("entityListing") },
      { table: contact, id: v.contactId, label: t("entityContact") },
      { table: teamMember, id: v.agentId, label: t("entityAgent") },
    ]);
    if (missing) return { success: false, message: t("notFoundInWorkspace", { entity: missing }) };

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
    await dispatchWebhook(tenantId, "deal.created", {
      id: created?.id,
      name: created?.name,
      stage: created?.stage,
    });

    revalidatePath("/deals");
    return { success: true, message: t("dealCreated"), deal: created };
  });
}
