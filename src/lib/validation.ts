import { z } from "zod";
import { isReservedSlug, LISTING_STATUSES, TEAM_ROLES } from "./config";
import { CSS_LENGTH, HEX_COLOR } from "./css-validation";

export type ActionResult<T = unknown> = { success: boolean; message: string; data?: T };

export const ok = (message: string): ActionResult => ({ success: true, message });
export const fail = (message: string): ActionResult => ({ success: false, message });

/** Parses untrusted input, collapsing the first issue into the failure message. */
export function parseInput<T>(
  schema: { safeParse: (input: unknown) => z.ZodSafeParseResult<T> },
  input: unknown,
): { data: T } | { result: ActionResult } {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { data: parsed.data };
  return { result: fail(parsed.error.issues[0]?.message ?? "Invalid input") };
}

export const NON_OWNER_ROLES = TEAM_ROLES.filter((role) => role !== "owner");

export const UPLOAD_TYPES = ["listing", "logo", "user"] as const;
export type UploadType = (typeof UPLOAD_TYPES)[number];

/** Only browser-navigable URLs: blocks `javascript:` and other schemes. */
const httpUrl = z
  .string()
  .trim()
  .pipe(z.url())
  .refine((value) => /^https?:\/\//i.test(value), "Enter a valid http(s) URL");

export const optionalHttpUrl = z.union([httpUrl, z.literal(""), z.null()]).optional();

const optionalEmail = z.union([z.string().trim().pipe(z.email()), z.literal("")]);

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const DOMAIN_PATTERN =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const slugField = (message: string) =>
  z
    .string()
    .trim()
    .min(1)
    .max(63)
    .regex(SLUG_PATTERN, message)
    .refine((value) => !isReservedSlug(value), "This subdomain is reserved");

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
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().trim().optional().nullable(),
  price: z.number().positive("Price must be positive"),
  status: z.enum(LISTING_STATUSES).default("DRAFT"),
  images: z.array(httpUrl).default([]),
  features: listingFeaturesSchema,
  address: listingAddressSchema,
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  image: optionalHttpUrl,
});

// Only lead alerts are actually deliverable; the other toggles that used to live
// here were stored and never read, so they implied behaviour that did not exist.
export const notificationSettingsSchema = z.object({
  emailNewLead: z.boolean(),
});

export const inviteTeamMemberSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Invalid email address")),
  role: z.enum(TEAM_ROLES).default("agent"),
});

export const updateMemberRoleSchema = z.object({
  memberId: z.uuid(),
  role: z.enum(TEAM_ROLES),
});

const optionalColor = z.string().trim().regex(HEX_COLOR, "Invalid color").nullable().optional();
const optionalLength = z.string().trim().regex(CSS_LENGTH, "Invalid length").nullable().optional();

export const updateBrandingSchema = z.object({
  name: z.string().trim().min(1).optional(),
  logoUrl: optionalHttpUrl,
  primary: optionalColor,
  darkPrimary: optionalColor,
  accent: optionalColor,
  darkAccent: optionalColor,
  radius: optionalLength,
});

export const updateCompanySchema = z.object({
  name: z.string().trim().min(1).nullable().optional(),
  slug: slugField("Slug must be lowercase alphanumeric with hyphens").nullable().optional(),
  customDomain: z
    .string()
    .trim()
    .toLowerCase()
    .nullable()
    .optional()
    .refine(
      (value) => value == null || value === "" || DOMAIN_PATTERN.test(value),
      "Invalid custom domain",
    ),
  phone: z.string().trim().nullable().optional(),
  companyEmail: optionalEmail.nullable().optional(),
  website: optionalHttpUrl,
  address: z.string().trim().nullable().optional(),
  description: z.string().trim().nullable().optional(),
  socialFacebook: optionalHttpUrl,
  socialInstagram: optionalHttpUrl,
  socialTwitter: optionalHttpUrl,
  socialLinkedin: optionalHttpUrl,
});

export const onboardingSchema = z.object({
  agencyName: z.string().trim().min(1, "Agency name is required"),
  slug: slugField("Subdomain must be lowercase alphanumeric with hyphens"),
  phone: z.string().trim().optional(),
  email: optionalEmail.optional(),
  address: z.string().trim().optional(),
  website: optionalHttpUrl,
});

export const pipelineStagesSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(60),
      order: z.number().int().min(0),
    }),
  )
  .min(1, "At least one stage is required")
  .max(30)
  .refine(
    (stages) => new Set(stages.map((stage) => stage.name.toLowerCase())).size === stages.length,
    "Stage names must be unique",
  );

export type TenantBranding = z.infer<typeof tenantBrandingSchema>;
export type ListingFeatures = z.infer<typeof listingFeaturesSchema>;
export type ListingAddress = z.infer<typeof listingAddressSchema>;
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;
