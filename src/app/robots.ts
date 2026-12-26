import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/config";

// Private surfaces are per-agency and gated anyway, but keeping them out of
// crawlers avoids indexing sign-in wall pages.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/dashboard",
          "/settings",
          "/onboarding",
          "/invite",
          "/sign-in",
          "/sign-up",
          "/api",
        ],
      },
    ],
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
