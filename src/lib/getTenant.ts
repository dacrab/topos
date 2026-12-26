import { eq } from "drizzle-orm";
import { cache } from "react";
import { tenant } from "@/db/schema";
import { db } from "@/lib/db";
import { parseTenantRow } from "@/lib/json";

export async function findTenantByCustomDomain(domain: string) {
  const normalized = domain.trim().toLowerCase();
  if (!normalized) return;
  const [row] = await db.select().from(tenant).where(eq(tenant.customDomain, normalized)).limit(1);
  return row ? parseTenantRow(row) : undefined;
}

// Dotted identifiers only match customDomain so "broker.com" can't hijack slug "broker".
export const getTenant = cache(async (rawIdentifier: string) => {
  const identifier = rawIdentifier.trim().toLowerCase();
  if (!identifier) return;

  if (identifier.includes(".")) return findTenantByCustomDomain(identifier);

  const [bySlug] = await db.select().from(tenant).where(eq(tenant.slug, identifier)).limit(1);
  return bySlug ? parseTenantRow(bySlug) : undefined;
});
