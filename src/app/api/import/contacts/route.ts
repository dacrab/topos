import { NextResponse } from "next/server";
import { z } from "zod";
import { contact } from "@/db/schema";
import { getAuthenticatedTenant } from "@/lib/action-wrapper";
import { CONTACT_TYPES } from "@/lib/config";
import { type CsvRecord, parseContactsCsv } from "@/lib/csv";
import { db } from "@/lib/db";

const MAX_IMPORT_ROWS = 1000;
const MAX_IMPORT_FILE_SIZE = 5 * 1024 * 1024;
const INSERT_CHUNK_SIZE = 500;

const contactRowSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().optional(),
  email: z.string().email("Invalid email").optional(),
  phone: z.string().optional(),
  type: z.enum(CONTACT_TYPES).default("LEAD"),
  source: z.string().optional(),
});

function rowFromCsv(raw: CsvRecord, tenantId: string): typeof contact.$inferInsert | string {
  const firstName = raw["firstname"] || raw["first_name"];
  if (!firstName) return "missing firstName";
  const parsed = contactRowSchema.safeParse({
    firstName,
    lastName: raw["lastname"] || raw["last_name"] || undefined,
    email: raw["email"] || undefined,
    phone: raw["phone"] || undefined,
    type: raw["type"] || "LEAD",
    source: raw["source"] || "csv_import",
  });
  if (!parsed.success) return parsed.error.issues[0]?.message ?? "invalid data";
  return { ...parsed.data, tenantId };
}

function buildRows(
  records: CsvRecord[],
  tenantId: string,
): { rows: (typeof contact.$inferInsert)[]; errors: string[]; truncated: boolean } {
  const errors: string[] = [];
  const rows: (typeof contact.$inferInsert)[] = [];

  for (const [i, raw] of records.entries()) {
    if (rows.length >= MAX_IMPORT_ROWS) return { rows, errors, truncated: true };

    const rowOrError = rowFromCsv(raw, tenantId);
    if (typeof rowOrError === "string") {
      errors.push(`Row ${i + 2}: ${rowOrError}`);
      continue;
    }
    rows.push(rowOrError);
  }

  return { rows, errors, truncated: false };
}

export async function POST(request: Request) {
  const ctx = await getAuthenticatedTenant();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { tenantId } = ctx;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ imported: 0, errors: ["Invalid form data"] }, { status: 400 });
  }
  const fileEntry = formData.get("file");
  const file = fileEntry instanceof File ? fileEntry : null;

  if (!file)
    return NextResponse.json({ imported: 0, errors: ["No file provided"] }, { status: 400 });

  if (file.size > MAX_IMPORT_FILE_SIZE) {
    return NextResponse.json({ imported: 0, errors: ["File is too large"] }, { status: 413 });
  }

  const text = await file.text();
  let records: CsvRecord[];
  try {
    records = parseContactsCsv(text);
  } catch {
    return NextResponse.json({ imported: 0, errors: ["Invalid CSV"] }, { status: 400 });
  }

  if (records.length === 0) {
    return NextResponse.json(
      { imported: 0, errors: ["File is empty or has no data rows"] },
      { status: 400 },
    );
  }

  const { rows, errors, truncated } = buildRows(records, tenantId);

  if (truncated) errors.push(`Import capped at ${MAX_IMPORT_ROWS} rows per file`);
  if (rows.length === 0) {
    return NextResponse.json({ imported: 0, errors }, { status: 400 });
  }

  for (let i = 0; i < rows.length; i += INSERT_CHUNK_SIZE) {
    await db.insert(contact).values(rows.slice(i, i + INSERT_CHUNK_SIZE));
  }

  return NextResponse.json({ imported: rows.length, errors });
}
