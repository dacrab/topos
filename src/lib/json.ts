import type {
  ListingAddress,
  ListingFeatures,
  NotificationSettings,
  TenantBranding,
} from "./types";
import {
  listingAddressSchema,
  listingFeaturesSchema,
  notificationSettingsSchema,
  pipelineStagesSchema,
  tenantBrandingSchema,
} from "./validation";

function parseTenantBranding(value: unknown): TenantBranding {
  const parsed = tenantBrandingSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

function parsePipelineStages(value: unknown): { name: string; order: number }[] | null {
  if (value == null) return null;
  const parsed = pipelineStagesSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseListingFeatures(value: unknown): Partial<ListingFeatures> {
  const parsed = listingFeaturesSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

export function parseListingAddress(value: unknown): Partial<ListingAddress> {
  const parsed = listingAddressSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

export function parseNotificationSettings(value: unknown): Partial<NotificationSettings> {
  const parsed = notificationSettingsSchema.partial().safeParse(value);
  if (!parsed.success) return {};
  const result: Partial<NotificationSettings> = {};
  for (const key of Object.keys(parsed.data) as (keyof NotificationSettings)[]) {
    const entry = parsed.data[key];
    if (entry !== undefined) result[key] = entry;
  }
  return result;
}

export function parseTenantRow<T extends { branding: unknown; pipelineStages: unknown }>(
  row: T,
): Omit<T, "branding" | "pipelineStages"> & {
  branding: TenantBranding;
  pipelineStages: { name: string; order: number }[] | null;
} {
  return {
    ...row,
    branding: parseTenantBranding(row.branding),
    pipelineStages: parsePipelineStages(row.pipelineStages),
  };
}
