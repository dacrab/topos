import { describe, expect, it } from "vitest";
import {
  createListingSchema,
  inviteTeamMemberSchema,
  notificationSettingsSchema,
  onboardingSchema,
  pipelineStagesSchema,
  updateBrandingSchema,
  updateCompanySchema,
  updateMemberRoleSchema,
  updateProfileSchema,
} from "@/lib/validation";

describe("createListingSchema", () => {
  it("accepts minimal valid data", () => {
    const data = createListingSchema.parse({
      title: "Test",
      price: 100000,
      features: {},
      address: {},
    });
    expect(data.title).toBe("Test");
    expect(data.price).toBe(100000);
    expect(data.status).toBe("DRAFT");
    expect(data.images).toEqual([]);
  });

  it("rejects missing title", () => {
    expect(() => createListingSchema.parse({ price: 100000, features: {}, address: {} })).toThrow();
  });

  it("rejects empty title", () => {
    expect(() =>
      createListingSchema.parse({ title: "", price: 100000, features: {}, address: {} }),
    ).toThrow("Title is required");
  });

  it("rejects negative price", () => {
    expect(() =>
      createListingSchema.parse({ title: "Test", price: -1, features: {}, address: {} }),
    ).toThrow("Price must be positive");
  });

  it("rejects zero price", () => {
    expect(() =>
      createListingSchema.parse({ title: "Test", price: 0, features: {}, address: {} }),
    ).toThrow("Price must be positive");
  });

  it("accepts valid features", () => {
    const data = createListingSchema.parse({
      title: "Test",
      price: 100,
      features: { beds: 3, baths: 2, sqft: 1500, yearBuilt: 2020 },
      address: {},
    });
    expect(data.features.beds).toBe(3);
    expect(data.features.yearBuilt).toBe(2020);
  });

  it("rejects negative beds", () => {
    expect(() =>
      createListingSchema.parse({
        title: "Test",
        price: 100,
        features: { beds: -1 },
      }),
    ).toThrow();
  });

  it("accepts valid status", () => {
    const data = createListingSchema.parse({
      title: "Test",
      price: 100,
      status: "PUBLISHED",
      features: {},
      address: {},
    });
    expect(data.status).toBe("PUBLISHED");
  });

  it("rejects invalid status", () => {
    expect(() =>
      createListingSchema.parse({
        title: "Test",
        price: 100,
        status: "INVALID",
      }),
    ).toThrow();
  });
});

describe("updateProfileSchema", () => {
  it("accepts valid profile", () => {
    const data = updateProfileSchema.parse({ name: "John" });
    expect(data.name).toBe("John");
  });

  it("rejects empty name", () => {
    expect(() => updateProfileSchema.parse({ name: "" })).toThrow("Name is required");
  });

  it("accepts null image", () => {
    const data = updateProfileSchema.parse({ name: "John", image: null });
    expect(data.image).toBeNull();
  });
});

describe("inviteTeamMemberSchema", () => {
  it("accepts valid email and role", () => {
    const data = inviteTeamMemberSchema.parse({ email: "test@example.com", role: "agent" });
    expect(data.email).toBe("test@example.com");
    expect(data.role).toBe("agent");
  });

  it("defaults role to agent", () => {
    const data = inviteTeamMemberSchema.parse({ email: "test@example.com" });
    expect(data.role).toBe("agent");
  });

  it("rejects invalid email", () => {
    expect(() => inviteTeamMemberSchema.parse({ email: "not-email" })).toThrow();
  });

  // Handling order matters: zod's top-level format checks are not chains, so a
  // trim/lowercase step has to run first via .pipe() or " A@B.CO " would fail.
  it("normalises casing before validating", () => {
    const data = inviteTeamMemberSchema.parse({ email: "  Test@Example.COM " });
    expect(data.email).toBe("test@example.com");
  });

  it("rejects invalid role", () => {
    expect(() =>
      inviteTeamMemberSchema.parse({ email: "test@example.com", role: "superadmin" }),
    ).toThrow();
  });
});

describe("updateMemberRoleSchema", () => {
  it("accepts valid member update", () => {
    const data = updateMemberRoleSchema.parse({
      memberId: "550e8400-e29b-41d4-a716-446655440000",
      role: "admin",
    });
    expect(data.role).toBe("admin");
  });

  it("rejects non-uuid memberId", () => {
    expect(() => updateMemberRoleSchema.parse({ memberId: "not-a-uuid", role: "agent" })).toThrow();
  });
});

describe("updateCompanySchema", () => {
  it("accepts minimal company data", () => {
    const data = updateCompanySchema.parse({});
    expect(data).toEqual({});
  });

  it("accepts valid slug", () => {
    const data = updateCompanySchema.parse({ slug: "my-company" });
    expect(data.slug).toBe("my-company");
  });

  it("rejects invalid slug", () => {
    expect(() => updateCompanySchema.parse({ slug: "UPPERCASE" })).toThrow();
  });

  it("validates email format", () => {
    expect(() => updateCompanySchema.parse({ companyEmail: "bad" })).toThrow();
  });

  it("accepts empty email", () => {
    const data = updateCompanySchema.parse({ companyEmail: "" });
    expect(data.companyEmail).toBe("");
  });

  it("normalizes valid custom domains and rejects malformed ones", () => {
    const data = updateCompanySchema.parse({ customDomain: "  Agency.Example.COM " });
    expect(data.customDomain).toBe("agency.example.com");
    expect(() => updateCompanySchema.parse({ customDomain: "not a domain" })).toThrow(
      "Invalid custom domain",
    );
    expect(updateCompanySchema.parse({ customDomain: "" }).customDomain).toBe("");
  });

  it("rejects reserved slugs", () => {
    expect(() => updateCompanySchema.parse({ slug: "dashboard" })).toThrow(
      "This subdomain is reserved",
    );
  });
});

describe("updateBrandingSchema", () => {
  it("accepts empty branding", () => {
    const data = updateBrandingSchema.parse({});
    expect(data).toEqual({});
  });

  it("accepts valid color values", () => {
    const data = updateBrandingSchema.parse({ primary: "#000000", accent: "#ffffff" });
    expect(data.primary).toBe("#000000");
    expect(data.accent).toBe("#ffffff");
  });

  it("rejects invalid logo URL", () => {
    expect(() => updateBrandingSchema.parse({ logoUrl: "not-a-url" })).toThrow();
  });

  it("accepts empty logo URL", () => {
    const data = updateBrandingSchema.parse({ logoUrl: "" });
    expect(data.logoUrl).toBe("");
  });

  it("rejects malformed colors and lengths at the server boundary", () => {
    expect(() => updateBrandingSchema.parse({ primary: "red" })).toThrow("Invalid color");
    expect(() => updateBrandingSchema.parse({ accent: "#000000;color:red" })).toThrow(
      "Invalid color",
    );
    expect(() => updateBrandingSchema.parse({ radius: "12px; display:none" })).toThrow(
      "Invalid length",
    );
  });

  it("trims valid colors and lengths", () => {
    const data = updateBrandingSchema.parse({ primary: "  #000000  ", radius: " 8px " });
    expect(data.primary).toBe("#000000");
    expect(data.radius).toBe("8px");
  });

  it("allows clearing a color or length with null", () => {
    const data = updateBrandingSchema.parse({ primary: null, radius: null });
    expect(data.primary).toBeNull();
    expect(data.radius).toBeNull();
  });
});

describe("onboardingSchema", () => {
  it("accepts valid onboarding data", () => {
    const data = onboardingSchema.parse({ agencyName: "My Agency", slug: "my-agency" });
    expect(data.agencyName).toBe("My Agency");
    expect(data.slug).toBe("my-agency");
  });

  it("rejects empty agency name", () => {
    expect(() => onboardingSchema.parse({ slug: "my-agency" })).toThrow();
  });

  it("rejects invalid slug", () => {
    expect(() => onboardingSchema.parse({ agencyName: "A", slug: "INVALID" })).toThrow();
  });

  it("rejects reserved and malformed slugs", () => {
    expect(() => onboardingSchema.parse({ agencyName: "A", slug: "settings" })).toThrow(
      "This subdomain is reserved",
    );
    expect(() => onboardingSchema.parse({ agencyName: "A", slug: "-bad-" })).toThrow();
  });
});

describe("pipelineStagesSchema", () => {
  it("requires at least one stage and unique names", () => {
    expect(() => pipelineStagesSchema.parse([])).toThrow("At least one stage is required");
    expect(() =>
      pipelineStagesSchema.parse([
        { name: "New", order: 0 },
        { name: "new", order: 1 },
      ]),
    ).toThrow("Stage names must be unique");
  });
});

describe("notificationSettingsSchema", () => {
  const valid = { emailNewLead: true };

  it("accepts all boolean fields", () => {
    const data = notificationSettingsSchema.parse(valid);
    expect(data.emailNewLead).toBe(true);
    expect(Object.keys(data)).toHaveLength(1);
  });

  it("rejects when a field is missing", () => {
    const { emailNewLead: _omit, ...rest } = valid;
    expect(() => notificationSettingsSchema.parse(rest)).toThrow();
  });

  it("rejects non-boolean values", () => {
    expect(() => notificationSettingsSchema.parse({ ...valid, emailNewLead: "yes" })).toThrow();
  });
});
