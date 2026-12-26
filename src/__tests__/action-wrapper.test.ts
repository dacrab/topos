import { beforeEach, describe, expect, it, vi } from "vitest";
import { teamMember, tenant, user } from "@/db/schema";
import { getAuthenticatedTenant, requireTenant, withTenant, withUser } from "@/lib/action-wrapper";
import { compileSql } from "./sql";

const clerk = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
}));

const nav = vi.hoisted(() => ({ redirect: vi.fn() }));

const headersState = vi.hoisted(() => ({ pathname: null as string | null }));

type QueryInfo = {
  table: unknown;
  fields: unknown;
  sql: string;
  params: unknown[];
  joined: boolean;
};

const dbState = vi.hoisted(() => ({
  conditions: [] as QueryInfo[],
  selectHandler: (_info: QueryInfo): unknown[] => [],
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, cache: (fn: unknown) => fn };
});

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => clerk.auth(),
  currentUser: () => clerk.currentUser(),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => nav.redirect(url),
}));

vi.mock("next/headers", () => ({
  headers: () =>
    Promise.resolve({
      get: (name: string) => (name === "x-pathname" ? headersState.pathname : null),
    }),
}));

vi.mock("@/lib/db", () => {
  function makeQuery(fields: unknown, table: unknown) {
    let joined = false;
    let info: QueryInfo | null = null;
    const query = {
      leftJoin() {
        joined = true;
        return query;
      },
      innerJoin() {
        joined = true;
        return query;
      },
      where(condition: unknown) {
        info = {
          table,
          fields,
          ...compileSql(condition),
          joined,
        };
        dbState.conditions.push(info);
        return query;
      },
      orderBy() {
        return query;
      },
      limit() {
        return Promise.resolve(info ? dbState.selectHandler(info) : []);
      },
    };
    return query;
  }

  return {
    db: {
      select: (fields?: unknown) => ({
        from: (table: unknown) => makeQuery(fields, table),
      }),
      insert: () => {
        throw new Error("insert not mocked in action-wrapper tests");
      },
      update: () => {
        throw new Error("update not mocked in action-wrapper tests");
      },
    },
  };
});

const tenantRow = {
  id: "tenant-1",
  name: "Test Agency",
  branding: { primary: "#0d5c6b" },
  pipelineStages: [{ name: "new", order: 0 }],
};

const memberRow = {
  id: "member-1",
  userId: "user-1",
  tenantId: "tenant-1",
  role: "owner",
};

beforeEach(() => {
  clerk.auth.mockReset().mockResolvedValue({ userId: "user-1" });
  clerk.currentUser.mockReset().mockResolvedValue(null);
  nav.redirect.mockReset().mockImplementation((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  });
  headersState.pathname = null;
  dbState.conditions = [];
  dbState.selectHandler = ({ table }) => {
    if (table === user) {
      return [{ id: "user-1", email: "user@example.com", name: "User", tenantId: "tenant-1" }];
    }
    if (table === tenant) return [tenantRow];
    if (table === teamMember) return [memberRow];
    return [];
  };
});

describe("withUser", () => {
  it("rejects unauthenticated callers before running the handler", async () => {
    clerk.auth.mockResolvedValue({ userId: null });
    const handler = vi.fn(async () => "unreachable");

    await expect(withUser(handler)).resolves.toEqual({
      success: false,
      message: "Not authenticated",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("passes the authenticated user id and catches handler errors", async () => {
    const handler = vi.fn(async (userId: string) => `ok:${userId}`);
    await expect(withUser(handler)).resolves.toBe("ok:user-1");

    await expect(
      withUser(async () => {
        throw new Error("boom");
      }),
    ).resolves.toEqual({ success: false, message: "boom" });
  });
});

describe("withTenant", () => {
  it("rejects unauthenticated callers", async () => {
    clerk.auth.mockResolvedValue({ userId: null });
    const handler = vi.fn();

    await expect(withTenant(handler)).resolves.toEqual({
      success: false,
      message: "Not authenticated",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns a recoverable error when the user has no workspace", async () => {
    dbState.selectHandler = ({ table }) => {
      if (table === user) return [{ id: "user-1", email: "u@example.com", tenantId: null }];
      return [];
    };

    const handler = vi.fn();
    await expect(withTenant(handler)).resolves.toEqual({
      success: false,
      message: "No workspace found",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("normalizes tenant JSONB before passing it to the handler", async () => {
    const corruptTenant = {
      id: "tenant-1",
      name: "Test Agency",
      branding: "corrupt",
      pipelineStages: { bad: true },
    };
    dbState.selectHandler = ({ table }) => {
      if (table === user) {
        return [{ id: "user-1", email: "u@example.com", tenantId: "tenant-1" }];
      }
      if (table === tenant) return [corruptTenant];
      return [];
    };

    const result = await withTenant(async (ctx) => ({
      tenantId: ctx.tenantId,
      branding: ctx.tenant.branding,
      pipelineStages: ctx.tenant.pipelineStages,
    }));

    expect(result).toEqual({ tenantId: "tenant-1", branding: {}, pipelineStages: null });
  });

  it("returns a recoverable error when the handler throws", async () => {
    await expect(
      withTenant(async () => {
        throw new Error("handler failed");
      }),
    ).resolves.toEqual({ success: false, message: "handler failed" });
  });

  it("restricts admin actions to owner or admin members of the caller's tenant", async () => {
    dbState.selectHandler = ({ table }) => {
      if (table === user) {
        return [{ id: "user-1", email: "u@example.com", tenantId: "tenant-1" }];
      }
      if (table === tenant) return [tenantRow];
      if (table === teamMember) return [{ ...memberRow, role: "agent" }];
      return [];
    };

    const handler = vi.fn();
    await expect(withTenant(handler, { admin: true })).resolves.toEqual({
      success: false,
      message: "You don't have permission",
    });
    expect(handler).not.toHaveBeenCalled();

    const memberCondition = dbState.conditions.find((info) => info.sql.includes('"teamMember"'));
    expect(memberCondition?.sql).toContain('"teamMember"."userId"');
    expect(memberCondition?.sql).toContain('"teamMember"."tenantId"');
    expect(memberCondition?.params).toEqual(expect.arrayContaining(["user-1", "tenant-1"]));
  });

  it("allows owners and admins to run admin actions", async () => {
    for (const role of ["owner", "admin"]) {
      dbState.selectHandler = ({ table }) => {
        if (table === user) {
          return [{ id: "user-1", email: "u@example.com", tenantId: "tenant-1" }];
        }
        if (table === tenant) return [tenantRow];
        if (table === teamMember) return [{ ...memberRow, role }];
        return [];
      };

      const result = await withTenant(async ({ tenantId }) => tenantId, { admin: true });
      expect(result).toBe("tenant-1");
    }
  });

  it("does not query team membership for non-admin actions", async () => {
    dbState.selectHandler = ({ table }) => {
      if (table === user) {
        return [{ id: "user-1", email: "u@example.com", tenantId: "tenant-1" }];
      }
      if (table === tenant) return [tenantRow];
      return [];
    };

    await expect(withTenant(async ({ tenantId }) => tenantId)).resolves.toBe("tenant-1");
    expect(dbState.conditions.some((info) => info.sql.includes('"teamMember"'))).toBe(false);
  });
});

describe("getAuthenticatedTenant", () => {
  it("returns null when unauthenticated", async () => {
    clerk.auth.mockResolvedValue({ userId: null });
    await expect(getAuthenticatedTenant()).resolves.toBeNull();
  });

  it("returns the caller's tenant context", async () => {
    const ctx = await getAuthenticatedTenant();
    expect(ctx?.userId).toBe("user-1");
    expect(ctx?.tenantId).toBe("tenant-1");
    expect(ctx?.tenant.name).toBe("Test Agency");
  });

  it("returns null when the user has no workspace", async () => {
    dbState.selectHandler = ({ table }) => {
      if (table === user) return [{ id: "user-1", email: "u@example.com", tenantId: null }];
      return [];
    };
    await expect(getAuthenticatedTenant()).resolves.toBeNull();
  });
});

describe("requireTenant", () => {
  it("redirects unauthenticated visitors with a safe return path", async () => {
    clerk.auth.mockResolvedValue({ userId: null });

    headersState.pathname = "/listings?x=1";
    await expect(requireTenant()).rejects.toThrow(
      "NEXT_REDIRECT:/sign-in?redirect_url=%2Flistings%3Fx%3D1",
    );

    headersState.pathname = "//evil.example/phish";
    await expect(requireTenant()).rejects.toThrow(
      "NEXT_REDIRECT:/sign-in?redirect_url=%2Fdashboard",
    );

    headersState.pathname = "https://evil.example";
    await expect(requireTenant()).rejects.toThrow(
      "NEXT_REDIRECT:/sign-in?redirect_url=%2Fdashboard",
    );
  });

  it("returns the caller's tenant context", async () => {
    const ctx = await requireTenant();
    expect(ctx.userId).toBe("user-1");
    expect(ctx.tenantId).toBe("tenant-1");
    expect(ctx.tenant.name).toBe("Test Agency");
  });

  it("throws when the authenticated user has no tenant", async () => {
    dbState.selectHandler = ({ table }) => {
      if (table === user) return [{ id: "user-1", email: "u@example.com", tenantId: null }];
      return [];
    };

    await expect(requireTenant()).rejects.toThrow("No tenant found");
  });
});
