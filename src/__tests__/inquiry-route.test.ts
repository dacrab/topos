import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/inquiry/route";
import { listing, teamMember } from "@/db/schema";

type QueryInfo = {
  table: unknown;
  sql: string;
  params: unknown[];
  joined: boolean;
};

const mocks = vi.hoisted(() => ({
  rateLimitHit: vi.fn(),
  getTenant: vi.fn(),
  logActivity: vi.fn(),
  logAudit: vi.fn(),
  dispatchWebhook: vi.fn(),
  sendEmail: vi.fn(),
  captureException: vi.fn(),
  selectHandler: (_info: QueryInfo): unknown[] => [],
  insertedValues: [] as Record<string, unknown>[],
}));

const dbState = vi.hoisted(() => ({ conditions: [] as QueryInfo[] }));

vi.mock("@sentry/nextjs", () => ({ captureException: mocks.captureException }));

vi.mock("@/lib/rate-limit", () => ({
  createInquiryRateLimiter: () => ({ hit: mocks.rateLimitHit }),
}));

vi.mock("@/lib/getTenant", () => ({ getTenant: mocks.getTenant }));
vi.mock("@/lib/activity", () => ({
  logActivity: mocks.logActivity,
  logAudit: mocks.logAudit,
}));
vi.mock("@/lib/webhook", () => ({ dispatchWebhook: mocks.dispatchWebhook }));
vi.mock("@/lib/email", () => ({ sendEmail: mocks.sendEmail }));

vi.mock("@/lib/db", async () => {
  const { PgDialect } = await import("drizzle-orm/pg-core");
  const dialect = new PgDialect();

  function makeSelect(fields: unknown, table: unknown) {
    let joined = false;
    let info: QueryInfo | null = null;
    const query = {
      leftJoin() {
        joined = true;
        return query;
      },
      where(condition: unknown) {
        const compiled = dialect.sqlToQuery(condition as never);
        info = {
          table,
          sql: compiled.sql,
          params: compiled.params as unknown[],
          joined,
        };
        dbState.conditions.push(info);
        return query;
      },
      limit() {
        return Promise.resolve(
          info ? mocks.selectHandler({ ...info, table, sql: info.sql, params: info.params }) : [],
        );
      },
    };
    return { fields, ...query };
  }

  return {
    db: {
      select: (fields?: unknown) => ({
        from: (table: unknown) => makeSelect(fields, table),
      }),
      insert: () => ({
        values: (values: Record<string, unknown>) => {
          mocks.insertedValues.push(values);
          return {
            returning: async () => [{ id: "contact-1", ...values }],
          };
        },
      }),
    },
  };
});

const listingRow = {
  id: "listing-1",
  title: "Sea View Villa",
  tenantId: "tenant-a",
  agentId: "agent-1",
  price: 250000,
  status: "PUBLISHED",
};

const tenantRow = {
  id: "tenant-a",
  name: "Agency A",
  slug: "agency-a",
  branding: {},
  pipelineStages: null,
};

const validBody = {
  listingId: "listing-1",
  subdomain: "agency-a",
  name: "Ada Lovelace",
  email: "ada@example.com",
  phone: "+30 123",
  message: "Interested",
};

function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/inquiry", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": "1.2.3.4", ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  mocks.rateLimitHit.mockReset().mockResolvedValue(true);
  mocks.getTenant.mockReset().mockResolvedValue(tenantRow);
  mocks.logActivity.mockReset().mockResolvedValue(undefined);
  mocks.logAudit.mockReset().mockResolvedValue(undefined);
  mocks.dispatchWebhook.mockReset().mockResolvedValue(undefined);
  mocks.sendEmail.mockReset().mockResolvedValue(undefined);
  mocks.captureException.mockReset();
  mocks.insertedValues = [];
  dbState.conditions = [];
  mocks.selectHandler = ({ table }) => {
    if (table === listing) return [listingRow];
    if (table === teamMember) {
      return [{ name: "Agent", email: "agent@example.com", notifications: null }];
    }
    return [];
  };
});

describe("POST /api/inquiry", () => {
  it("rejects cross-origin requests before rate limiting", async () => {
    const res = await POST(request(validBody, { origin: "https://evil.example" }));
    expect(res.status).toBe(403);
    expect(mocks.rateLimitHit).not.toHaveBeenCalled();
    expect(mocks.getTenant).not.toHaveBeenCalled();
  });

  it("allows same-site origins", async () => {
    const res = await POST(request(validBody, { origin: "http://localhost:3000" }));
    expect(res.status).toBe(200);
  });

  it("returns 429 when rate limited", async () => {
    mocks.rateLimitHit.mockResolvedValue(false);
    const res = await POST(request(validBody));
    expect(res.status).toBe(429);
    expect(mocks.getTenant).not.toHaveBeenCalled();
  });

  it("rejects malformed payloads", async () => {
    const res = await POST(request({ listingId: "listing-1" }));
    expect(res.status).toBe(400);
    expect(mocks.getTenant).not.toHaveBeenCalled();
  });

  it("returns 404 when the tenant does not exist", async () => {
    mocks.getTenant.mockResolvedValue(undefined);
    const res = await POST(request(validBody));
    expect(res.status).toBe(404);
    expect(mocks.insertedValues).toEqual([]);
  });

  it("looks up the listing within the resolved tenant only", async () => {
    mocks.selectHandler = ({ table }) => (table === listing ? [] : []);
    const res = await POST(request(validBody));
    expect(res.status).toBe(404);

    const listingQuery = dbState.conditions.find((info) => info.table === listing);
    expect(listingQuery?.sql).toContain('"listing"."id"');
    expect(listingQuery?.sql).toContain('"listing"."tenantId"');
    expect(listingQuery?.params).toEqual(expect.arrayContaining(["listing-1", "tenant-a"]));
  });

  it("records the inquiry in the resolved tenant and notifies the tenant's agent", async () => {
    const res = await POST(request(validBody));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });

    expect(mocks.getTenant).toHaveBeenCalledWith("agency-a");
    expect(mocks.insertedValues).toHaveLength(1);
    expect(mocks.insertedValues[0]).toEqual({
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      phone: "+30 123",
      type: "LEAD",
      source: "website",
      notes: "Interested",
      tenantId: "tenant-a",
    });

    expect(mocks.logActivity).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "tenant-a",
        listingId: "listing-1",
        contactId: "contact-1",
      }),
    );
    expect(mocks.logAudit).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-a", entityId: "contact-1" }),
    );
    expect(mocks.dispatchWebhook).toHaveBeenCalledWith("tenant-a", "contact.created", {
      contactId: "contact-1",
      source: "website",
    });

    const agentQuery = dbState.conditions.find((info) => info.table === teamMember);
    expect(agentQuery?.sql).toContain('"teamMember"."id"');
    expect(agentQuery?.sql).toContain('"teamMember"."tenantId"');
    expect(agentQuery?.params).toEqual(expect.arrayContaining(["agent-1", "tenant-a"]));

    expect(mocks.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "agent@example.com",
        subject: "New inquiry on Sea View Villa",
      }),
    );
  });

  it("skips the agent email when the agent opted out", async () => {
    mocks.selectHandler = ({ table }) => {
      if (table === listing) return [listingRow];
      if (table === teamMember) {
        return [
          {
            name: "Agent",
            email: "agent@example.com",
            notifications: { emailNewLead: false },
          },
        ];
      }
      return [];
    };

    const res = await POST(request(validBody));
    expect(res.status).toBe(200);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("keeps the created contact when the agent alert fails", async () => {
    mocks.sendEmail.mockRejectedValue(new Error("mail down"));
    const res = await POST(request(validBody));
    expect(res.status).toBe(200);
    expect(mocks.insertedValues).toHaveLength(1);
    expect(mocks.captureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ extra: { scope: "inquiry-agent-alert" } }),
    );
  });
});
