import { describe, expect, it } from "vitest";
import { isConstraintViolation } from "@/lib/db-errors";

describe("isConstraintViolation", () => {
  it("matches SQLSTATE and constraint name including driver errors", () => {
    expect(
      isConstraintViolation(
        { code: "23505", constraint: "invitation_email_tenantId_pending_unique" },
        "invitation_email_tenantId_pending_unique",
      ),
    ).toBe(true);
    expect(
      isConstraintViolation(
        new Error('duplicate key violates "tenant_slug_unique"'),
        "tenant_slug_unique",
      ),
    ).toBe(false);
    expect(
      isConstraintViolation(
        Object.assign(new Error("duplicate key"), {
          code: "23505",
          message: 'duplicate key value violates unique constraint "tenant_slug_unique"',
        }),
        "tenant_slug_unique",
      ),
    ).toBe(true);
  });

  it("rejects other SQLSTATEs, constraints, and non-objects", () => {
    expect(
      isConstraintViolation(
        { code: "23503", constraint: "tenant_slug_unique" },
        "tenant_slug_unique",
      ),
    ).toBe(false);
    expect(
      isConstraintViolation({ code: "23505", constraint: "other" }, "tenant_slug_unique"),
    ).toBe(false);
    expect(isConstraintViolation(null, "tenant_slug_unique")).toBe(false);
    expect(isConstraintViolation("error", "tenant_slug_unique")).toBe(false);
  });
});
