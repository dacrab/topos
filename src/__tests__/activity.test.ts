import { beforeEach, describe, expect, it, vi } from "vitest";
import { contact, listing } from "@/db/schema";
import { activityValue, checkRefs, logActivity, logAudit } from "@/lib/activity";
import { compileSql } from "./sql";

type QueryInfo = {
  table: unknown;
  sql: string;
  params: unknown[];
};

const state = vi.hoisted(() => ({
  conditions: [] as QueryInfo[],
  rowsByTable: new Map<unknown, unknown[]>(),
  inserts: [] as { table: unknown; values: Record<string, unknown> }[],
  insertError: null as Error | null,
  captureException: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({
  captureException: (...args: unknown[]) => state.captureException(...args),
}));

vi.mock("@/lib/db", () => {
  return {
    db: {
      select: () => ({
        from: (table: unknown) => ({
          where: (condition: unknown) => {
            state.conditions.push({ table, ...compileSql(condition) });
            return {
              limit: async () => state.rowsByTable.get(table) ?? [],
            };
          },
        }),
      }),
      insert: (table: unknown) => ({
        values: (values: Record<string, unknown>) => {
          if (state.insertError) return Promise.reject(state.insertError);
          state.inserts.push({ table, values });
          return Promise.resolve();
        },
      }),
    },
  };
});

beforeEach(() => {
  state.conditions = [];
  state.rowsByTable = new Map();
  state.inserts = [];
  state.insertError = null;
  state.captureException.mockReset();
});

describe("checkRefs", () => {
  it("scopes each reference lookup to the caller's tenant", async () => {
    state.rowsByTable.set(contact, [{ id: "contact-1" }]);
    state.rowsByTable.set(listing, [{ id: "listing-1" }]);

    const missing = await checkRefs("tenant-a", [
      { table: contact, id: "contact-1", label: "Contact" },
      { table: listing, id: "listing-1", label: "Listing" },
    ]);

    expect(missing).toBeNull();
    expect(state.conditions).toHaveLength(2);
    for (const query of state.conditions) {
      expect(query.sql).toContain('"tenantId"');
      expect(query.params).toEqual(expect.arrayContaining(["tenant-a"]));
    }
    expect(state.conditions[0]?.params).toEqual(expect.arrayContaining(["contact-1"]));
    expect(state.conditions[1]?.params).toEqual(expect.arrayContaining(["listing-1"]));
  });

  it("returns the first missing reference label and skips empty ids", async () => {
    state.rowsByTable.set(contact, []);
    state.rowsByTable.set(listing, [{ id: "listing-1" }]);

    const missing = await checkRefs("tenant-a", [
      { table: listing, id: null, label: "Listing" },
      { table: contact, id: "contact-1", label: "Contact" },
      { table: listing, id: "listing-1", label: "Listing" },
    ]);

    expect(missing).toBe("Contact");
    // Both resolvable ids are looked up in one parallel round trip.
    expect(state.conditions).toHaveLength(2);
    expect(state.conditions.map((query) => query.table)).toEqual([contact, listing]);
  });
});

describe("logActivity and logAudit", () => {
  it("stores tenant-scoped activity and audit entries", async () => {
    await logActivity({
      tenantId: "tenant-a",
      type: "INQUIRY",
      title: "New inquiry",
      listingId: "listing-1",
    });
    await logAudit({
      tenantId: "tenant-a",
      action: "CREATE",
      entity: "contact",
      entityId: "contact-1",
    });

    expect(state.inserts).toHaveLength(2);
    expect(state.inserts[0]?.values).toMatchObject({
      tenantId: "tenant-a",
      type: "INQUIRY",
      listingId: "listing-1",
    });
    expect(state.inserts[1]?.values).toMatchObject({
      tenantId: "tenant-a",
      action: "CREATE",
      entity: "contact",
      entityId: "contact-1",
    });
  });

  it("logs failures to Sentry instead of breaking the caller", async () => {
    state.insertError = new Error("database down");
    await expect(
      logActivity({ tenantId: "tenant-a", type: "INQUIRY", title: "New inquiry" }),
    ).resolves.toBeUndefined();
    await expect(
      logAudit({ tenantId: "tenant-a", action: "CREATE", entity: "contact" }),
    ).resolves.toBeUndefined();
    expect(state.captureException).toHaveBeenCalledTimes(2);
  });
});

describe("activityValue", () => {
  const map = {
    LISTING_CREATED: "listing",
    INQUIRY: "inquiry",
    DEAL_CREATED: "deal",
    DOCUMENT_ADDED: "document",
  } as const;

  it("returns the mapped value for known activity types", () => {
    expect(activityValue("INQUIRY", map)).toBe("inquiry");
    expect(activityValue("DOCUMENT_ADDED", map)).toBe("document");
  });

  it("returns undefined for unknown activity types", () => {
    expect(activityValue("UNKNOWN", map)).toBeUndefined();
  });
});
