import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function pageMetadata(namespace: string, key = "title"): Promise<Metadata> {
  const t = await getTranslations(namespace);
  return { title: t(key) };
}
