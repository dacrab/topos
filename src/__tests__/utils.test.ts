import { describe, expect, it } from "vitest";
import { cn, definedFields, deriveDisplayName, getInitials, isOneOf } from "@/lib/utils";

describe("cn", () => {
  it("merges class names", () => {
    expect(cn("px-2", "py-2")).toBe("px-2 py-2");
  });

  it("handles conflicting tailwind classes", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
  });

  it("handles undefined/null values", () => {
    expect(cn("px-2", undefined, null, "py-2")).toBe("px-2 py-2");
  });

  it("returns empty string with no args", () => {
    expect(cn()).toBe("");
  });

  it("handles single argument", () => {
    expect(cn("px-2")).toBe("px-2");
  });
});

describe("isOneOf", () => {
  it("narrows known literal values and rejects missing ones", () => {
    const allowed = ["a", "b"] as const;
    expect(isOneOf(allowed, "a")).toBe(true);
    expect(isOneOf(allowed, "c")).toBe(false);
    expect(isOneOf(allowed, null)).toBe(false);
    expect(isOneOf(allowed, undefined)).toBe(false);
  });
});

describe("getInitials", () => {
  it("returns initials from name", () => {
    expect(getInitials("John Doe", "john@example.com")).toBe("JD");
  });

  it("falls back to email first char when name is null", () => {
    expect(getInitials(null, "john@example.com")).toBe("J");
  });

  it("falls back to email first char when name is undefined", () => {
    expect(getInitials(undefined, "alice@example.com")).toBe("A");
  });

  it("limits to 2 characters", () => {
    expect(getInitials("John Michael Doe", "j@x.com")).toBe("JM");
  });

  it("handles single name", () => {
    expect(getInitials("Madonna", "m@x.com")).toBe("M");
  });

  it("handles empty email gracefully", () => {
    expect(getInitials(null, "")).toBe("?");
  });
});

describe("deriveDisplayName", () => {
  it("joins first and last name", () => {
    expect(deriveDisplayName({ firstName: "John", lastName: "Doe" })).toBe("John Doe");
  });

  it("falls back to the email local part when no name", () => {
    expect(deriveDisplayName({ email: "jane.doe@example.com" })).toBe("jane.doe");
  });

  it("returns 'User' when nothing is available", () => {
    expect(deriveDisplayName({})).toBe("User");
  });

  it("trims whitespace when only one name part is present", () => {
    expect(deriveDisplayName({ firstName: "  Maria  " })).toBe("Maria");
  });
});

describe("definedFields", () => {
  it("removes undefined entries but keeps other falsy values", () => {
    expect(definedFields({ a: "set", b: undefined, c: null, d: 0, e: "", f: false })).toEqual({
      a: "set",
      c: null,
      d: 0,
      e: "",
      f: false,
    });
  });
});
