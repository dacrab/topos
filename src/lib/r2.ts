import { AwsClient } from "aws4fetch";
import { r2Env } from "./env";

type R2Client = {
  client: AwsClient;
  accountId: string;
  bucketName: string;
  publicBaseUrl: string;
};

let _r2: R2Client | null = null;

function getR2(): R2Client {
  if (!_r2) {
    const env = r2Env();
    _r2 = {
      client: new AwsClient({
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
        service: "s3",
        region: "auto",
      }),
      accountId: env.R2_ACCOUNT_ID,
      bucketName: env.R2_BUCKET_NAME,
      publicBaseUrl: env.R2_PUBLIC_URL.replace(/\/+$/, ""),
    };
  }
  return _r2;
}

export function storageKey(tenantId: string, folder: string, filename: string): string {
  const sanitized = filename.replace(/[^a-zA-Z0-9.-]/g, "_");
  return `${tenantId}/${folder}/${Date.now()}-${sanitized}`;
}

function objectUrl(accountId: string, bucketName: string, key: string): string {
  return `https://${accountId}.r2.cloudflarestorage.com/${bucketName}/${key}`;
}

/** Retries transient failures the way the AWS SDK did, without the SDK. */
async function putObject(url: string, body: BodyInit, contentType: string): Promise<void> {
  const { client } = getR2();
  let lastError = "unknown error";

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await client.fetch(url, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body,
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok) return;

    const detail = await res.text().catch(() => "");
    lastError = `HTTP ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`;

    // Only network/5xx/429 failures are worth retrying.
    if (res.status !== 429 && res.status < 500) break;
  }

  throw new Error(`R2 upload failed (${lastError})`);
}

/** Removes an object by the public URL we handed back at upload time. */
export async function deleteObjectByUrl(publicUrl: string): Promise<void> {
  const { client, accountId, bucketName, publicBaseUrl } = getR2();
  if (!publicUrl.startsWith(`${publicBaseUrl}/`)) return;
  const key = publicUrl.slice(publicBaseUrl.length + 1);
  const res = await client.fetch(objectUrl(accountId, bucketName, key), {
    method: "DELETE",
    signal: AbortSignal.timeout(15_000),
  });
  // 404 means already gone, which is the outcome we wanted.
  if (!res.ok && res.status !== 404) {
    throw new Error(`R2 delete failed (HTTP ${res.status})`);
  }
}

export async function uploadToR2(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string,
): Promise<string> {
  const { accountId, bucketName, publicBaseUrl } = getR2();
  await putObject(objectUrl(accountId, bucketName, key), new Uint8Array(body), contentType);
  return `${publicBaseUrl}/${key}`;
}
