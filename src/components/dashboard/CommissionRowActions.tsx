"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import { deleteCommission, markCommissionPaid } from "@/app/(dashboard)/commissions/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import type { ActionResult } from "@/lib/validation";

export function CommissionRowActions({
  id,
  status,
  label,
}: {
  id: string;
  status: string;
  label: string;
}) {
  const t = useTranslations("Common");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function markPaid() {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("commissionId", id);
      const result: ActionResult = await markCommissionPaid(formData);
      toast[result.success ? "success" : "error"](result.message);
      if (result.success) router.refresh();
    });
  }

  return (
    <span className="inline-flex items-center gap-1">
      {status !== "paid" && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isPending}
          className="h-8 text-xs"
          onClick={markPaid}
        >
          {t("markPaid")}
        </Button>
      )}
      <ConfirmDelete id={id} fieldName="commissionId" label={label} onDelete={deleteCommission} />
    </span>
  );
}
