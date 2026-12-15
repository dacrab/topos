import { type SentryBuildOptions, withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  async redirects() {
    return [{ source: "/pricing", destination: "/#plans", permanent: true }];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.r2.cloudflarestorage.com" },
      { protocol: "https", hostname: "*.r2.dev" },
    ],
  },
};

const sentryBuildOptions: SentryBuildOptions = {
  ...(process.env["SENTRY_ORG"] && { org: process.env["SENTRY_ORG"] }),
  ...(process.env["SENTRY_PROJECT"] && { project: process.env["SENTRY_PROJECT"] }),
  ...(process.env["SENTRY_AUTH_TOKEN"] && { authToken: process.env["SENTRY_AUTH_TOKEN"] }),
  silent: !process.env["CI"],
  widenClientFileUpload: true,
  webpack: {
    treeshake: { removeDebugLogging: true },
    automaticVercelMonitors: true,
  },
};

export default withSentryConfig(withNextIntl(nextConfig), sentryBuildOptions);
