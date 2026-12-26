import { eq } from "drizzle-orm";
import { tenant } from "@/db/schema";
import { db } from "@/lib/db";
import { parseTenantRow } from "@/lib/json";

export async function findTenantByCustomDomain(domain: string) {
  const normalized = domain.trim().toLowerCase();
  if (!normalized) return;
  const [row] = await db.select().from(tenant).where(eq(tenant.customDomain, normalized)).limit(1);
  return row ? parseTenantRow(row) : undefined;
}
