"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { tenant } from "@/db/schema";
import { withTenant } from "@/lib/action-wrapper";
import { db } from "@/lib/db";
import type { ActionResult } from "@/lib/types";
import { pipelineStagesSchema, validationError } from "@/lib/validation";

export async function savePipelineTemplate(stages: unknown): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const parsed = pipelineStagesSchema.safeParse(stages);
      if (!parsed.success) return validationError(parsed.error);

      const normalized = parsed.data.map((stage, order) => ({ ...stage, order }));
      await db.update(tenant).set({ pipelineStages: normalized }).where(eq(tenant.id, tenantId));
      revalidatePath("/settings/pipeline");
      return { success: true, message: t("pipelineSaved") };
    },
    { admin: true },
  );
}
