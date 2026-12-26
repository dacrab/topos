"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/validation";

/**
 * Two-step destructive control. Confirmation happens inline rather than via
 * window.confirm so the action stays keyboard-accessible and styled.
 */
export function ConfirmDelete({
  id,
  idField,
  onDelete,
  label,
  fieldName = "id",
}: {
  id: string;
  idField?: string;
  onDelete: (formData: FormData) => Promise<ActionResult>;
  label: string;
  fieldName?: string;
}) {
  const t = useTranslations("Common");
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  const field = idField ?? fieldName;

  function run() {
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set(field, id);
        const result = await onDelete(formData);
        toast[result.success ? "success" : "error"](result.message);
        if (!result.success) setConfirming(false);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("somethingWentWrong"));
        setConfirming(false);
      }
    });
  }

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`${t("delete")}: ${label}`}
        className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        onClick={() => setConfirming(true)}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    );
  }

  return (
    <span className="inline-flex items-center gap-1">
      <Button type="button" variant="destructive" size="sm" disabled={isPending} onClick={run}>
        {isPending ? t("saving") : t("confirm")}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={isPending}
        onClick={() => setConfirming(false)}
      >
        {t("cancel")}
      </Button>
    </span>
  );
}
