"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { tenant } from "@/db/schema";
import { withTenant } from "@/lib/action-wrapper";
import { db } from "@/lib/db";
import { type ActionResult, ok, parseInput, pipelineStagesSchema } from "@/lib/validation";

export async function savePipelineTemplate(stages: unknown): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const parsed = parseInput(pipelineStagesSchema, stages);
      if ("result" in parsed) return parsed.result;

      const normalized = parsed.data.map((stage, order) => ({ ...stage, order }));
      await db.update(tenant).set({ pipelineStages: normalized }).where(eq(tenant.id, tenantId));
      revalidatePath("/settings/pipeline");
      return ok(t("pipelineSaved"));
    },
    { admin: true },
  );
}
