import { NextResponse } from "next/server";
import { requireTenant } from "@/lib/action-wrapper";
import { getPortalUrl } from "@/lib/polar";

export async function GET() {
  const { tenant } = await requireTenant();

  return NextResponse.json({
    plan: tenant.plan,
    status: tenant.status,
    currentPeriodEnd: tenant.currentPeriodEnd,
    url: tenant.polarCustomerId ? getPortalUrl(tenant.polarCustomerId) : null,
  });
}
