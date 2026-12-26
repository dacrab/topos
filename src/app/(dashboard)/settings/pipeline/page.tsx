import { getTranslations } from "next-intl/server";
import { SectionHeader } from "@/components/ui/page";
import { requireTenant } from "@/lib/action-wrapper";
import { pipelineStages } from "@/lib/pipeline";
import { PipelineEditor } from "./editor";

export default async function PipelineSettingsPage() {
  const t = await getTranslations("Pipeline");
  const { tenant } = await requireTenant();

  const stages = pipelineStages(tenant.pipelineStages);

  return (
    <div className="space-y-6">
      <SectionHeader title={t("title")} description={t("subtitle")} />
      <PipelineEditor initialStages={stages} />
    </div>
  );
}
