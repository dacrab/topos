import { eq } from "drizzle-orm";
import { cache } from "react";
import { tenant } from "@/db/schema";
import { db } from "@/lib/db";
import { parseTenantRow } from "@/lib/json";
import { findTenantByCustomDomain } from "@/lib/tenant-domain";

// Dotted identifiers only match customDomain so "broker.com" can't hijack slug "broker".
export const getTenant = cache(async (rawIdentifier: string) => {
  const identifier = rawIdentifier.trim().toLowerCase();
  if (!identifier) return;

  if (identifier.includes(".")) return findTenantByCustomDomain(identifier);

  const [bySlug] = await db.select().from(tenant).where(eq(tenant.slug, identifier)).limit(1);
  return bySlug ? parseTenantRow(bySlug) : undefined;
});
