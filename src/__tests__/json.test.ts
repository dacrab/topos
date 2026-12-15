import { describe, expect, it } from "vitest";
import {
  parseListingAddress,
  parseListingFeatures,
  parseNotificationSettings,
  parseTenantRow,
} from "@/lib/json";

describe("parseListingFeatures", () => {
  it("fills defaults for omitted fields", () => {
    expect(parseListingFeatures(null)).toEqual({});
    expect(parseListingFeatures({ beds: 3 })).toEqual({
      beds: 3,
      baths: null,
      sqft: null,
      yearBuilt: null,
      propertyType: "",
      listingType: "",
      amenities: [],
    });
  });

  it("rejects malformed stored shapes", () => {
    expect(parseListingFeatures("not-an-object")).toEqual({});
    expect(parseListingFeatures({ beds: "three" })).toEqual({});
    expect(parseListingFeatures({ amenities: "parking" })).toEqual({});
  });
});

describe("parseListingAddress", () => {
  it("accepts partial objects and rejects malformed ones", () => {
    expect(parseListingAddress({ city: "Athens" })).toEqual({
      street: null,
      city: "Athens",
      area: null,
      postalCode: null,
    });
    expect(parseListingAddress({ city: 12 })).toEqual({});
  });
});

describe("parseNotificationSettings", () => {
  it("keeps valid stored preferences and drops invalid shapes", () => {
    expect(parseNotificationSettings({ emailNewLead: false })).toEqual({ emailNewLead: false });
    expect(parseNotificationSettings({ emailNewLead: "no" })).toEqual({});
    expect(parseNotificationSettings(null)).toEqual({});
  });
});

describe("parseTenantRow", () => {
  it("normalizes branding and pipeline JSONB", () => {
    const row = parseTenantRow({
      id: "tenant-1",
      name: "Agency",
      branding: { primary: "#0d5c6b", website: "https://agency.example" },
      pipelineStages: [
        { name: "new", order: 0 },
        { name: "won", order: 1 },
      ],
    });

    expect(row.id).toBe("tenant-1");
    expect(row.branding).toEqual({ primary: "#0d5c6b", website: "https://agency.example" });
    expect(row.pipelineStages).toEqual([
      { name: "new", order: 0 },
      { name: "won", order: 1 },
    ]);
  });

  it("falls back to safe values for malformed JSONB", () => {
    const row = parseTenantRow({
      id: "tenant-1",
      branding: "corrupt",
      pipelineStages: { not: "an array" },
    });

    expect(row.branding).toEqual({});
    expect(row.pipelineStages).toBeNull();
  });

  it("drops unsafe stored URLs instead of rendering them", () => {
    const row = parseTenantRow({
      id: "tenant-1",
      branding: { description: "Hi", website: "javascript:alert(1)" },
      pipelineStages: null,
    });

    expect(row.branding).toEqual({});
    expect(row.pipelineStages).toBeNull();
  });
});
