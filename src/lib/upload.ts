import { z } from "zod";
import { ALLOWED_IMAGE_TYPES, MAX_FILE_SIZE } from "./config";
import type { UploadType } from "./validation";

type ImageValidationError = "imageTypeError" | "imageSizeError";

export function validateImage(file: File): ImageValidationError | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return "imageTypeError";
  if (file.size > MAX_FILE_SIZE) return "imageSizeError";
  return null;
}

const uploadResponseSchema = z.object({
  url: z.string().optional(),
  error: z.string().optional(),
});

export async function uploadFile(file: File, type: UploadType): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("type", type);

  const res = await fetch("/api/upload", { method: "POST", body: formData });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const parsed = uploadResponseSchema.safeParse(body);
  const url = parsed.success ? parsed.data.url : undefined;
  const error = parsed.success ? parsed.data.error : undefined;
  if (!(res.ok && url)) throw new Error(error ?? "Upload failed");
  return url;
}
