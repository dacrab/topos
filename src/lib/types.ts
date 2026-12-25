import { TEAM_ROLES } from "./config";

export type {
  ListingAddress,
  ListingFeatures,
  NotificationSettings,
  TenantBranding,
} from "./validation";

export const NON_OWNER_ROLES = TEAM_ROLES.filter((r) => r !== "owner");

export type ActionResult<T = unknown> = { success: boolean; message: string; data?: T };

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
