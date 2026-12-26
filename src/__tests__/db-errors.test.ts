import { describe, expect, it } from "vitest";
import { isUniqueViolation } from "@/lib/db-errors";

describe("isUniqueViolation", () => {
  it("matches SQLSTATE 23505 for the named constraint only", () => {
    const error = { code: "23505", constraint: "tenant_slug_unique" };
    expect(isUniqueViolation(error, "tenant_slug_unique")).toBe(true);
    expect(isUniqueViolation(error, "tenant_customDomain_unique")).toBe(false);
    expect(isUniqueViolation({ ...error, code: "23503" }, "tenant_slug_unique")).toBe(false);
  });

  it("ignores non-objects and unrelated failures", () => {
    expect(isUniqueViolation(null, "tenant_slug_unique")).toBe(false);
    expect(isUniqueViolation(new Error("duplicate key"), "tenant_slug_unique")).toBe(false);
  });
});
