import { AwsClient } from "aws4fetch";
import { r2Env } from "./env";

let _config: {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicBaseUrl: string;
} | null = null;

function getConfig() {
  if (!_config) {
    const env = r2Env();
    _config = {
      accountId: env.R2_ACCOUNT_ID,
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      bucketName: env.R2_BUCKET_NAME,
      publicBaseUrl: env.R2_PUBLIC_URL.replace(/\/+$/, ""),
    };
  }
  return _config;
}

let _client: AwsClient | null = null;
function getClient() {
  if (!_client) {
    const config = getConfig();
    _client = new AwsClient({
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      service: "s3",
      region: "auto",
    });
  }
  return _client;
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
  let lastError = "unknown error";

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await getClient().fetch(url, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body,
    });
    if (res.ok) return;

    const detail = await res.text().catch(() => "");
    lastError = `HTTP ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`;

    // Only network/5xx/429 failures are worth retrying.
    if (res.status !== 429 && res.status < 500) break;
  }

  throw new Error(`R2 upload failed (${lastError})`);
}

export async function uploadToR2(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string,
): Promise<string> {
  const config = getConfig();
  await putObject(
    objectUrl(config.accountId, config.bucketName, key),
    new Uint8Array(body),
    contentType,
  );
  return `${config.publicBaseUrl}/${key}`;
}
