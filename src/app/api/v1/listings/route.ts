import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiKey, listing } from "@/db/schema";
import { db } from "@/lib/db";
import { parseBoundedInt } from "@/lib/pagination";
import { createApiRateLimiter } from "@/lib/rate-limit";

const rateLimiter = createApiRateLimiter();

const LISTING_API_COLUMNS = {
  id: listing.id,
  title: listing.title,
  description: listing.description,
  price: listing.price,
  status: listing.status,
  images: listing.images,
  address: listing.address,
  features: listing.features,
  createdAt: listing.createdAt,
  updatedAt: listing.updatedAt,
};

export async function GET(request: Request) {
  const key = request.headers.get("X-API-Key");
  if (!key) return NextResponse.json({ error: "Missing X-API-Key header" }, { status: 401 });

  const [found] = await db
    .select({ id: apiKey.id, tenantId: apiKey.tenantId })
    .from(apiKey)
    .where(eq(apiKey.key, key))
    .limit(1);
  if (!found) return NextResponse.json({ error: "Invalid API key" }, { status: 401 });

  if (!(await rateLimiter.hit(`api:${found.id}`))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const url = new URL(request.url);
  const limit = parseBoundedInt(url.searchParams.get("limit"), 50, 1, 100);
  const offset = parseBoundedInt(url.searchParams.get("offset"), 0, 0, Number.MAX_SAFE_INTEGER);

  const [listings] = await Promise.all([
    db
      .select(LISTING_API_COLUMNS)
      .from(listing)
      .where(and(eq(listing.tenantId, found.tenantId), eq(listing.status, "PUBLISHED")))
      .limit(limit)
      .offset(offset),
    db.update(apiKey).set({ lastUsedAt: new Date() }).where(eq(apiKey.id, found.id)),
  ]);

  return NextResponse.json({ data: listings, limit, offset });
}
