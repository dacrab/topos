import { describe, expect, it } from "vitest";
import { tenantThemeCss } from "@/lib/tenant-theme";

describe("tenantThemeCss", () => {
  it("returns an empty string for missing or invalid branding", () => {
    expect(tenantThemeCss(null)).toBe("");
    expect(tenantThemeCss(undefined)).toBe("");
    expect(tenantThemeCss({})).toBe("");
    expect(
      tenantThemeCss({
        primary: "red; } body { display: none",
        radius: "8px; color: red",
      }),
    ).toBe("");
  });

  it("emits light and dark variable declarations for valid tokens", () => {
    const css = tenantThemeCss({
      primary: "#0d5c6b",
      accent: "#e05d44",
      darkPrimary: "#7ad7e3",
      darkAccent: "#ff8a70",
      radius: "4px",
    });

    expect(css).toContain(".tenant-theme{");
    expect(css).toContain("--primary:#0d5c6b");
    expect(css).toContain("--ring:#0d5c6b");
    expect(css).toContain("--radius:4px");
    expect(css).toContain(".dark .tenant-theme{");
    expect(css).toContain("--primary:#7ad7e3");
    expect(css).toContain("--accent:#ff8a70");
  });

  it("falls back to light tokens when dark overrides are absent", () => {
    const css = tenantThemeCss({ primary: "#0d5c6b" });
    expect(css).toContain(".tenant-theme{");
    expect(css).toContain(".dark .tenant-theme{");
    expect(css.match(/--primary:#0d5c6b/g)).toHaveLength(2);
  });
});
