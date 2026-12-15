import { z } from "zod";

const POSTGRES_URL = /^postgres(?:ql)?:\/\//;
const HTTP_URL = /^https?:\/\//i;

const requiredUrl = (name: string) =>
  z.string({ error: `${name} is required` }).pipe(z.url(`${name} must be a valid URL`));

const optionalNonEmpty = (name: string) =>
  z.string().min(1, `${name} must not be empty`).optional();

const databaseSchema = z.object({
  DATABASE_URL: requiredUrl("DATABASE_URL").refine(
    (value) => POSTGRES_URL.test(value),
    "DATABASE_URL must be a PostgreSQL URL",
  ),
});

const r2Schema = z.object({
  R2_ACCOUNT_ID: z
    .string({ error: "R2_ACCOUNT_ID is required" })
    .min(1, "R2_ACCOUNT_ID is required"),
  R2_ACCESS_KEY_ID: z
    .string({ error: "R2_ACCESS_KEY_ID is required" })
    .min(1, "R2_ACCESS_KEY_ID is required"),
  R2_SECRET_ACCESS_KEY: z
    .string({ error: "R2_SECRET_ACCESS_KEY is required" })
    .min(1, "R2_SECRET_ACCESS_KEY is required"),
  R2_BUCKET_NAME: z
    .string({ error: "R2_BUCKET_NAME is required" })
    .min(1, "R2_BUCKET_NAME is required"),
  R2_PUBLIC_URL: requiredUrl("R2_PUBLIC_URL"),
});

const emailSchema = z.object({
  RESEND_API_KEY: optionalNonEmpty("RESEND_API_KEY"),
  EMAIL_FROM: z
    .string()
    .min(1, "EMAIL_FROM must not be empty")
    .default("Topos <onboarding@resend.dev>"),
});

const polarAccessSchema = z.object({
  POLAR_ACCESS_TOKEN: z
    .string({ error: "POLAR_ACCESS_TOKEN is required" })
    .min(1, "POLAR_ACCESS_TOKEN is required"),
});

const polarWebhookSchema = z.object({
  POLAR_WEBHOOK_SECRET: optionalNonEmpty("POLAR_WEBHOOK_SECRET"),
});

const polarProductsSchema = z.object({
  POLAR_PRODUCT_ID_PRO: optionalNonEmpty("POLAR_PRODUCT_ID_PRO"),
  POLAR_PRODUCT_ID_ENTERPRISE: optionalNonEmpty("POLAR_PRODUCT_ID_ENTERPRISE"),
});

const clerkWebhookSchema = z.object({
  CLERK_WEBHOOK_SECRET: optionalNonEmpty("CLERK_WEBHOOK_SECRET"),
});

export const rootDomainSchema = z
  .string()
  .min(1, "NEXT_PUBLIC_ROOT_DOMAIN must not be empty")
  .regex(/^[a-z0-9.-]+(?::\d+)?$/i, "NEXT_PUBLIC_ROOT_DOMAIN must be a hostname")
  .default("localhost:3000");

export const supportEmailSchema = z
  .email("NEXT_PUBLIC_SUPPORT_EMAIL must be a valid email")
  .default("support@example.com");

export const appUrlSchema = z
  .url("NEXT_PUBLIC_APP_URL must be a valid URL")
  .refine((value) => HTTP_URL.test(value), "NEXT_PUBLIC_APP_URL must be an http(s) URL")
  .optional();

export const sentryDsnSchema = z.url("Sentry DSN must be a valid URL");

function parse<T>(schema: z.ZodType<T>): T {
  const result = schema.safeParse(process.env);
  if (!result.success) throw new Error(result.error.issues[0]?.message ?? "invalid environment");
  return result.data;
}

export const databaseEnv = () => parse(databaseSchema);
export const r2Env = () => parse(r2Schema);
export const emailEnv = () => parse(emailSchema);
export const polarAccessEnv = () => parse(polarAccessSchema);
export const polarWebhookEnv = () => parse(polarWebhookSchema);
export const polarProductsEnv = () => parse(polarProductsSchema);
export const clerkWebhookEnv = () => parse(clerkWebhookSchema);
