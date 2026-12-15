import { describe, expect, it } from "vitest";
import { fileKind, formatFileSize } from "@/lib/files";

describe("fileKind", () => {
  it("classifies supported extensions regardless of case and query strings", () => {
    expect(fileKind("https://cdn.example.com/photo.JPG?x=1")).toBe("image");
    expect(fileKind("/files/scan.pdf")).toBe("pdf");
    expect(fileKind("sheet.xlsx")).toBe("spreadsheet");
    expect(fileKind("archive.tar.gz")).toBe("archive");
    expect(fileKind("contract.docx")).toBe("document");
    expect(fileKind("unknown")).toBe("other");
    expect(fileKind("")).toBe("other");
  });
});

describe("formatFileSize", () => {
  it("formats sizes and returns null for empty values", () => {
    expect(formatFileSize(null)).toBeNull();
    expect(formatFileSize(0)).toBeNull();
    expect(formatFileSize(-10)).toBeNull();
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB");
  });
});
