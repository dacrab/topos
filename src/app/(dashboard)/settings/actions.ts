"use server";

import { and, count, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import type { z } from "zod";
import { invitation, teamMember, tenant, user } from "@/db/schema";
import { getMembership, withTenant, withUser } from "@/lib/action-wrapper";
import { appUrl } from "@/lib/config";
import { db } from "@/lib/db";
import { isConstraintViolation } from "@/lib/db-errors";
import { sendEmail } from "@/lib/email";
import { inviteEmailHtml } from "@/lib/email-templates";
import { parseFormData } from "@/lib/form-parser";
import { checkPlanLimit, planLimitMessage } from "@/lib/plans";
import type { ActionResult, TenantBranding } from "@/lib/types";
import { definedFields } from "@/lib/utils";
import {
  inviteTeamMemberSchema,
  updateBrandingSchema,
  updateCompanySchema,
  updateMemberRoleSchema,
  updateProfileSchema,
  validationError,
} from "@/lib/validation";

export async function updateProfile(formData: FormData): Promise<ActionResult> {
  return withUser(async (userId) => {
    const t = await getTranslations("Actions");
    const { get } = parseFormData(formData);
    const parsed = updateProfileSchema.safeParse({
      name: get("name"),
      image: get("image"),
    });
    if (!parsed.success) return validationError(parsed.error);

    await db.update(user).set(parsed.data).where(eq(user.id, userId));
    revalidatePath("/settings");
    return { success: true, message: t("profileUpdated") };
  });
}

export async function updateNotifications(formData: FormData): Promise<ActionResult> {
  return withUser(async (userId) => {
    const t = await getTranslations("Actions");
    const { getBool } = parseFormData(formData);

    await db
      .update(user)
      .set({
        notifications: {
          emailNewLead: getBool("emailNewLead"),
          emailNewOffer: getBool("emailNewOffer"),
          emailListingUpdate: getBool("emailListingUpdate"),
          emailWeeklyDigest: getBool("emailWeeklyDigest"),
          marketingEmails: getBool("marketingEmails"),
        },
      })
      .where(eq(user.id, userId));
    revalidatePath("/settings/notifications");
    return { success: true, message: t("notificationsSaved") };
  });
}

async function insertPendingInvitation(
  values: typeof invitation.$inferInsert,
): Promise<typeof invitation.$inferSelect | "conflict"> {
  try {
    const [created] = await db.insert(invitation).values(values).returning();
    return created ?? "conflict";
  } catch (error) {
    if (isConstraintViolation(error, "invitation_email_tenantId_pending_unique")) return "conflict";
    throw error;
  }
}

export async function inviteTeamMember(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ userId, tenantId, tenant }) => {
      const t = await getTranslations("Actions");
      const raw = {
        email: formData.get("email")?.toString().trim().toLowerCase(),
        role: formData.get("role")?.toString() || "agent",
      };
      const parsed = inviteTeamMemberSchema.safeParse(raw);
      if (!parsed.success) return validationError(parsed.error);
      const data = parsed.data;

      const [existingMember] = await db
        .select({ id: teamMember.id })
        .from(teamMember)
        .innerJoin(user, eq(teamMember.userId, user.id))
        .where(and(eq(user.email, data.email), eq(teamMember.tenantId, tenantId)))
        .limit(1);
      if (existingMember) return { success: false, message: t("alreadyTeamMember") };

      const now = new Date();
      const [existingInvite] = await db
        .select()
        .from(invitation)
        .where(
          and(
            eq(invitation.email, data.email),
            eq(invitation.tenantId, tenantId),
            eq(invitation.status, "pending"),
          ),
        )
        .limit(1);
      if (existingInvite) {
        if (existingInvite.expiresAt > now) {
          return { success: false, message: t("invitationPending") };
        }
        // Expired invitations must not permanently block re-inviting the same email.
        await db.delete(invitation).where(eq(invitation.id, existingInvite.id));
      }

      // Pending, unexpired invitations reserve seats — count them against the team member limit
      const [pendingInvite] = await db
        .select({ count: count() })
        .from(invitation)
        .where(
          and(
            eq(invitation.tenantId, tenantId),
            eq(invitation.status, "pending"),
            gt(invitation.expiresAt, now),
          ),
        );
      const hit = await checkPlanLimit(tenantId, "teamMembers", pendingInvite?.count ?? 0);
      if (hit) return { success: false, message: await planLimitMessage(hit) };

      const expiresAt = new Date(now);
      expiresAt.setDate(expiresAt.getDate() + 7);
      const created = await insertPendingInvitation({
        email: data.email,
        tenantId,
        role: data.role,
        invitedBy: userId,
        status: "pending",
        expiresAt,
      });
      if (created === "conflict") return { success: false, message: t("invitationPending") };
      const acceptUrl = `${appUrl()}/invite/${created.id}`;
      await sendEmail({
        to: created.email,
        subject: `You've been invited to join ${tenant.name} on Topos`,
        html: inviteEmailHtml(tenant.name, acceptUrl),
      });

      revalidatePath("/settings/team");
      return { success: true, message: t("invitationSent", { email: data.email }) };
    },
    { admin: true },
  );
}

export async function updateMemberRole(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ userId, tenantId }) => {
      const t = await getTranslations("Actions");
      const { get } = parseFormData(formData);
      const parsed = updateMemberRoleSchema.safeParse({
        memberId: get("memberId"),
        role: get("role"),
      });
      if (!parsed.success) return validationError(parsed.error);

      const [callerMember, [targetMember], [ownerCount]] = await Promise.all([
        getMembership(userId, tenantId),
        db
          .select({ role: teamMember.role })
          .from(teamMember)
          .where(and(eq(teamMember.id, parsed.data.memberId), eq(teamMember.tenantId, tenantId)))
          .limit(1),
        db
          .select({ count: count() })
          .from(teamMember)
          .where(and(eq(teamMember.tenantId, tenantId), eq(teamMember.role, "owner"))),
      ]);

      if (!targetMember) return { success: false, message: t("teamMemberNotFound") };
      if (targetMember.role === "owner" && callerMember?.role !== "owner")
        return { success: false, message: t("ownerRoleModifyForbidden") };
      if (parsed.data.role === "owner" && callerMember?.role !== "owner")
        return { success: false, message: t("ownerRoleAssignForbidden") };
      if (
        targetMember.role === "owner" &&
        parsed.data.role !== "owner" &&
        (ownerCount?.count ?? 0) <= 1
      )
        return { success: false, message: t("lastOwnerForbidden") };

      await db
        .update(teamMember)
        .set({ role: parsed.data.role })
        .where(and(eq(teamMember.id, parsed.data.memberId), eq(teamMember.tenantId, tenantId)));
      revalidatePath("/settings/team");
      return { success: true, message: t("roleUpdated") };
    },
    { admin: true },
  );
}

export async function removeMember(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const memberId = formData.get("memberId")?.toString();
      if (!memberId) return { success: false, message: t("memberIdRequired") };

      const [target] = await db
        .select()
        .from(teamMember)
        .where(and(eq(teamMember.id, memberId), eq(teamMember.tenantId, tenantId)))
        .limit(1);
      if (!target) return { success: false, message: t("teamMemberNotFound") };
      if (target.role === "owner") return { success: false, message: t("ownerRemoveForbidden") };

      await db
        .delete(teamMember)
        .where(and(eq(teamMember.id, memberId), eq(teamMember.tenantId, tenantId)));
      // Users point at their active workspace; clear it when that membership is removed.
      const [nextMembership] = await db
        .select({ tenantId: teamMember.tenantId })
        .from(teamMember)
        .where(eq(teamMember.userId, target.userId))
        .limit(1);
      await db
        .update(user)
        .set({ tenantId: nextMembership?.tenantId ?? null })
        .where(and(eq(user.id, target.userId), eq(user.tenantId, tenantId)));
      revalidatePath("/settings/team");
      return { success: true, message: t("teamMemberRemoved") };
    },
    { admin: true },
  );
}

export async function cancelInvitation(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const invitationId = formData.get("invitationId")?.toString();
      if (!invitationId) return { success: false, message: t("invitationIdRequired") };

      await db
        .delete(invitation)
        .where(and(eq(invitation.id, invitationId), eq(invitation.tenantId, tenantId)));
      revalidatePath("/settings/team");
      return { success: true, message: t("invitationCancelled") };
    },
    { admin: true },
  );
}

type CompanyData = z.infer<typeof updateCompanySchema>;

function companyFormFields(formData: FormData): CompanyData {
  const { get } = parseFormData(formData);
  return {
    name: get("name"),
    slug: get("slug"),
    customDomain: formData.has("customDomain") ? get("customDomain") : undefined,
    phone: get("phone"),
    companyEmail: get("companyEmail"),
    website: get("website"),
    address: get("address"),
    description: get("description"),
    socialFacebook: get("socialFacebook"),
    socialInstagram: get("socialInstagram"),
    socialTwitter: get("socialTwitter"),
    socialLinkedin: get("socialLinkedin"),
  };
}

function companyConflictMessageKey(error: unknown): "subdomainTaken" | "customDomainTaken" | null {
  if (isConstraintViolation(error, "tenant_slug_unique")) return "subdomainTaken";
  if (isConstraintViolation(error, "tenant_customDomain_unique")) return "customDomainTaken";
  return null;
}

export async function updateCompany(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId, tenant: currentTenant }) => {
      const t = await getTranslations("Actions");
      const parsed = updateCompanySchema.safeParse(companyFormFields(formData));
      if (!parsed.success) return validationError(parsed.error);
      const data = parsed.data;

      const currentBranding: TenantBranding = currentTenant.branding ?? {};

      let updated: typeof tenant.$inferSelect | undefined;
      try {
        [updated] = await db
          .update(tenant)
          .set({
            ...(typeof data.name === "string" && { name: data.name }),
            ...(typeof data.slug === "string" && { slug: data.slug }),
            ...(data.customDomain !== undefined && { customDomain: data.customDomain || null }),
            branding: {
              ...currentBranding,
              ...definedFields({
                phone: data.phone,
                email: data.companyEmail,
                website: data.website,
                address: data.address,
                description: data.description,
                socialFacebook: data.socialFacebook,
                socialInstagram: data.socialInstagram,
                socialTwitter: data.socialTwitter,
                socialLinkedin: data.socialLinkedin,
              }),
            },
          })
          .where(eq(tenant.id, tenantId))
          .returning();
      } catch (error) {
        const messageKey = companyConflictMessageKey(error);
        if (messageKey) return { success: false, message: t(messageKey) };
        throw error;
      }
      if (!updated) return { success: false, message: t("tenantNotFound") };
      revalidatePath("/settings/company");
      return { success: true, message: t("companySaved") };
    },
    { admin: true },
  );
}

function nullableField(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  return value || null;
}

export async function updateBranding(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId, tenant: currentTenant }) => {
      const t = await getTranslations("Actions");
      const { get } = parseFormData(formData);

      const parsed = updateBrandingSchema.safeParse({
        name: get("name"),
        logoUrl: get("logoUrl"),
        primary: get("primary"),
        darkPrimary: get("darkPrimary"),
        accent: get("accent"),
        darkAccent: get("darkAccent"),
        radius: get("radius"),
      });
      if (!parsed.success) return validationError(parsed.error);
      const data = parsed.data;

      const currentBranding: TenantBranding = currentTenant.branding ?? {};

      const [updated] = await db
        .update(tenant)
        .set({
          ...(data.name !== undefined && { name: data.name }),
          ...(data.logoUrl !== undefined && { logoUrl: data.logoUrl }),
          branding: {
            ...currentBranding,
            ...definedFields({
              primary: nullableField(data.primary),
              darkPrimary: nullableField(data.darkPrimary),
              accent: nullableField(data.accent),
              darkAccent: nullableField(data.darkAccent),
              radius: nullableField(data.radius),
            }),
          },
        })
        .where(eq(tenant.id, tenantId))
        .returning();
      if (!updated) return { success: false, message: t("tenantNotFound") };
      revalidatePath("/settings/branding");
      return { success: true, message: t("brandingUpdated") };
    },
    { admin: true },
  );
}
