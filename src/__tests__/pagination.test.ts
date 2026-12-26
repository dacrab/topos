import { describe, expect, it } from "vitest";
import { PAGE_SIZE, pageParams, paginate, parseBoundedInt } from "@/lib/pagination";

describe("pageParams", () => {
  it("defaults to the first page when missing or invalid", () => {
    expect(pageParams(undefined)).toEqual({ currentPage: 1, offset: 0 });
    expect(pageParams("")).toEqual({ currentPage: 1, offset: 0 });
    expect(pageParams("not-a-number")).toEqual({ currentPage: 1, offset: 0 });
    expect(pageParams("0")).toEqual({ currentPage: 1, offset: 0 });
    expect(pageParams("-3")).toEqual({ currentPage: 1, offset: 0 });
  });

  it("computes the offset for a valid page", () => {
    expect(pageParams("3")).toEqual({ currentPage: 3, offset: 2 * PAGE_SIZE });
  });

  it("rejects fractional and non-finite pages", () => {
    expect(pageParams("1.5")).toEqual({ currentPage: 1, offset: 0 });
    expect(pageParams("Infinity")).toEqual({ currentPage: 1, offset: 0 });
  });
});

describe("parseBoundedInt", () => {
  it("parses, clamps, and falls back for invalid input", () => {
    expect(parseBoundedInt("25", 50, 1, 100)).toBe(25);
    expect(parseBoundedInt("999", 50, 1, 100)).toBe(100);
    expect(parseBoundedInt("-5", 0, 0, 100)).toBe(0);
    expect(parseBoundedInt(null, 50, 1, 100)).toBe(50);
    expect(parseBoundedInt("abc", 50, 1, 100)).toBe(50);
    expect(parseBoundedInt("1.5", 50, 1, 100)).toBe(50);
    expect(parseBoundedInt("Infinity", 50, 1, 100)).toBe(50);
  });
});

describe("paginate", () => {
  it("merges a page of rows with the total count", async () => {
    const result = await paginate(
      "2",
      (limit, offset) => Promise.resolve([{ limit, offset }]),
      () => Promise.resolve([{ count: 45 }]),
    );
    expect(result.currentPage).toBe(2);
    expect(result.total).toBe(45);
    expect(result.totalPages).toBe(Math.ceil(45 / PAGE_SIZE));
    expect(result.items[0]).toEqual({ limit: PAGE_SIZE, offset: PAGE_SIZE });
  });

  it("treats a missing total row as zero", async () => {
    const result = await paginate(
      undefined,
      () => Promise.resolve([]),
      () => Promise.resolve([]),
    );
    expect(result).toMatchObject({ total: 0, totalPages: 0, currentPage: 1 });
  });
});
