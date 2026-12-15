import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/v1/listings/route";
import { apiKey, listing } from "@/db/schema";

type QueryInfo = {
  table: unknown;
  sql: string;
  params: unknown[];
  limit?: number | undefined;
  offset?: number | undefined;
};

const state = vi.hoisted(() => ({
  conditions: [] as QueryInfo[],
  updates: [] as { table: unknown; values: unknown; sql: string; params: unknown[] }[],
  selectHandler: (_info: QueryInfo): unknown[] => [],
}));

vi.mock("@/lib/db", async () => {
  const { PgDialect } = await import("drizzle-orm/pg-core");
  const dialect = new PgDialect();

  return {
    db: {
      select: () => ({
        from: (table: unknown) => {
          let info: QueryInfo = { table, sql: "", params: [] };
          const execute = () => Promise.resolve(state.selectHandler(info));
          const query = {
            where(condition: unknown) {
              const compiled = dialect.sqlToQuery(condition as never);
              info = {
                table,
                sql: compiled.sql,
                params: compiled.params as unknown[],
                limit: info.limit,
                offset: info.offset,
              };
              state.conditions.push(info);
              return query;
            },
            limit(value: number) {
              info.limit = value;
              return table === listing ? query : execute();
            },
            offset(value: number) {
              info.offset = value;
              return execute();
            },
          };
          return query;
        },
      }),
      update: (table: unknown) => ({
        set: (values: unknown) => ({
          where: (condition: unknown) => {
            const compiled = dialect.sqlToQuery(condition as never);
            state.updates.push({
              table,
              values,
              sql: compiled.sql,
              params: compiled.params as unknown[],
            });
            return Promise.resolve();
          },
        }),
      }),
    },
  };
});

function makeRequest(headers: Record<string, string> = {}, query = "") {
  return new Request(`http://localhost:3000/api/v1/listings${query}`, { headers });
}

beforeEach(() => {
  state.conditions = [];
  state.updates = [];
  state.selectHandler = ({ table }) => {
    if (table === apiKey) return [{ id: "key-1", tenantId: "tenant-a" }];
    if (table === listing) return [{ id: "listing-1", title: "Villa" }];
    return [];
  };
});

describe("GET /api/v1/listings", () => {
  it("requires an API key", async () => {
    const res = await GET(makeRequest());
    expect(res.status).toBe(401);
    expect(state.conditions).toEqual([]);
  });

  it("rejects an unknown API key without reading listings", async () => {
    state.selectHandler = () => [];
    const res = await GET(makeRequest({ "x-api-key": "bad" }));
    expect(res.status).toBe(401);
    expect(state.conditions).toHaveLength(1);
    expect(state.conditions[0]?.table).toBe(apiKey);
  });

  it("queries only published listings from the key's tenant", async () => {
    const res = await GET(makeRequest({ "x-api-key": "tok_valid" }, "?limit=999&offset=-5"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      data: [{ id: "listing-1", title: "Villa" }],
      limit: 100,
      offset: 0,
    });

    const keyQuery = state.conditions.find((info) => info.table === apiKey);
    expect(keyQuery?.sql).toContain('"apiKey"."key"');
    expect(keyQuery?.params).toEqual(["tok_valid"]);

    const listingQuery = state.conditions.find((info) => info.table === listing);
    expect(listingQuery?.sql).toContain('"listing"."tenantId"');
    expect(listingQuery?.sql).toContain('"listing"."status"');
    expect(listingQuery?.params).toEqual(expect.arrayContaining(["tenant-a", "PUBLISHED"]));
    expect(listingQuery?.limit).toBe(100);
    expect(listingQuery?.offset).toBe(0);

    expect(state.updates).toHaveLength(1);
    expect(state.updates[0]?.table).toBe(apiKey);
    expect(state.updates[0]?.sql).toContain('"apiKey"."id"');
    expect(state.updates[0]?.params).toEqual(["key-1"]);
    expect(state.updates[0]?.values).toEqual({ lastUsedAt: expect.any(Date) });
  });

  it("uses safe pagination defaults", async () => {
    const res = await GET(makeRequest({ "x-api-key": "tok_valid" }, "?limit=abc&offset=xyz"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ limit: 50, offset: 0 });
  });
});
