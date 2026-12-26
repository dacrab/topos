"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { apiKey, webhook } from "@/db/schema";
import { withTenant } from "@/lib/action-wrapper";
import { db } from "@/lib/db";
import { planFeatureError } from "@/lib/plans";
import { type ActionResult, fail, ok, parseInput } from "@/lib/validation";
import { WEBHOOK_EVENTS } from "@/lib/webhook";

function isPublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      host === "localhost" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return false;
    }
    if (host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("169.254.")) {
      return false;
    }
    if (host.startsWith("127.") || host.startsWith("0.")) return false;
    return !/^172\.(1[6-9]|2\d|3[01])\./.test(host);
  } catch {
    return false;
  }
}

const webhookInputSchema = z.object({
  url: z.string().url().refine(isPublicHttpsUrl, "Webhook URL must be a public HTTPS URL"),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1, "Select at least one event"),
});

export async function generateApiKey(formData: FormData) {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const name = formData.get("name")?.toString().trim();
      if (!name) return fail(t("nameRequired"));

      const locked = await planFeatureError(tenantId, "apiAccess");
      if (locked) return fail(locked);

      const key = `tok_${crypto.randomUUID().replace(/-/g, "")}`;
      await db.insert(apiKey).values({ key, name, tenantId });
      revalidatePath("/settings/api");
      return {
        success: true,
        message: t("apiKeyCreated"),
        data: { key },
      } as const;
    },
    { admin: true },
  );
}

export async function deleteApiKey(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const id = formData.get("id")?.toString();
      if (!id) return fail(t("idRequired"));
      await db.delete(apiKey).where(and(eq(apiKey.id, id), eq(apiKey.tenantId, tenantId)));
      revalidatePath("/settings/api");
      return ok(t("apiKeyDeleted"));
    },
    { admin: true },
  );
}

export async function createWebhook(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const parsed = parseInput(webhookInputSchema, {
        url: formData.get("url")?.toString().trim() ?? "",
        events: formData.getAll("events").map(String),
      });
      if ("result" in parsed) return parsed.result;

      const secret = `whsec_${crypto.randomUUID().replace(/-/g, "")}`;
      await db
        .insert(webhook)
        .values({ url: parsed.data.url, events: parsed.data.events, secret, tenantId });
      revalidatePath("/settings/api");
      return ok(t("webhookCreated"));
    },
    { admin: true },
  );
}

export async function deleteWebhook(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const id = formData.get("id")?.toString();
      if (!id) return fail(t("idRequired"));
      await db.delete(webhook).where(and(eq(webhook.id, id), eq(webhook.tenantId, tenantId)));
      revalidatePath("/settings/api");
      return ok(t("webhookDeleted"));
    },
    { admin: true },
  );
}

export async function toggleWebhook(formData: FormData): Promise<ActionResult> {
  return withTenant(
    async ({ tenantId }) => {
      const t = await getTranslations("Actions");
      const id = formData.get("id")?.toString();
      if (!id) return fail(t("idRequired"));
      const [existing] = await db
        .select()
        .from(webhook)
        .where(and(eq(webhook.id, id), eq(webhook.tenantId, tenantId)))
        .limit(1);
      if (!existing) return fail(t("webhookNotFound"));
      await db
        .update(webhook)
        .set({ active: !existing.active })
        .where(and(eq(webhook.id, id), eq(webhook.tenantId, tenantId)));
      revalidatePath("/settings/api");
      return ok(t(existing.active ? "webhookDisabled" : "webhookEnabled"));
    },
    { admin: true },
  );
}
