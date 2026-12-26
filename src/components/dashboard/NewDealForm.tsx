"use client";

import { useTranslations } from "next-intl";
import { createDeal } from "@/app/(dashboard)/deals/actions";
import { Dropdown } from "@/components/ui/dropdown";
import { FormField } from "@/components/ui/form";
import { InlineForm } from "@/components/ui/inline-form";
import { Input } from "@/components/ui/input";

export function NewDealForm({ stages }: { stages: { name: string; order: number }[] }) {
  const t = useTranslations("Deals");
  const firstStage = stages[0]?.name ?? "new";

  function handleSubmit(formData: FormData) {
    const price = Number(formData.get("price"));
    return createDeal({
      name: formData.get("name")?.toString() ?? "",
      stage: formData.get("stage")?.toString() ?? firstStage,
      status: "active" as const,
      price: Number.isFinite(price) && price > 0 ? price : undefined,
    });
  }

  return (
    <InlineForm
      trigger={t("newDeal")}
      cancelLabel={t("cancel")}
      submitLabel={t("create")}
      submittingLabel={t("creating")}
      onSubmit={handleSubmit}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <FormField id="name" label={t("dealName")}>
          <Input id="name" name="name" required placeholder={t("dealNamePlaceholder")} />
        </FormField>
        <FormField id="stage" label={t("stage")}>
          <Dropdown
            name="stage"
            defaultValue={firstStage}
            options={stages.map((s) => ({
              value: s.name,
              label: s.name.replace(/_/g, " "),
            }))}
          />
        </FormField>
        <FormField id="price" label={t("price")}>
          <Input id="price" name="price" type="number" min="0" placeholder="0" />
        </FormField>
      </div>
    </InlineForm>
  );
}
