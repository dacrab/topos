"use server";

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
