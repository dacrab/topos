import { describe, expect, it } from "vitest";
import { PAGE_SIZE, pageParams } from "@/lib/pagination";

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
});
