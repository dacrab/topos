// Public and Next-injected variables read with dot notation so Next can inline
// them into client bundles. Server secrets are validated in `lib/env.ts`.
declare namespace NodeJS {
  interface ProcessEnv {
    NEXT_PUBLIC_ROOT_DOMAIN?: string;
    NEXT_PUBLIC_APP_URL?: string;
    NEXT_PUBLIC_SUPPORT_EMAIL?: string;
    NEXT_PUBLIC_SENTRY_DSN?: string;
    NEXT_RUNTIME?: string;
  }
}
