"use client";

import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { uploadDocument } from "@/app/(dashboard)/documents/actions";
import { Dropdown } from "@/components/ui/dropdown";
import { Label } from "@/components/ui/form";
import { InlineForm } from "@/components/ui/inline-form";
import { ALLOWED_DOCUMENT_TYPES, DOCUMENT_TYPES } from "@/lib/config";
import { DOCUMENT_TYPE_LABELS, labelOptions } from "@/lib/labels";

export function UploadDocumentForm() {
  const t = useTranslations("Documents");

  return (
    <InlineForm
      trigger={
        <>
          <Upload className="w-4 h-4" />
          {t("uploadDocument")}
        </>
      }
      cancelLabel={t("cancel")}
      submitLabel={t("upload")}
      submittingLabel={t("uploading")}
      onSubmit={uploadDocument}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="file">{t("file")}</Label>
          <input
            id="file"
            name="file"
            type="file"
            required
            accept={ALLOWED_DOCUMENT_TYPES.join(",")}
            className="text-sm"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="type">{t("type")}</Label>
          <Dropdown
            name="type"
            defaultValue="other"
            options={labelOptions(DOCUMENT_TYPES, DOCUMENT_TYPE_LABELS, t)}
          />
        </div>
      </div>
    </InlineForm>
  );
}
