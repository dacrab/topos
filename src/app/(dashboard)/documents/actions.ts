"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { contact, deal, document, listing } from "@/db/schema";
import { withTenant } from "@/lib/action-wrapper";
import { checkRefs, logActivity, logAudit } from "@/lib/activity";
import { ALLOWED_DOCUMENT_TYPES, DOCUMENT_TYPES, MAX_FILE_SIZE } from "@/lib/config";
import { db } from "@/lib/db";
import { deleteObjectByUrl, storageKey, uploadToR2 } from "@/lib/r2";
import { type ActionResult, fail, ok, parseInput } from "@/lib/validation";

const uploadDocumentSchema = z.object({
  type: z.enum(DOCUMENT_TYPES),
  dealId: z.string().optional(),
  listingId: z.string().optional(),
  contactId: z.string().optional(),
});

function validateUploadFile(
  formData: FormData,
): File | "noFileProvided" | "fileTooLarge" | "fileTypeNotAllowed" {
  const entry = formData.get("file");
  const file = entry instanceof File ? entry : null;
  if (!file) return "noFileProvided";
  if (file.size > MAX_FILE_SIZE) return "fileTooLarge";
  if (!ALLOWED_DOCUMENT_TYPES.includes(file.type)) return "fileTypeNotAllowed";
  return file;
}

export async function uploadDocument(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ userId, tenantId }) => {
    const t = await getTranslations("Actions");
    const file = validateUploadFile(formData);
    if (typeof file === "string") return fail(t(file));

    const parsed = parseInput(uploadDocumentSchema, {
      type: formData.get("type")?.toString() ?? "",
      dealId: formData.get("dealId")?.toString() || undefined,
      listingId: formData.get("listingId")?.toString() || undefined,
      contactId: formData.get("contactId")?.toString() || undefined,
    });
    if ("result" in parsed) return parsed.result;

    const missing = await checkRefs(tenantId, [
      { table: deal, id: parsed.data.dealId, label: t("entityDeal") },
      { table: listing, id: parsed.data.listingId, label: t("entityListing") },
      { table: contact, id: parsed.data.contactId, label: t("entityContact") },
    ]);
    if (missing) return fail(t("notFoundInWorkspace", { entity: missing }));

    const buffer = Buffer.from(await file.arrayBuffer());
    const key = storageKey(tenantId, "documents", file.name);
    const url = await uploadToR2(key, buffer, file.type);
    const v = parsed.data;
    const [created] = await db
      .insert(document)
      .values({
        name: file.name,
        url,
        type: v.type,
        size: file.size,
        dealId: v.dealId ?? null,
        listingId: v.listingId ?? null,
        contactId: v.contactId ?? null,
        uploadedBy: userId,
        tenantId,
      })
      .returning();

    await logActivity({
      tenantId,
      type: "DOCUMENT_ADDED",
      title: `Document uploaded: ${file.name}`,
    });
    await logAudit({ tenantId, action: "CREATE", entity: "document", entityId: created?.id });

    revalidatePath("/documents");
    return ok(t("documentUploaded"));
  });
}

export async function deleteDocument(formData: FormData): Promise<ActionResult> {
  return withTenant(async ({ tenantId }) => {
    const t = await getTranslations("Actions");
    const id = formData.get("documentId")?.toString();
    if (!id) return fail(t("notFound"));

    const [removed] = await db
      .delete(document)
      .where(and(eq(document.id, id), eq(document.tenantId, tenantId)))
      .returning({ id: document.id, url: document.url });
    if (!removed) return fail(t("notFound"));

    // The row is gone either way; a storage failure must not resurrect it.
    await deleteObjectByUrl(removed.url).catch(() => undefined);
    await logAudit({ tenantId, action: "DELETE", entity: "document", entityId: id });
    revalidatePath("/documents");
    return ok(t("documentDeleted"));
  });
}
