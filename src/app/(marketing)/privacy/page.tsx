import type { Metadata } from "next";
import { LegalPage } from "@/components/common/LegalPage";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = (): Promise<Metadata> => pageMetadata("Pages", "privacyTitle");

export default function PrivacyPage() {
  return (
    <LegalPage
      titleKey="privacyTitle"
      subtitleKey="privacySubtitle"
      introKey="privacyIntro"
      sections={[
        { titleKey: "dataCollection", descKey: "dataCollectionDesc" },
        { titleKey: "dataUsage", descKey: "dataUsageDesc" },
        { titleKey: "dataProtection", descKey: "dataProtectionDesc" },
      ]}
    />
  );
}
