import { DEAL_STAGES } from "./config";

export type PipelineStage = { name: string; order: number };

/** Returns the tenant's ordered pipeline, falling back to the default deal stages. */
export function pipelineStages(custom: PipelineStage[] | null | undefined): PipelineStage[] {
  if (!custom?.length) return DEAL_STAGES.map((name, order) => ({ name, order }));
  return [...custom]
    .sort((a, b) => a.order - b.order)
    .map((stage, order) => ({
      ...stage,
      order,
    }));
}
