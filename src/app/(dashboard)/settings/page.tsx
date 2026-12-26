import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ProfileForm } from "@/components/settings/ProfileForm";
import { SectionHeader } from "@/components/ui/page";
import { user } from "@/db/schema";
import { getMembership, requireTenant } from "@/lib/action-wrapper";
import { db } from "@/lib/db";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = (): Promise<Metadata> => pageMetadata("Settings");

export default async function ProfileSettingsPage() {
  const t = await getTranslations("Settings");
  const { userId, tenantId } = await requireTenant();

  const [currentUserRow, member] = await Promise.all([
    db.select().from(user).where(eq(user.id, userId)).limit(1),
    getMembership(userId, tenantId),
  ]);

  const currentUser = currentUserRow[0];

  if (!currentUser) notFound();

  return (
    <div className="space-y-6">
      <SectionHeader title={t("profile")} description={t("profileDesc")} />
      <ProfileForm currentUser={{ ...currentUser, teamRole: member?.role ?? null }} />
    </div>
  );
}
