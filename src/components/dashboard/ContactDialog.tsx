"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { deleteContact, updateContact } from "@/app/(dashboard)/contacts/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/dropdown";
import { FormField } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { CONTACT_TYPES } from "@/lib/config";

export type ContactSeed = {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  type: string;
  notes: string | null;
};

export function ContactDialog({ contact }: { contact: ContactSeed }) {
  const t = useTranslations("Contacts");
  const tc = useTranslations("Common");
  const router = useRouter();
  const [open, setOpen] = useState(false);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    void updateContact(formData).then((result) => {
      toast[result.success ? "success" : "error"](result.message);
      if (result.success) {
        setOpen(false);
        router.refresh();
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="text-xs text-muted-foreground underline-offset-2 hover:text-accent hover:underline">
        {tc("edit")}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[520px]">
        <div className="mb-5 border-b-2 border-foreground/85 pb-3">
          <DialogTitle className="card-title">{t("editContact")}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">
            {t("editContactDesc")}
          </DialogDescription>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input type="hidden" name="contactId" value={contact.id} />

          <div className="grid grid-cols-2 gap-3">
            <FormField id="firstName" label={t("firstName")}>
              <Input id="firstName" name="firstName" required defaultValue={contact.firstName} />
            </FormField>
            <FormField id="lastName" label={t("lastName")}>
              <Input id="lastName" name="lastName" defaultValue={contact.lastName ?? ""} />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField id="email" label={t("email")}>
              <Input id="email" name="email" type="email" defaultValue={contact.email ?? ""} />
            </FormField>
            <FormField id="phone" label={t("phone")}>
              <Input id="phone" name="phone" defaultValue={contact.phone ?? ""} />
            </FormField>
          </div>

          <FormField id="type" label={t("type")}>
            <Dropdown
              name="type"
              defaultValue={contact.type}
              options={CONTACT_TYPES.map((value) => ({
                value,
                label: t(value.toLowerCase()),
              }))}
            />
          </FormField>

          <FormField id="notes" label={t("notes")}>
            <Textarea id="notes" name="notes" rows={3} defaultValue={contact.notes ?? ""} />
          </FormField>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <ConfirmDelete
              id={contact.id}
              fieldName="contactId"
              label={`${contact.firstName} ${contact.lastName ?? ""}`.trim()}
              onDelete={deleteContact}
            />
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" variant="default">
              {tc("save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
