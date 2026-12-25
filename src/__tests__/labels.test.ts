import { describe, expect, it } from "vitest";
import {
  ACTIVITY_TYPE_LABELS,
  APPOINTMENT_TYPE_LABELS,
  AUDIT_ACTION_LABELS,
  COMMISSION_STATUS_LABELS,
  COMMISSION_TYPE_LABELS,
  DOCUMENT_TYPE_LABELS,
  LISTING_STATUS_LABELS,
  labelKey,
  labelOptions,
  RECURRENCE_LABELS,
} from "@/lib/labels";

describe("labelKey", () => {
  it("maps known stored values to translation keys", () => {
    expect(labelKey(LISTING_STATUS_LABELS, "PUBLISHED")).toBe("published");
    expect(labelKey(ACTIVITY_TYPE_LABELS, "INQUIRY")).toBe("activityInquiry");
    expect(labelKey(AUDIT_ACTION_LABELS, "CREATE")).toBe("create");
    expect(labelKey(APPOINTMENT_TYPE_LABELS, "open_house")).toBe("typeOpenHouse");
    expect(labelKey(RECURRENCE_LABELS, "biweekly")).toBe("recurrenceBiweekly");
    expect(labelKey(COMMISSION_TYPE_LABELS, "listing_side")).toBe("typeListingSide");
    expect(labelKey(COMMISSION_STATUS_LABELS, "paid")).toBe("statusPaid");
    expect(labelKey(DOCUMENT_TYPE_LABELS, "contract")).toBe("typeContract");
  });

  it("falls back to the raw value for unknown keys", () => {
    expect(labelKey(LISTING_STATUS_LABELS, "LEGACY")).toBe("LEGACY");
  });
});

describe("labelOptions", () => {
  it("maps values through labelKey and the translator, falling back to raw values", () => {
    const t = (key: string) => `t:${key}`;
    expect(labelOptions(["PUBLISHED", "LEGACY"], LISTING_STATUS_LABELS, t)).toEqual([
      { value: "PUBLISHED", label: "t:published" },
      { value: "LEGACY", label: "t:LEGACY" },
    ]);
  });
});
