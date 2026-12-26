import { auth, currentUser } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { teamMember, tenant, user } from "@/db/schema";
import { isAdminRole, isTeamRole } from "./config";
import { db } from "./db";
import { parseTenantRow } from "./json";
import { deriveDisplayName } from "./utils";
import type { ActionResult } from "./validation";

type TenantRow = typeof tenant.$inferSelect;

async function findOrCreateUser(id: string): Promise<{ tenantId: string | null } | undefined> {
  const [existing] = await db
    .select({ tenantId: user.tenantId })
    .from(user)
    .where(eq(user.id, id))
    .limit(1);
  if (existing) return existing;

  const clerkUser = await currentUser();
  if (!clerkUser) return undefined;

  const email = clerkUser.emailAddresses[0]?.emailAddress ?? "";
  const name = deriveDisplayName({
    firstName: clerkUser.firstName,
    lastName: clerkUser.lastName,
    email,
  });
  await db.insert(user).values({ id, email, name }).onConflictDoNothing({ target: user.id });
  return { tenantId: null };
}

const getCurrentTenant = cache(async (userId: string): Promise<TenantRow> => {
  const dbUser = await findOrCreateUser(userId);

  if (dbUser?.tenantId) {
    const [existingTenant] = await db
      .select()
      .from(tenant)
      .where(eq(tenant.id, dbUser.tenantId))
      .limit(1);
    if (existingTenant) return parseTenantRow(existingTenant);
  }

  throw new Error("No tenant found");
});

type TenantCtx = {
  userId: string;
  tenantId: string;
  tenant: TenantRow;
};

function safeReturnTo(path: string | null): string {
  if (
    !path?.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    path.includes("://")
  ) {
    return "/dashboard";
  }
  return path;
}

export async function getMembership(userId: string, tenantId: string) {
  const [member] = await db
    .select()
    .from(teamMember)
    .where(and(eq(teamMember.userId, userId), eq(teamMember.tenantId, tenantId)))
    .limit(1);
  return member;
}

export async function requireTenant(): Promise<TenantCtx> {
  const userId = (await auth()).userId;
  if (!userId) {
    const pathname = (await headers()).get("x-pathname");
    redirect(`/sign-in?redirect_url=${encodeURIComponent(safeReturnTo(pathname))}`);
  }

  const t = await getCurrentTenant(userId);
  return { userId, tenantId: t.id, tenant: t };
}

function handleError(error: unknown): ActionResult {
  return {
    success: false,
    message: error instanceof Error ? error.message : "Action failed",
  };
}

export async function withUser<T>(
  handler: (userId: string) => Promise<T>,
): Promise<T | ActionResult> {
  try {
    const userId = (await auth()).userId;
    if (!userId) return { success: false, message: "Not authenticated" };
    const dbUser = await findOrCreateUser(userId);
    if (!dbUser) return { success: false, message: "Not authenticated" };
    return await handler(userId);
  } catch (error) {
    return handleError(error);
  }
}

/** Tenant context for API routes, where redirecting to sign-in is not appropriate. */
export async function getAuthenticatedTenant(): Promise<TenantCtx | null> {
  const userId = (await auth()).userId;
  if (!userId) return null;
  try {
    const t = await getCurrentTenant(userId);
    return { userId, tenantId: t.id, tenant: t };
  } catch {
    return null;
  }
}

export async function withTenant<T>(
  handler: (ctx: TenantCtx) => Promise<T>,
  opts?: { admin?: boolean },
): Promise<T | ActionResult> {
  try {
    const userId = (await auth()).userId;
    if (!userId) return { success: false, message: "Not authenticated" };

    let tenantRow: TenantRow;
    try {
      tenantRow = await getCurrentTenant(userId);
    } catch {
      return { success: false, message: "No workspace found" };
    }

    if (opts?.admin) {
      const member = await getMembership(userId, tenantRow.id);
      const role = isTeamRole(member?.role) ? member.role : undefined;
      if (!isAdminRole(role)) {
        return { success: false, message: "You don't have permission" };
      }
    }

    return await handler({ userId, tenantId: tenantRow.id, tenant: tenantRow });
  } catch (error) {
    return handleError(error);
  }
}
