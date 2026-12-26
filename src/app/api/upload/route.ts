import * as Sentry from "@sentry/nextjs";
import { type NextRequest, NextResponse } from "next/server";
import { getAuthenticatedTenant } from "@/lib/action-wrapper";
import { ALLOWED_IMAGE_TYPES, MAX_FILE_SIZE } from "@/lib/config";
import { storageKey, uploadToR2 } from "@/lib/r2";
import { UPLOAD_TYPES } from "@/lib/types";
import { isOneOf } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedTenant();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }
  const fileEntry = formData.get("file");
  const file = fileEntry instanceof File ? fileEntry : null;
  const type = formData.get("type")?.toString() ?? null;

  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (!isOneOf(UPLOAD_TYPES, type)) {
    return NextResponse.json({ error: "Invalid upload type" }, { status: 400 });
  }
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return NextResponse.json({ error: "File type not allowed" }, { status: 400 });
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "File too large" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const key = storageKey(ctx.tenantId, type, file.name);
  let url: string;
  try {
    url = await uploadToR2(key, buffer, file.type);
  } catch (error) {
    Sentry.captureException(error, { extra: { scope: "upload", key } });
    return NextResponse.json({ error: "Upload failed" }, { status: 502 });
  }

  return NextResponse.json({ url, key });
}
