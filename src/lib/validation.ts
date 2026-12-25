import { z } from "zod";
import { LISTING_STATUSES, TEAM_ROLES } from "./config";
import { CSS_LENGTH, HEX_COLOR } from "./css-validation";
import type { ActionResult } from "./types";

export function validationError(error: z.ZodError): ActionResult {
  return {
    success: false,
    message: error.issues[0]?.message ?? "Invalid input",
  };
}

/** Only browser-navigable URLs: blocks `javascript:` and other schemes. */
const httpUrl = z
  .string()
  .url()
  .refine((value) => /^https?:\/\//i.test(value), "Enter a valid http(s) URL");

const optionalHttpUrl = z.union([httpUrl, z.literal(""), z.null()]).optional();

const optionalEmail = z.union([z.string().email(), z.literal("")]);

const slugField = (message: string) =>
  z
    .string()
    .min(1)
    .regex(/^[a-z0-9-]+$/, message);

export const tenantBrandingSchema = z.object({
  primary: z.string().nullable().optional(),
  darkPrimary: z.string().nullable().optional(),
  accent: z.string().nullable().optional(),
  darkAccent: z.string().nullable().optional(),
  radius: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  website: optionalHttpUrl,
  address: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  socialFacebook: optionalHttpUrl,
  socialInstagram: optionalHttpUrl,
  socialTwitter: optionalHttpUrl,
  socialLinkedin: optionalHttpUrl,
});

export const listingFeaturesSchema = z.object({
  beds: z.number().int().min(0).nullable().default(null),
  baths: z.number().int().min(0).nullable().default(null),
  sqft: z.number().int().min(0).nullable().default(null),
  yearBuilt: z
    .number()
    .int()
    .min(1800)
    .max(new Date().getFullYear() + 1)
    .nullable()
    .default(null),
  propertyType: z.string().default(""),
  listingType: z.string().default(""),
  amenities: z.array(z.string()).default([]),
});

export const listingAddressSchema = z.object({
  street: z.string().nullable().default(null),
  city: z.string().nullable().default(null),
  area: z.string().nullable().default(null),
  postalCode: z.string().nullable().default(null),
});

export const createListingSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional().nullable(),
  price: z.number().positive("Price must be positive"),
  status: z.enum(LISTING_STATUSES).default("DRAFT"),
  images: z.array(z.string()).default([]),
  features: listingFeaturesSchema,
  address: listingAddressSchema,
});

export const updateProfileSchema = z.object({
  name: z.string().min(1, "Name is required"),
  image: optionalHttpUrl,
});

export const notificationSettingsSchema = z.object({
  emailNewLead: z.boolean(),
  emailNewOffer: z.boolean(),
  emailListingUpdate: z.boolean(),
  emailWeeklyDigest: z.boolean(),
  marketingEmails: z.boolean(),
});

export const inviteTeamMemberSchema = z.object({
  email: z.string().email("Invalid email address"),
  role: z.enum(TEAM_ROLES).default("agent"),
});

export const updateMemberRoleSchema = z.object({
  memberId: z.string().uuid(),
  role: z.enum(TEAM_ROLES),
});

export const updateBrandingSchema = z.object({
  name: z.string().min(1).optional(),
  logoUrl: optionalHttpUrl,
  primary: z.string().trim().regex(HEX_COLOR, "Invalid color").optional(),
  darkPrimary: z.string().trim().regex(HEX_COLOR, "Invalid color").optional(),
  accent: z.string().trim().regex(HEX_COLOR, "Invalid color").optional(),
  darkAccent: z.string().trim().regex(HEX_COLOR, "Invalid color").optional(),
  radius: z.string().trim().regex(CSS_LENGTH, "Invalid length").optional(),
});

export const updateCompanySchema = z.object({
  name: z.string().min(1).nullable().optional(),
  slug: slugField("Slug must be lowercase alphanumeric with hyphens").nullable().optional(),
  customDomain: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  companyEmail: optionalEmail.nullable().optional(),
  website: optionalHttpUrl,
  address: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  socialFacebook: optionalHttpUrl,
  socialInstagram: optionalHttpUrl,
  socialTwitter: optionalHttpUrl,
  socialLinkedin: optionalHttpUrl,
});

export const onboardingSchema = z.object({
  agencyName: z.string().trim().min(1, "Agency name is required"),
  slug: slugField("Subdomain must be lowercase alphanumeric with hyphens"),
  phone: z.string().optional(),
  email: optionalEmail.optional(),
  address: z.string().optional(),
  website: optionalHttpUrl,
});

export const pipelineStagesSchema = z
  .array(
    z.object({
      name: z.string().min(1).max(60),
      order: z.number().int().min(0),
    }),
  )
  .max(30);

export type TenantBranding = z.infer<typeof tenantBrandingSchema>;
export type ListingFeatures = z.infer<typeof listingFeaturesSchema>;
export type ListingAddress = z.infer<typeof listingAddressSchema>;
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;
