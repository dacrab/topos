"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { listing } from "@/db/schema";
import { withTenant } from "@/lib/action-wrapper";
import { logActivity, logAudit } from "@/lib/activity";
import { db } from "@/lib/db";
import { parseFormData } from "@/lib/form-parser";
import { planLimitError } from "@/lib/plans";
import { type ActionResult, createListingSchema, fail, ok, parseInput } from "@/lib/validation";
import { dispatchWebhook } from "@/lib/webhook";

// The dialog submits images and amenities as JSON strings, matching the create path.
function jsonArray(value: FormDataEntryValue | null): string[] {
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function toNumberOrNull(value: FormDataEntryValue | null): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseListingForm(formData: FormData) {
  const { get, getNum, getJson } = parseFormData(formData);
  return parseInput(createListingSchema, {
    title: get("title"),
    description: get("description"),
    price: getNum("price") ?? 0,
    status: get("status") || "DRAFT",
    images: getJson("images", [], z.array(z.string())),
    features: {
      beds: getNum("beds"),
      baths: getNum("baths"),
      sqft: getNum("sqft"),
      yearBuilt: getNum("yearBuilt"),
      propertyType: get("propertyType") || "apartment",
      listingType: get("listingType") || "sale",
      amenities: getJson("amenities", [], z.array(z.string())),
    },
    address: {
      street: get("street"),
      city: get("city"),
      area: get("area"),
      postalCode: get("postalCode"),
    },
  });
}

export async function createListing(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const limitError = await planLimitError(tenantId, "listings");
    if (limitError) return fail(limitError);

    const parsed = parseListingForm(formData);
    if ("result" in parsed) return parsed.result;
    const data = parsed.data;

    const [newListing] = await db
      .insert(listing)
      .values({ ...data, tenantId })
      .returning();

    if (!newListing) return fail(t("listingCreateFailed"));

    await logActivity({
      tenantId,
      type: "LISTING_CREATED",
      title: "New listing added",
      description: `${data.title} was listed`,
      listingId: newListing.id,
    });
    await logAudit({
      tenantId,
      action: "CREATE",
      entity: "listing",
      entityId: newListing.id,
    });
    after(() =>
      dispatchWebhook(tenantId, "listing.created", {
        id: newListing.id,
        title: newListing.title,
        price: newListing.price,
      }),
    );

    revalidatePath("/listings");
    revalidatePath("/dashboard");

    return ok(t("listingCreated"));
  });
}

const updateListingSchema = createListingSchema.extend({
  id: z.string().min(1),
});

export async function updateListing(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const parsed = parseInput(updateListingSchema, {
      id: formData.get("listingId")?.toString() ?? "",
      title: formData.get("title"),
      description: formData.get("description"),
      price: Number(formData.get("price") ?? 0),
      status: formData.get("status") || "DRAFT",
      images: jsonArray(formData.get("images")),
      features: {
        beds: toNumberOrNull(formData.get("beds")),
        baths: toNumberOrNull(formData.get("baths")),
        sqft: toNumberOrNull(formData.get("sqft")),
        yearBuilt: toNumberOrNull(formData.get("yearBuilt")),
        propertyType: formData.get("propertyType")?.toString() || "apartment",
        listingType: formData.get("listingType")?.toString() || "sale",
        amenities: jsonArray(formData.get("amenities")),
      },
      address: {
        street: formData.get("street")?.toString() ?? null,
        city: formData.get("city")?.toString() ?? null,
        area: formData.get("area")?.toString() ?? null,
        postalCode: formData.get("postalCode")?.toString() ?? null,
      },
    });
    if ("result" in parsed) return parsed.result;
    const { id, ...data } = parsed.data;

    const [updated] = await db
      .update(listing)
      .set(data)
      .where(and(eq(listing.id, id), eq(listing.tenantId, tenantId)))
      .returning();
    if (!updated) return fail(t("notFound"));

    await logAudit({ tenantId, action: "UPDATE", entity: "listing", entityId: id });
    after(() =>
      dispatchWebhook(tenantId, "listing.updated", {
        id: updated.id,
        title: updated.title,
        status: updated.status,
      }),
    );

    revalidatePath("/listings");
    revalidatePath("/dashboard");
    return ok(t("listingUpdated"));
  });
}

export async function deleteListing(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const id = formData.get("listingId")?.toString();
      if (!id) return fail(t("notFound"));

      const [deleted] = await db
        .delete(listing)
        .where(and(eq(listing.id, id), eq(listing.tenantId, tenantId)))
        .returning({ id: listing.id });
      if (!deleted) return fail(t("notFound"));

      await logAudit({ tenantId, action: "DELETE", entity: "listing", entityId: id });
      revalidatePath("/listings");
      revalidatePath("/dashboard");
      return ok(t("listingDeleted"));
    },
    { admin: true },
  );
}
