import { NextResponse } from "next/server";
import { getAuthenticatedTenant } from "@/lib/action-wrapper";
import { getPortalUrl } from "@/lib/polar";

export async function GET() {
  const ctx = await getAuthenticatedTenant();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { tenant } = ctx;

  return NextResponse.json({
    plan: tenant.plan,
    status: tenant.status,
    currentPeriodEnd: tenant.currentPeriodEnd,
    url: tenant.polarCustomerId ? getPortalUrl(tenant.polarCustomerId) : null,
  });
}
