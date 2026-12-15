import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTenant } from "@/lib/getTenant";

type QueryInfo = {
  sql: string;
  params: unknown[];
};

const state = vi.hoisted(() => ({
  conditions: [] as QueryInfo[],
  rows: [] as unknown[],
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, cache: (fn: unknown) => fn };
});

vi.mock("@/lib/db", async () => {
  const { PgDialect } = await import("drizzle-orm/pg-core");
  const dialect = new PgDialect();
  return {
    db: {
      select: () => ({
        from: () => ({
          where: (condition: unknown) => {
            const compiled = dialect.sqlToQuery(condition as never);
            state.conditions.push({
              sql: compiled.sql,
              params: compiled.params as unknown[],
            });
            return {
              limit: async () => state.rows,
            };
          },
        }),
      }),
    },
  };
});

beforeEach(() => {
  state.conditions = [];
  state.rows = [];
});

describe("getTenant", () => {
  it("matches dotted identifiers against customDomain only", async () => {
    state.rows = [
      {
        id: "tenant-1",
        name: "Broker",
        slug: "broker",
        customDomain: "broker.com",
        branding: { primary: "#0d5c6b" },
        pipelineStages: [{ name: "new", order: 0 }],
      },
    ];

    const found = await getTenant("  Broker.COM  ");
    expect(found?.id).toBe("tenant-1");
    expect(found?.branding).toEqual({ primary: "#0d5c6b" });
    expect(found?.pipelineStages).toEqual([{ name: "new", order: 0 }]);

    const [query] = state.conditions;
    expect(query?.sql).toContain('"tenant"."customDomain"');
    expect(query?.sql).not.toContain('"tenant"."slug"');
    expect(query?.params).toEqual(["broker.com"]);
  });

  it("matches hostnames without dots against slug", async () => {
    state.rows = [{ id: "tenant-2", name: "Acme", slug: "acme" }];
    const found = await getTenant("ACME");
    expect(found?.id).toBe("tenant-2");

    const [query] = state.conditions;
    expect(query?.sql).toContain('"tenant"."slug"');
    expect(query?.sql).not.toContain('"tenant"."customDomain"');
    expect(query?.params).toEqual(["acme"]);
  });

  it("returns undefined without querying for blank identifiers", async () => {
    await expect(getTenant("   ")).resolves.toBeUndefined();
    expect(state.conditions).toHaveLength(0);
  });

  it("returns undefined when no tenant matches", async () => {
    state.rows = [];
    await expect(getTenant("missing")).resolves.toBeUndefined();
  });
});
