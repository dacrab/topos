"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { contact } from "@/db/schema";
import { withTenant } from "@/lib/action-wrapper";
import { logAudit } from "@/lib/activity";
import { CONTACT_TYPES } from "@/lib/config";
import { db } from "@/lib/db";
import { type ActionResult, fail, ok, parseInput } from "@/lib/validation";

const contactSchema = z.object({
  id: z.string().min(1),
  firstName: z.string().trim().min(1, "First name is required"),
  lastName: z.string().trim().optional().nullable(),
  email: z.string().trim().pipe(z.email("Invalid email")).optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  type: z.enum(CONTACT_TYPES).default("LEAD"),
  notes: z.string().trim().optional().nullable(),
});

export async function updateContact(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const parsed = parseInput(contactSchema, {
      id: formData.get("contactId")?.toString() ?? "",
      firstName: formData.get("firstName"),
      lastName: formData.get("lastName"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      type: formData.get("type") || "LEAD",
      notes: formData.get("notes"),
    });
    if ("result" in parsed) return parsed.result;
    const { id, ...data } = parsed.data;

    const [updated] = await db
      .update(contact)
      .set({ ...data, email: data.email ?? null, lastName: data.lastName ?? null })
      .where(and(eq(contact.id, id), eq(contact.tenantId, tenantId)))
      .returning({ id: contact.id });
    if (!updated) return fail(t("notFound"));

    await logAudit({ tenantId, action: "UPDATE", entity: "contact", entityId: id });
    revalidatePath("/contacts");
    return ok(t("contactUpdated"));
  });
}

export async function deleteContact(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const id = formData.get("contactId")?.toString();
    if (!id) return fail(t("notFound"));

    const [deleted] = await db
      .delete(contact)
      .where(and(eq(contact.id, id), eq(contact.tenantId, tenantId)))
      .returning({ id: contact.id });
    if (!deleted) return fail(t("notFound"));

    await logAudit({ tenantId, action: "DELETE", entity: "contact", entityId: id });
    revalidatePath("/contacts");
    return ok(t("contactDeleted"));
  });
}
