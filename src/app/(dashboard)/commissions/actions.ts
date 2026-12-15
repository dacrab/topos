"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { commission, deal, teamMember } from "@/db/schema";
import { withTenant } from "@/lib/action-wrapper";
import { checkRefs, logAudit } from "@/lib/activity";
import { COMMISSION_TYPES } from "@/lib/config";
import { db } from "@/lib/db";
import type { ActionResult } from "@/lib/types";
import { validationError } from "@/lib/validation";

const commissionSchema = z.object({
  dealId: z.string().min(1),
  agentId: z.string().min(1),
  amount: z.number().nonnegative().optional(),
  type: z.enum(COMMISSION_TYPES),
});

export async function createCommission(
  data: z.infer<typeof commissionSchema>,
): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const parsed = commissionSchema.safeParse(data);
    if (!parsed.success) return validationError(parsed.error);
    const v = parsed.data;

    const missing = await checkRefs(tenantId, [
      { table: deal, id: v.dealId, label: t("entityDeal") },
      { table: teamMember, id: v.agentId, label: t("entityAgent") },
    ]);
    if (missing) return { success: false, message: t("notFoundInWorkspace", { entity: missing }) };

    const [created] = await db
      .insert(commission)
      .values({ ...v, tenantId })
      .returning();

    await logAudit({ tenantId, action: "CREATE", entity: "commission", entityId: created?.id });
    revalidatePath("/commissions");
    return { success: true, message: t("commissionRecorded"), commission: created };
  });
}
