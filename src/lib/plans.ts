import { count, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { listing, teamMember, tenant } from "@/db/schema";
import type { TenantPlan } from "./config";
import { db } from "./db";
import { polarProductsEnv } from "./env";

export type Plan = {
  id: TenantPlan;
  nameKey: string;
  price: number;
  descriptionKey: string;
  features: string[];
  limits: { listings: number; teamMembers: number };
  productId?: string | undefined;
  recommended?: boolean | undefined;
};

const { POLAR_PRODUCT_ID_PRO, POLAR_PRODUCT_ID_ENTERPRISE } = polarProductsEnv();

const FREE_PLAN: Plan = {
  id: "free",
  nameKey: "freeName",
  price: 0,
  descriptionKey: "freeDescription",
  features: [
    "freeFeatureListings",
    "freeFeatureAnalytics",
    "freeFeatureSupport",
    "freeFeatureTeam",
  ],
  limits: { listings: 5, teamMembers: 1 },
};

// A limit of -1 means unlimited.
export const PLANS: readonly Plan[] = [
  FREE_PLAN,
  {
    id: "pro",
    nameKey: "proName",
    price: 29,
    descriptionKey: "proDescription",
    features: [
      "proFeatureListings",
      "proFeatureAnalytics",
      "proFeatureSupport",
      "proFeatureTeam",
      "proFeatureDomain",
      "proFeatureApi",
    ],
    limits: { listings: -1, teamMembers: 5 },
    productId: POLAR_PRODUCT_ID_PRO,
    recommended: true,
  },
  {
    id: "enterprise",
    nameKey: "enterpriseName",
    price: 99,
    descriptionKey: "enterpriseDescription",
    features: [
      "enterpriseFeatureEverything",
      "enterpriseFeatureTeam",
      "enterpriseFeatureBranding",
      "enterpriseFeatureSupport",
      "enterpriseFeatureSla",
      "enterpriseFeatureIntegrations",
    ],
    limits: { listings: -1, teamMembers: -1 },
    productId: POLAR_PRODUCT_ID_ENTERPRISE,
  },
];

export function getPlan(id: string | null | undefined): Plan {
  return PLANS.find((plan) => plan.id === id) ?? FREE_PLAN;
}

type PlanResource = "listings" | "teamMembers";

export type PlanLimitHit = {
  planId: TenantPlan;
  planNameKey: string;
  limit: number;
  resource: PlanResource;
};

export async function checkPlanLimit(
  tenantId: string,
  resource: PlanResource,
  extraCount = 0,
): Promise<PlanLimitHit | null> {
  const [found, usage] = await Promise.all([
    db.select({ plan: tenant.plan }).from(tenant).where(eq(tenant.id, tenantId)).limit(1),
    resource === "listings"
      ? db.select({ count: count() }).from(listing).where(eq(listing.tenantId, tenantId))
      : db.select({ count: count() }).from(teamMember).where(eq(teamMember.tenantId, tenantId)),
  ]);

  const plan = getPlan(found[0]?.plan);
  const limit = resource === "listings" ? plan.limits.listings : plan.limits.teamMembers;
  const used = (usage[0]?.count ?? 0) + extraCount;
  if (limit === -1 || used < limit) return null;

  return { planId: plan.id, planNameKey: plan.nameKey, limit, resource };
}

/** Returns the user-facing message when the plan limit is reached, otherwise null. */
export async function planLimitError(
  tenantId: string,
  resource: PlanResource,
  extraCount = 0,
): Promise<string | null> {
  const hit = await checkPlanLimit(tenantId, resource, extraCount);
  if (!hit) return null;

  const t = await getTranslations("Billing");
  return t(hit.resource === "listings" ? "listingLimit" : "memberLimit", {
    plan: t(hit.planNameKey),
    limit: hit.limit,
  });
}

export type PlanFeature = "customDomain" | "apiAccess";

/** Plans that include a given paid feature. */
const FEATURE_PLANS: Record<PlanFeature, readonly TenantPlan[]> = {
  customDomain: ["pro", "enterprise"],
  apiAccess: ["pro", "enterprise"],
};

/**
 * Returns a message when the tenant's plan does not include `feature`, else null.
 * The plan catalogue advertises these as paid, so they must actually be gated.
 */
export async function planFeatureError(
  tenantId: string,
  feature: PlanFeature,
): Promise<string | null> {
  const [found] = await db
    .select({ plan: tenant.plan })
    .from(tenant)
    .where(eq(tenant.id, tenantId))
    .limit(1);

  const plan = getPlan(found?.plan);
  if (FEATURE_PLANS[feature].includes(plan.id)) return null;

  const t = await getTranslations("Billing");
  return t("featureLocked", {
    feature: t(feature === "customDomain" ? "customDomain" : "apiAccess"),
  });
}
