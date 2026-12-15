import { describe, expect, it } from "vitest";
import {
  CSS_LENGTH,
  contrastRatio,
  HEX_COLOR,
  isValidColor,
  isValidLength,
  readableForeground,
} from "@/lib/css-validation";

describe("color and length validation", () => {
  it("accepts 3, 4, 6, and 8 digit hex colors only", () => {
    expect(HEX_COLOR.test("#fff")).toBe(true);
    expect(HEX_COLOR.test("#ffff")).toBe(true);
    expect(HEX_COLOR.test("#0d5c6b")).toBe(true);
    expect(HEX_COLOR.test("#0d5c6bff")).toBe(true);
    expect(HEX_COLOR.test("red")).toBe(false);
    expect(HEX_COLOR.test("#000000;color:red")).toBe(false);
    expect(isValidColor(" #fff ")).toBe(true);
    expect(isValidColor(123)).toBe(false);
  });

  it("accepts bounded CSS lengths only", () => {
    expect(CSS_LENGTH.test("8px")).toBe(true);
    expect(CSS_LENGTH.test("0.5rem")).toBe(true);
    expect(CSS_LENGTH.test("50%")).toBe(true);
    expect(CSS_LENGTH.test("8px; display:none")).toBe(false);
    expect(isValidLength(" 8px ")).toBe(true);
    expect(isValidLength(null)).toBe(false);
  });
});

describe("contrastRatio", () => {
  it("computes the WCAG contrast ratio", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("#abc", "#000")).not.toBeNull();
    expect(contrastRatio("#abcd", "#000")).not.toBeNull();
    expect(contrastRatio("#aabbccdd", "#000")).not.toBeNull();
  });

  it("returns null for invalid colors", () => {
    expect(contrastRatio("red", "#fff")).toBeNull();
    expect(contrastRatio("#12345", "#fff")).toBeNull();
    expect(contrastRatio("#gggggg", "#fff")).toBeNull();
  });
});

describe("readableForeground", () => {
  it("picks white on dark backgrounds and ink on light ones", () => {
    expect(readableForeground("#000000")).toBe("#ffffff");
    expect(readableForeground("#ffffff")).toBe("#101211");
    expect(readableForeground("not-a-color")).toBe("#ffffff");
  });
});
