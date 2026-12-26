import { and, desc, eq } from "drizzle-orm";
import type { MetadataRoute } from "next";
import { listing, tenant } from "@/db/schema";
import { appUrl } from "@/lib/config";
import { db } from "@/lib/db";

const BASE = appUrl();

// Bounded so the sitemap stays well under the 50k-URL protocol limit.
const MAX_TENANTS = 500;
const MAX_LISTINGS = 1000;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: BASE, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE}/terms`, changeFrequency: "yearly", priority: 0.3 },
  ];

  try {
    const tenants = await db
      .select({ slug: tenant.slug, updatedAt: tenant.updatedAt })
      .from(tenant)
      .orderBy(desc(tenant.updatedAt))
      .limit(MAX_TENANTS);

    for (const { slug, updatedAt } of tenants) {
      pages.push({
        url: `${BASE}/${slug}`,
        lastModified: updatedAt,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }

    // Public listing URLs are /<tenant-slug>/listing/<id>, so the slug has to
    // come from the join rather than the tenant list.
    const published = await db
      .select({ id: listing.id, slug: tenant.slug, updatedAt: listing.updatedAt })
      .from(listing)
      .innerJoin(tenant, eq(listing.tenantId, tenant.id))
      .where(and(eq(listing.status, "PUBLISHED")))
      .orderBy(desc(listing.updatedAt))
      .limit(MAX_LISTINGS);

    for (const row of published) {
      pages.push({
        url: `${BASE}/${row.slug}/listing/${row.id}`,
        lastModified: row.updatedAt,
        changeFrequency: "monthly",
        priority: 0.6,
      });
    }
  } catch {
    // A cold or unreachable database must not break the sitemap response.
    return pages;
  }

  return pages;
}
