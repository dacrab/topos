import { eq } from "drizzle-orm";
import { cache } from "react";
import { tenant } from "@/db/schema";
import { db } from "@/lib/db";
import { parseTenantRow } from "@/lib/json";

// Dotted identifiers only match customDomain so "broker.com" can't hijack slug "broker".
export const getTenant = cache(async (rawIdentifier: string) => {
  const identifier = rawIdentifier.trim().toLowerCase();
  if (!identifier) return;

  if (identifier.includes(".")) {
    const [byCustomDomain] = await db
      .select()
      .from(tenant)
      .where(eq(tenant.customDomain, identifier))
      .limit(1);
    return byCustomDomain ? parseTenantRow(byCustomDomain) : undefined;
  }

  const [bySlug] = await db.select().from(tenant).where(eq(tenant.slug, identifier)).limit(1);
  return bySlug ? parseTenantRow(bySlug) : undefined;
});
