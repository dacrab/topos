import { z } from "zod";
import { MAX_FILE_SIZE } from "./config";
import type { UploadType } from "./types";

export type ImageValidationError = "imageTypeError" | "imageSizeError";

/** Returns a translation key for the validation failure, or null when the file is acceptable. */
export function validateImage(file: File): ImageValidationError | null {
  if (!file.type.startsWith("image/")) return "imageTypeError";
  if (file.size > MAX_FILE_SIZE) return "imageSizeError";
  return null;
}

const uploadResponseSchema = z.object({
  url: z.string().optional(),
  error: z.string().optional(),
});

/** Uploads one file to the shared upload endpoint and returns its public URL. */
export async function uploadFile(file: File, type: UploadType): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("type", type);

  const res = await fetch("/api/upload", { method: "POST", body: formData });
  const body: unknown = await res.json();
  const parsed = uploadResponseSchema.safeParse(body);
  const url = parsed.success ? parsed.data.url : undefined;
  const error = parsed.success ? parsed.data.error : undefined;
  if (!(res.ok && url)) throw new Error(error ?? "Upload failed");
  return url;
}
