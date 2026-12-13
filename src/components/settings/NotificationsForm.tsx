"use client";

import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { Mail, Megaphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { updateNotifications } from "@/app/(dashboard)/settings/actions";
import { FormSubmitButton } from "@/components/ui/form";
import { FormSection, InfoBox } from "@/components/ui/page";
import { useFormAction } from "@/hooks/useFormAction";
import type { NotificationSettings } from "@/lib/types";

function ToggleItem({
  name,
  label,
  description,
  defaultChecked,
}: {
  name: string;
  label: string;
  description?: string;
  defaultChecked?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border py-4 transition-colors">
      <div className="space-y-1">
        <span className="text-sm font-medium text-foreground">{label}</span>
        {description && (
          <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      <BaseSwitch.Root
        name={name}
        defaultChecked={defaultChecked}
        className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center border border-input bg-muted transition-colors data-[checked]:border-primary data-[checked]:bg-primary"
      >
        <BaseSwitch.Thumb className="block h-3.5 w-3.5 translate-x-[3px] bg-background transition-transform data-[checked]:translate-x-[19px]" />
      </BaseSwitch.Root>
    </div>
  );
}

type NotificationsFormProps = {
  settings: NotificationSettings;
  userEmail: string;
  tenantName: string;
};

export function NotificationsForm({ settings, userEmail, tenantName }: NotificationsFormProps) {
  const t = useTranslations("Notifications");
  const { isPending, run } = useFormAction();

  return (
    <form action={run(updateNotifications)} className="max-w-2xl space-y-6">
      <FormSection
        title={t("emailNotifications")}
        description={t("emailNotificationsDesc")}
        icon={<Mail className="h-4 w-4" />}
      >
        <p className="border-l-2 border-border px-3 py-2 text-xs text-muted-foreground">
          {t("emailSentTo", { email: userEmail })}
        </p>
        <div className="border-t border-border">
          <ToggleItem
            name="emailNewLead"
            label={t("newLead")}
            description={t("newLeadDesc")}
            defaultChecked={settings.emailNewLead ?? false}
          />
          <ToggleItem
            name="emailNewOffer"
            label={t("newOffer")}
            description={t("newOfferDesc")}
            defaultChecked={settings.emailNewOffer ?? false}
          />
          <ToggleItem
            name="emailListingUpdate"
            label={t("listingUpdates")}
            description={t("listingUpdatesDesc")}
            defaultChecked={settings.emailListingUpdate ?? false}
          />
          <ToggleItem
            name="emailWeeklyDigest"
            label={t("weeklyDigest")}
            description={t("weeklyDigestDesc")}
            defaultChecked={settings.emailWeeklyDigest ?? false}
          />
        </div>
      </FormSection>

      <FormSection
        title={t("marketingUpdates")}
        description={t("marketingUpdatesDesc")}
        icon={<Megaphone className="h-4 w-4" />}
      >
        <ToggleItem
          name="marketingEmails"
          label={t("marketingEmails")}
          description={t("marketingEmailsDesc")}
          defaultChecked={settings.marketingEmails ?? false}
        />
      </FormSection>

      <InfoBox title={t("notificationScope")}>
        <p className="text-sm text-muted-foreground">
          {t("scopeDesc")} <span className="font-medium text-foreground">{tenantName}</span>
        </p>
      </InfoBox>

      <FormSubmitButton
        isPending={isPending}
        pendingLabel={t("saving")}
        idleLabel={t("savePreferences")}
      />
    </form>
  );
}
