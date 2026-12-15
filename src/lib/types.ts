import { TEAM_ROLES } from "./config";

export const NON_OWNER_ROLES = TEAM_ROLES.filter((r) => r !== "owner");

export type ActionResult<T = unknown> = { success: boolean; message: string; data?: T };

export type TenantBranding = {
  primary?: string | null | undefined;
  darkPrimary?: string | null | undefined;
  accent?: string | null | undefined;
  darkAccent?: string | null | undefined;
  radius?: string | null | undefined;
  phone?: string | null | undefined;
  email?: string | null | undefined;
  website?: string | null | undefined;
  address?: string | null | undefined;
  description?: string | null | undefined;
  socialFacebook?: string | null | undefined;
  socialInstagram?: string | null | undefined;
  socialTwitter?: string | null | undefined;
  socialLinkedin?: string | null | undefined;
};

export type ListingFeatures = {
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  yearBuilt: number | null;
  propertyType: string;
  listingType: string;
  amenities: string[];
};

export type ListingAddress = {
  street: string | null;
  city: string | null;
  area: string | null;
  postalCode: string | null;
};

export type NotificationSettings = {
  emailNewLead: boolean;
  emailNewOffer: boolean;
  emailListingUpdate: boolean;
  emailWeeklyDigest: boolean;
  marketingEmails: boolean;
};

export type TeamMemberData = {
  member: { id: string; role: string };
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  };
};

export type InvitationData = {
  id: string;
  email: string;
  role: string;
  expiresAt: Date;
};

export const UPLOAD_TYPES = ["listing", "logo", "user"] as const;
export type UploadType = (typeof UPLOAD_TYPES)[number];
