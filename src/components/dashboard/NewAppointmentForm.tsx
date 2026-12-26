"use client";

import { useTranslations } from "next-intl";
import { createAppointment } from "@/app/(dashboard)/appointments/actions";
import { Dropdown } from "@/components/ui/dropdown";
import { FormField } from "@/components/ui/form";
import { InlineForm } from "@/components/ui/inline-form";
import { Input } from "@/components/ui/input";
import { APPOINTMENT_TYPES, RECURRENCE_OPTIONS } from "@/lib/config";
import { APPOINTMENT_TYPE_LABELS, labelOptions, RECURRENCE_LABELS } from "@/lib/labels";
import { isOneOf } from "@/lib/utils";

export function NewAppointmentForm() {
  const t = useTranslations("Appointments");

  function handleSubmit(formData: FormData) {
    const type = formData.get("type")?.toString();
    const recurrence = formData.get("recurrence")?.toString() || null;
    return createAppointment({
      title: formData.get("title")?.toString() ?? "",
      type: isOneOf(APPOINTMENT_TYPES, type) ? type : "viewing",
      startAt: new Date(formData.get("startAt")?.toString() ?? ""),
      endAt: new Date(formData.get("endAt")?.toString() ?? ""),
      notes: formData.get("notes")?.toString() || null,
      recurrence: isOneOf(RECURRENCE_OPTIONS, recurrence) ? recurrence : null,
    });
  }

  return (
    <InlineForm
      trigger={t("newAppointment")}
      cancelLabel={t("cancel")}
      submitLabel={t("create")}
      submittingLabel={t("creating")}
      onSubmit={handleSubmit}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField id="title" label={t("titleCol")}>
          <Input id="title" name="title" required placeholder={t("titlePlaceholder")} />
        </FormField>
        <FormField id="type" label={t("type")}>
          <Dropdown
            name="type"
            defaultValue="viewing"
            options={labelOptions(APPOINTMENT_TYPES, APPOINTMENT_TYPE_LABELS, t)}
          />
        </FormField>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField id="startAt" label={t("start")}>
          <Input id="startAt" name="startAt" type="datetime-local" required />
        </FormField>
        <FormField id="endAt" label={t("end")}>
          <Input id="endAt" name="endAt" type="datetime-local" required />
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <FormField id="recurrence" label={t("recurrence")}>
          <Dropdown
            name="recurrence"
            placeholder={t("oneTime")}
            options={[
              { value: "", label: t("oneTime") },
              ...labelOptions(RECURRENCE_OPTIONS, RECURRENCE_LABELS, t),
            ]}
          />
        </FormField>
        <FormField id="notes" label={t("notes")}>
          <Input id="notes" name="notes" placeholder={t("notesPlaceholder")} />
        </FormField>
      </div>
    </InlineForm>
  );
}
