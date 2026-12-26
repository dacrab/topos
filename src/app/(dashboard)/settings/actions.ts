"use server";

import { and, count, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { invitation, teamMember, tenant, user } from "@/db/schema";
import { getMembership, withTenant, withUser } from "@/lib/action-wrapper";
import { appUrl, isAdminRole, isTeamRole } from "@/lib/config";
import { db } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db-errors";
import { sendEmail } from "@/lib/email";
import { inviteEmailHtml } from "@/lib/email-templates";
import { parseFormData } from "@/lib/form-parser";
import { planFeatureError, planLimitError } from "@/lib/plans";
import { definedFields } from "@/lib/utils";
import {
  type ActionResult,
  fail,
  inviteTeamMemberSchema,
  ok,
  optionalHttpUrl,
  parseInput,
  type TenantBranding,
  updateBrandingSchema,
  updateCompanySchema,
  updateMemberRoleSchema,
  updateProfileSchema,
} from "@/lib/validation";

export async function updateProfile(formData: FormData): Promise<ActionResult> {
  return withUser(async (userId) => {
    const t = await getTranslations("Actions");
    const { get } = parseFormData(formData);
    const parsed = parseInput(updateProfileSchema, {
      name: get("name"),
      image: get("image"),
    });
    if ("result" in parsed) return parsed.result;

    await db.update(user).set(parsed.data).where(eq(user.id, userId));
    revalidatePath("/settings");
    return ok(t("profileUpdated"));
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
        },
      })
      .where(eq(user.id, userId));
    revalidatePath("/settings/notifications");
    return ok(t("notificationsSaved"));
  });
}

async function insertPendingInvitation(
  values: typeof invitation.$inferInsert,
): Promise<typeof invitation.$inferSelect | "conflict"> {
  try {
    const [created] = await db.insert(invitation).values(values).returning();
    return created ?? "conflict";
  } catch (error) {
    if (isUniqueViolation(error, "invitation_email_tenantId_pending_unique")) return "conflict";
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
      const parsed = parseInput(inviteTeamMemberSchema, raw);
      if ("result" in parsed) return parsed.result;
      const data = parsed.data;

      const [existingMember] = await db
        .select({ id: teamMember.id })
        .from(teamMember)
        .innerJoin(user, eq(teamMember.userId, user.id))
        .where(and(eq(user.email, data.email), eq(teamMember.tenantId, tenantId)))
        .limit(1);
      if (existingMember) return fail(t("alreadyTeamMember"));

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
          return fail(t("invitationPending"));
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
      const limitError = await planLimitError(tenantId, "teamMembers", pendingInvite?.count ?? 0);
      if (limitError) return fail(limitError);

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
      if (created === "conflict") return fail(t("invitationPending"));
      const acceptUrl = `${appUrl()}/invite/${created.id}`;
      after(() =>
        sendEmail({
          to: created.email,
          subject: `You've been invited to join ${tenant.name} on Topos`,
          html: inviteEmailHtml(tenant.name, acceptUrl),
        }),
      );

      revalidatePath("/settings/team");
      return ok(t("invitationSent", { email: data.email }));
    },
    { admin: true },
  );
}

export async function updateMemberRole(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ userId, tenantId }) => {
      const t = await getTranslations("Actions");
      const { get } = parseFormData(formData);
      const parsed = parseInput(updateMemberRoleSchema, {
        memberId: get("memberId"),
        role: get("role"),
      });
      if ("result" in parsed) return parsed.result;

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

      if (!targetMember) return fail(t("teamMemberNotFound"));
      if (targetMember.role === "owner" && callerMember?.role !== "owner")
        return fail(t("ownerRoleModifyForbidden"));
      if (parsed.data.role === "owner" && callerMember?.role !== "owner")
        return fail(t("ownerRoleAssignForbidden"));
      if (
        targetMember.role === "owner" &&
        parsed.data.role !== "owner" &&
        (ownerCount?.count ?? 0) <= 1
      )
        return fail(t("lastOwnerForbidden"));

      await db
        .update(teamMember)
        .set({ role: parsed.data.role })
        .where(and(eq(teamMember.id, parsed.data.memberId), eq(teamMember.tenantId, tenantId)));
      revalidatePath("/settings/team");
      return ok(t("roleUpdated"));
    },
    { admin: true },
  );
}

export async function removeMember(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const memberId = formData.get("memberId")?.toString();
      if (!memberId) return fail(t("memberIdRequired"));

      const [target] = await db
        .select()
        .from(teamMember)
        .where(and(eq(teamMember.id, memberId), eq(teamMember.tenantId, tenantId)))
        .limit(1);
      if (!target) return fail(t("teamMemberNotFound"));
      if (target.role === "owner") return fail(t("ownerRemoveForbidden"));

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
      return ok(t("teamMemberRemoved"));
    },
    { admin: true },
  );
}

export async function cancelInvitation(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const invitationId = formData.get("invitationId")?.toString();
      if (!invitationId) return fail(t("invitationIdRequired"));

      await db
        .delete(invitation)
        .where(and(eq(invitation.id, invitationId), eq(invitation.tenantId, tenantId)));
      revalidatePath("/settings/team");
      return ok(t("invitationCancelled"));
    },
    { admin: true },
  );
}

/** Custom domains are sold as a paid feature, so refuse them on the free plan. */
async function domainLockError(
  tenantId: string,
  customDomain: string | null | undefined,
): Promise<string | null> {
  if (!customDomain) return null;
  return planFeatureError(tenantId, "customDomain");
}

type CompanyData = z.infer<typeof updateCompanySchema>;

/** Builds the tenant patch, keeping only the fields the form actually posted. */
function companyUpdate(data: CompanyData, currentBranding: TenantBranding) {
  return {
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
  };
}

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
  if (isUniqueViolation(error, "tenant_slug_unique")) return "subdomainTaken";
  if (isUniqueViolation(error, "tenant_customDomain_unique")) return "customDomainTaken";
  return null;
}

export async function updateCompany(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId, tenant: currentTenant }) => {
      const t = await getTranslations("Actions");
      const parsed = parseInput(updateCompanySchema, companyFormFields(formData));
      if ("result" in parsed) return parsed.result;
      const data = parsed.data;

      const locked = await domainLockError(tenantId, data.customDomain);
      if (locked) return fail(locked);

      const currentBranding: TenantBranding = currentTenant.branding ?? {};

      let updated: typeof tenant.$inferSelect | undefined;
      try {
        [updated] = await db
          .update(tenant)
          .set(companyUpdate(data, currentBranding))
          .where(eq(tenant.id, tenantId))
          .returning();
      } catch (error) {
        const messageKey = companyConflictMessageKey(error);
        if (messageKey) return fail(t(messageKey));
        throw error;
      }
      if (!updated) return fail(t("tenantNotFound"));
      revalidatePath("/settings/company");
      return ok(t("companySaved"));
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

      const parsed = parseInput(updateBrandingSchema, {
        name: get("name"),
        logoUrl: get("logoUrl"),
        primary: get("primary"),
        darkPrimary: get("darkPrimary"),
        accent: get("accent"),
        darkAccent: get("darkAccent"),
        radius: get("radius"),
      });
      if ("result" in parsed) return parsed.result;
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
      if (!updated) return fail(t("tenantNotFound"));
      revalidatePath("/settings/branding");
      return ok(t("brandingUpdated"));
    },
    { admin: true },
  );
}

const agentProfileSchema = z.object({
  memberId: z.string().min(1),
  title: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(50).optional().nullable(),
  bio: z.string().trim().max(1000).optional().nullable(),
  image: optionalHttpUrl,
});

/**
 * Writes the teamMember columns the public /agents page renders. Nothing wrote
 * these before, so every agency's team page showed names and emails only.
 */
export async function updateAgentProfile(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ userId, tenantId }) => {
    const t = await getTranslations("Actions");
    const parsed = parseInput(agentProfileSchema, {
      memberId: formData.get("memberId")?.toString() ?? "",
      title: formData.get("title"),
      phone: formData.get("phone"),
      bio: formData.get("bio"),
      image: formData.get("image"),
    });
    if ("result" in parsed) return parsed.result;
    const { memberId, ...fields } = parsed.data;

    const member = await getMembership(userId, tenantId);
    const isAdmin = isAdminRole(isTeamRole(member?.role) ? member.role : undefined);
    // Agents may edit their own profile; admins may edit anyone's in the tenant.
    if (!isAdmin && member?.id !== memberId) return fail(t("forbidden"));

    const [updated] = await db
      .update(teamMember)
      .set({
        title: fields.title || null,
        phone: fields.phone || null,
        bio: fields.bio || null,
        ...(fields.image !== undefined && { image: fields.image || null }),
      })
      .where(and(eq(teamMember.id, memberId), eq(teamMember.tenantId, tenantId)))
      .returning({ id: teamMember.id });
    if (!updated) return fail(t("notFound"));

    revalidatePath("/settings/team");
    return ok(t("agentProfileSaved"));
  });
}
