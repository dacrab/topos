import { type SentryBuildOptions, withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Clerk, Sentry and Vercel Analytics all need to be reachable; everything else is
// same-origin.
//
// 'unsafe-inline' and 'unsafe-eval' are deliberate, not leftovers: Clerk renders
// its sign-in UI from inline bootstrap scripts, next-themes needs an inline
// pre-paint script to avoid a flash of the wrong theme, and Clerk's bot
// protection compiles WebAssembly (which CSP treats as eval). Tightening these
// requires a nonce plumbed through the middleware and a Clerk build that does
// not eval -- until then a strict script-src would break sign-in, which is a
// worse outcome than the residual risk. The directives that defend against
// actual injection are enforced: frame-ancestors, object-src, base-uri and
// form-action.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.clerk.accounts.dev https://clerk.*.com https://*.sentry.io https://va.vercel-scripts.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.clerk.accounts.dev https://clerk.*.com https://*.sentry.io https://*.r2.cloudflarestorage.com https://vitals.vercel-insights.com",
  "frame-src 'self' https://*.clerk.accounts.dev https://clerk.*.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    return [{ source: "/pricing", destination: "/#plans", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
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
