import { describe, expect, it } from "vitest";
import { DEAL_STAGES } from "@/lib/config";
import { pipelineStages } from "@/lib/pipeline";

describe("pipelineStages", () => {
  it("falls back to the default stages ordered by index", () => {
    const stages = pipelineStages(null);
    expect(stages).toEqual(DEAL_STAGES.map((name, order) => ({ name, order })));
    expect(pipelineStages([])).toEqual(stages);
  });

  it("sorts custom stages by order and renumbers them consecutively", () => {
    expect(
      pipelineStages([
        { name: "won", order: 10 },
        { name: "new", order: 2 },
        { name: "viewing", order: 5 },
      ]),
    ).toEqual([
      { name: "new", order: 0 },
      { name: "viewing", order: 1 },
      { name: "won", order: 2 },
    ]);
  });
});
