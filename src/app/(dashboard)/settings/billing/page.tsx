import { count, eq } from "drizzle-orm";
import { CreditCard } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import {
  CancelSubscriptionForm,
  ManageBillingBtn,
  PlanCard,
} from "@/components/settings/BillingForms";
import { DividerHeading, Panel, SectionHeader } from "@/components/ui/page";
import { listing, teamMember } from "@/db/schema";
import { requireTenant } from "@/lib/action-wrapper";
import { db } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/format";
import { getPlan, PLANS } from "@/lib/plans";

function UsageStat({
  label,
  value,
  progress,
}: {
  label: string;
  value: string | number;
  progress?: number | undefined;
}) {
  return (
    <div className="border-l border-border pl-4 first:border-l-0 first:pl-0">
      <div className="meta-caps text-muted-foreground">{label}</div>
      <div className="mt-1.5 font-display text-xl tabular-nums text-foreground">{value}</div>
      {progress !== undefined && (
        <div className="mt-3 h-1 overflow-hidden bg-muted">
          <div
            className="h-full bg-accent transition-[width] duration-500"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
    </div>
  );
}

export default async function BillingSettingsPage() {
  const t = await getTranslations("Settings");
  const tb = await getTranslations("Billing");
  const locale = await getLocale();
  const { tenant } = await requireTenant();

  const [[listingCount], [memberCount]] = await Promise.all([
    db.select({ count: count() }).from(listing).where(eq(listing.tenantId, tenant.id)),
    db.select({ count: count() }).from(teamMember).where(eq(teamMember.tenantId, tenant.id)),
  ]);

  const plan = getPlan(tenant.plan);
  const listingsUsed = listingCount?.count ?? 0;
  const membersUsed = memberCount?.count ?? 0;
  const listingsLimit = plan.limits.listings;
  const membersLimit = plan.limits.teamMembers;

  const percent = (used: number, limit: number) =>
    limit === -1 ? undefined : Math.round((used / limit) * 100);

  return (
    <div className="space-y-8">
      <SectionHeader title={t("billingTitle")} description={t("billingDesc")} />

      <Panel
        title={tb(plan.nameKey)}
        description={`${tenant.name} · ${tenant.status}`}
        icon={<CreditCard className="h-4 w-4" />}
        action={tenant.polarCustomerId ? <ManageBillingBtn /> : null}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="label-caps mb-2">{tb("currentPlan")}</p>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-4xl leading-none tracking-[-0.03em] tabular-nums">
                {plan.price > 0 ? formatCurrency(plan.price, false, locale) : tb("freeName")}
              </span>
              {plan.price > 0 && (
                <span className="meta-caps text-muted-foreground">/{tb("month")}</span>
              )}
            </div>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">{tb(plan.descriptionKey)}</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-6 border-t border-border pt-6 sm:grid-cols-4">
          <UsageStat
            label={t("listingsUsed")}
            value={`${listingsUsed} / ${listingsLimit === -1 ? "∞" : listingsLimit}`}
            {...(percent(listingsUsed, listingsLimit) !== undefined
              ? { progress: percent(listingsUsed, listingsLimit) }
              : {})}
          />
          <UsageStat
            label={t("teamMembers")}
            value={`${membersUsed} / ${membersLimit === -1 ? "∞" : membersLimit}`}
            {...(percent(membersUsed, membersLimit) !== undefined
              ? { progress: percent(membersUsed, membersLimit) }
              : {})}
          />
          <UsageStat label={t("billingCycle")} value={t("monthly")} />
          <UsageStat
            label={t("nextBilling")}
            value={tenant.currentPeriodEnd ? formatDate(tenant.currentPeriodEnd, locale) : "—"}
          />
        </div>
      </Panel>

      <div className="space-y-4">
        <DividerHeading title={t("availablePlans")} />
        <div className="grid gap-6 md:grid-cols-3">
          {PLANS.map((p) => (
            <PlanCard key={p.id} plan={p} currentPlan={plan.id} />
          ))}
        </div>
      </div>

      <CancelSubscriptionForm currentPlan={plan.id} />
    </div>
  );
}
