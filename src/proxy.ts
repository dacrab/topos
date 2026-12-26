import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { rootDomainWithoutPort } from "./lib/config";
import { findTenantByCustomDomain } from "./lib/tenant-domain";

// Auth is enforced at the resource level, not by path matching, so protected
// data stays unreachable even if routing diverges from the matcher.
const NON_TENANT_SUBDOMAINS = new Set(["www", "app", "admin", "api", "staging"]);
const PLATFORM_PATH =
  /^\/(dashboard|settings|onboarding|sign-in|sign-up|invite|pricing|privacy|terms)(\/|$)/;

// Rewrites acme.<root-domain> into /acme/... while keeping custom domains and direct paths working.
function rewriteTenantHost(req: Request, host: string): NextResponse | undefined {
  const rootDomain = rootDomainWithoutPort().toLowerCase();
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";

  if (!hostname.endsWith(`.${rootDomain}`)) return;
  const sub = hostname.slice(0, -(rootDomain.length + 1));
  if (!sub || sub.includes(".") || NON_TENANT_SUBDOMAINS.has(sub)) return;
  if (!req.url.startsWith("http")) return;

  const url = new URL(req.url);
  if (PLATFORM_PATH.test(url.pathname) || url.pathname.startsWith(`/${sub}/`)) return;

  url.pathname = `/${sub}${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}

async function rewriteCustomDomain(req: Request, host: string): Promise<NextResponse | undefined> {
  if (!req.url.startsWith("http")) return;

  const url = new URL(req.url);
  const hostname = host.split(":")[0]?.toLowerCase() ?? "";
  const rootDomain = rootDomainWithoutPort().toLowerCase();
  if (
    !hostname ||
    hostname === rootDomain ||
    hostname.endsWith(`.${rootDomain}`) ||
    /^[\d.]+$/.test(hostname) ||
    hostname === "localhost"
  ) {
    return;
  }
  if (PLATFORM_PATH.test(url.pathname) || url.pathname.startsWith("/api/")) return;

  try {
    const tenant = await findTenantByCustomDomain(hostname);
    if (!tenant) return;
    if (url.pathname === `/${tenant.slug}` || url.pathname.startsWith(`/${tenant.slug}/`)) return;

    url.pathname = `/${tenant.slug}${url.pathname === "/" ? "" : url.pathname}`;
    return NextResponse.rewrite(url);
  } catch {
    return;
  }
}

export default clerkMiddleware(async (_auth, req) => {
  const host = req.headers.get("host") ?? "";
  const rewritten = rewriteTenantHost(req, host) ?? (await rewriteCustomDomain(req, host));
  if (rewritten) return rewritten;

  // Stamp pathname for auth return URLs; rewritten tenant sites are public.
  const headers = new Headers(req.headers);
  headers.set("x-pathname", new URL(req.url).pathname);
  return NextResponse.next({ request: { headers } });
});

export const config = {
  matcher: ["/((?!_next|static|favicon.ico|api/webhooks|api/inquiry|api/v1).*)"],
};
