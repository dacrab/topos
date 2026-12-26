"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { commission, deal, teamMember } from "@/db/schema";
import { withTenant } from "@/lib/action-wrapper";
import { checkRefs, logAudit } from "@/lib/activity";
import { COMMISSION_TYPES } from "@/lib/config";
import { db } from "@/lib/db";
import { type ActionResult, fail, ok, parseInput } from "@/lib/validation";

const commissionSchema = z.object({
  dealId: z.string().min(1),
  agentId: z.string().min(1),
  amount: z.number().nonnegative().optional(),
  type: z.enum(COMMISSION_TYPES),
});

export async function createCommission(data: unknown): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const parsed = parseInput(commissionSchema, data);
    if ("result" in parsed) return parsed.result;
    const v = parsed.data;

    const missing = await checkRefs(tenantId, [
      { table: deal, id: v.dealId, label: t("entityDeal") },
      { table: teamMember, id: v.agentId, label: t("entityAgent") },
    ]);
    if (missing) return fail(t("notFoundInWorkspace", { entity: missing }));

    const [created] = await db
      .insert(commission)
      .values({ ...v, tenantId })
      .returning();

    await logAudit({ tenantId, action: "CREATE", entity: "commission", entityId: created?.id });
    revalidatePath("/commissions");
    return ok(t("commissionRecorded"));
  });
}

const commissionUpdateSchema = z.object({
  id: z.string().min(1),
  amount: z.number().nonnegative().optional(),
  type: z.enum(COMMISSION_TYPES),
  status: z.enum(["pending", "paid", "cancelled"]),
});

export async function updateCommission(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const amount = formData.get("amount");
    const parsed = parseInput(commissionUpdateSchema, {
      id: formData.get("commissionId")?.toString() ?? "",
      amount: amount ? Number(amount) : undefined,
      type: formData.get("type")?.toString() ?? "",
      status: formData.get("status")?.toString() ?? "pending",
    });
    if ("result" in parsed) return parsed.result;
    const { id, ...data } = parsed.data;

    const [updated] = await db
      .update(commission)
      .set({
        ...data,
        // paidAt tracks the status so "paid this month" is meaningful.
        paidAt: data.status === "paid" ? new Date() : null,
      })
      .where(and(eq(commission.id, id), eq(commission.tenantId, tenantId)))
      .returning({ id: commission.id });
    if (!updated) return fail(t("notFound"));

    await logAudit({ tenantId, action: "UPDATE", entity: "commission", entityId: id });
    revalidatePath("/commissions");
    return ok(t("commissionUpdated"));
  });
}

export async function markCommissionPaid(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const id = formData.get("commissionId")?.toString();
    if (!id) return fail(t("notFound"));

    const [updated] = await db
      .update(commission)
      .set({ status: "paid", paidAt: new Date() })
      .where(and(eq(commission.id, id), eq(commission.tenantId, tenantId)))
      .returning({ id: commission.id });
    if (!updated) return fail(t("notFound"));

    await logAudit({ tenantId, action: "UPDATE", entity: "commission", entityId: id });
    revalidatePath("/commissions");
    return ok(t("commissionUpdated"));
  });
}

export async function deleteCommission(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const id = formData.get("commissionId")?.toString();
    if (!id) return fail(t("notFound"));

    const [deleted] = await db
      .delete(commission)
      .where(and(eq(commission.id, id), eq(commission.tenantId, tenantId)))
      .returning({ id: commission.id });
    if (!deleted) return fail(t("notFound"));

    await logAudit({ tenantId, action: "DELETE", entity: "commission", entityId: id });
    revalidatePath("/commissions");
    return ok(t("commissionDeleted"));
  });
}
