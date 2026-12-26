import { DEAL_STAGES } from "./config";
import {
  type ListingAddress,
  type ListingFeatures,
  listingAddressSchema,
  listingFeaturesSchema,
  type NotificationSettings,
  notificationSettingsSchema,
  pipelineStagesSchema,
  type TenantBranding,
  tenantBrandingSchema,
} from "./validation";

export type PipelineStage = { name: string; order: number };

// The json columns are unconstrained in Postgres, so a stored value may predate a
// field or have been written by an older client. Unparsable values degrade to the
// empty/default shape rather than throwing.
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
  return parsed.success ? (parsed.data as Partial<NotificationSettings>) : {};
}

export function parseTenantRow<T extends { branding: unknown; pipelineStages: unknown }>(
  row: T,
): Omit<T, "branding" | "pipelineStages"> & {
  branding: TenantBranding;
  pipelineStages: PipelineStage[] | null;
} {
  const stages = pipelineStagesSchema.safeParse(row.pipelineStages);
  return {
    ...row,
    branding: tenantBrandingSchema.safeParse(row.branding).data ?? {},
    pipelineStages: stages.success ? stages.data : null,
  };
}

/** Returns the tenant's ordered pipeline, falling back to the default deal stages. */
export function pipelineStages(custom: PipelineStage[] | null | undefined): PipelineStage[] {
  if (!custom?.length) return DEAL_STAGES.map((name, order) => ({ name, order }));
  return [...custom].sort((a, b) => a.order - b.order).map((stage, order) => ({ ...stage, order }));
}
