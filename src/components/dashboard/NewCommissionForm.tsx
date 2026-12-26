"use client";

import { useTranslations } from "next-intl";
import { createCommission } from "@/app/(dashboard)/commissions/actions";
import { Dropdown } from "@/components/ui/dropdown";
import { FormField } from "@/components/ui/form";
import { InlineForm } from "@/components/ui/inline-form";
import { Input } from "@/components/ui/input";
import { COMMISSION_TYPES } from "@/lib/config";
import { COMMISSION_TYPE_LABELS, labelOptions } from "@/lib/labels";
import { isOneOf } from "@/lib/utils";

type Option = { value: string; label: string };

export function NewCommissionForm({ deals, agents }: { deals: Option[]; agents: Option[] }) {
  const t = useTranslations("Commissions");

  function handleSubmit(formData: FormData) {
    const type = formData.get("type")?.toString();
    return createCommission({
      dealId: formData.get("dealId")?.toString() ?? "",
      agentId: formData.get("agentId")?.toString() ?? "",
      amount: Number(formData.get("amount")) || 0,
      type: isOneOf(COMMISSION_TYPES, type) ? type : "listing_side",
    });
  }

  return (
    <InlineForm
      trigger={t("recordCommission")}
      cancelLabel={t("cancel")}
      submitLabel={t("save")}
      submittingLabel={t("saving")}
      onSubmit={handleSubmit}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormField id="dealId" label={t("deal")}>
          <Dropdown name="dealId" placeholder={t("selectDeal")} options={deals} />
        </FormField>
        <FormField id="agentId" label={t("agent")}>
          <Dropdown name="agentId" placeholder={t("selectAgent")} options={agents} />
        </FormField>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormField id="amount" label={t("amount")}>
          <Input id="amount" name="amount" type="number" min="0" required placeholder="0" />
        </FormField>
        <FormField id="type" label={t("type")}>
          <Dropdown
            name="type"
            defaultValue="listing_side"
            options={labelOptions(COMMISSION_TYPES, COMMISSION_TYPE_LABELS, t)}
          />
        </FormField>
      </div>
    </InlineForm>
  );
}
