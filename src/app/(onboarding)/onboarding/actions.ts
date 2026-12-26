"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { teamMember, tenant, user } from "@/db/schema";
import { withUser } from "@/lib/action-wrapper";
import { db } from "@/lib/db";
import { isConstraintViolation } from "@/lib/db-errors";
import type { ActionResult, TenantBranding } from "@/lib/types";
import { onboardingSchema, validationError } from "@/lib/validation";

async function createOrUpdateTenant(
  userId: string,
  tenantId: string | null | undefined,
  validatedData: { agencyName: string; slug: string },
  branding: TenantBranding,
  conflictMessage: string,
): Promise<string> {
  if (!tenantId) {
    const [newTenant] = await db
      .insert(tenant)
      .values({
        name: validatedData.agencyName,
        slug: validatedData.slug,
        branding,
        onboardingCompleted: true,
      })
      .onConflictDoNothing({ target: tenant.slug })
      .returning();
    if (!newTenant) throw new Error(conflictMessage);
    await db.update(user).set({ tenantId: newTenant.id }).where(eq(user.id, userId));
    return newTenant.id;
  }

  try {
    await db
      .update(tenant)
      .set({
        name: validatedData.agencyName,
        slug: validatedData.slug,
        branding,
        onboardingCompleted: true,
      })
      .where(eq(tenant.id, tenantId));
  } catch (error) {
    if (isConstraintViolation(error, "tenant_slug_unique")) throw new Error(conflictMessage);
    throw error;
  }
  return tenantId;
}

async function ensureTeamMember(userId: string, tenantId: string): Promise<void> {
  const [existingMember] = await db
    .select()
    .from(teamMember)
    .where(and(eq(teamMember.userId, userId), eq(teamMember.tenantId, tenantId)))
    .limit(1);
  if (!existingMember) {
    await db.insert(teamMember).values({ userId, tenantId, role: "owner" });
  }
}

export async function completeOnboarding(data: unknown): Promise<ActionResult> {
  return withUser(async (userId) => {
    const t = await getTranslations("Actions");
    const parsed = onboardingSchema.safeParse(data);
    if (!parsed.success) return validationError(parsed.error);
    const validatedData = parsed.data;

    const [[existingSlug], [dbUser]] = await Promise.all([
      db.select().from(tenant).where(eq(tenant.slug, validatedData.slug)).limit(1),
      db.select().from(user).where(eq(user.id, userId)).limit(1),
    ]);

    if (existingSlug && existingSlug.id !== dbUser?.tenantId) {
      return { success: false, message: t("subdomainTaken") };
    }

    const [currentTenant] = dbUser?.tenantId
      ? await db.select().from(tenant).where(eq(tenant.id, dbUser.tenantId)).limit(1)
      : [];
    const branding: TenantBranding = {
      ...(currentTenant?.branding ?? {}),
      ...(validatedData.phone && { phone: validatedData.phone }),
      ...(validatedData.email && { email: validatedData.email }),
      ...(validatedData.address && { address: validatedData.address }),
      ...(validatedData.website && { website: validatedData.website }),
    };

    const tenantId = await createOrUpdateTenant(
      userId,
      dbUser?.tenantId,
      validatedData,
      branding,
      t("subdomainTaken"),
    );
    await ensureTeamMember(userId, tenantId);
    revalidatePath("/dashboard");
    return { success: true, message: t("onboardingCompleted") };
  });
}
