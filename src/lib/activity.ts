import * as Sentry from "@sentry/nextjs";
import { and, eq } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { activity, auditLog } from "@/db/schema";
import { db } from "./db";
import { isOneOf } from "./utils";

const ACTIVITY_TYPES = ["LISTING_CREATED", "INQUIRY", "DEAL_CREATED", "DOCUMENT_ADDED"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

function isActivityType(value: string): value is ActivityType {
  return isOneOf(ACTIVITY_TYPES, value);
}

export function activityValue<T>(type: string, map: Record<ActivityType, T>): T | undefined {
  return isActivityType(type) ? map[type] : undefined;
}

const AUDIT_ACTIONS = ["CREATE", "UPDATE", "DELETE"] as const;
type AuditAction = (typeof AUDIT_ACTIONS)[number];

export async function logActivity(input: {
  tenantId: string;
  type: ActivityType;
  title: string;
  description?: string | null;
  listingId?: string | null;
  contactId?: string | null;
}): Promise<void> {
  try {
    await db.insert(activity).values({
      tenantId: input.tenantId,
      type: input.type,
      title: input.title,
      description: input.description ?? null,
      listingId: input.listingId ?? null,
      contactId: input.contactId ?? null,
    });
  } catch (err) {
    Sentry.captureException(err, { extra: { scope: "activity-feed" } });
  }
}

export async function logAudit(input: {
  tenantId: string;
  userId?: string | null;
  action: AuditAction;
  entity: string;
  entityId?: string | null | undefined;
}): Promise<void> {
  try {
    await db.insert(auditLog).values({
      tenantId: input.tenantId,
      userId: input.userId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? "",
    });
  } catch (err) {
    Sentry.captureException(err, { extra: { scope: "audit-log" } });
  }
}

type RefTable = PgTable & { id: PgColumn; tenantId: PgColumn };

type Ref = { table: RefTable; id: string | null | undefined; label: string };

// Returns the label of the first reference that doesn't resolve in the tenant's workspace.
// All lookups are independent, so they go out together rather than one round trip each.
export async function checkRefs(tenantId: string, refs: Ref[]): Promise<string | null> {
  const pending = refs.filter((ref): ref is Ref & { id: string } => Boolean(ref.id));
  const found = await Promise.all(
    pending.map(async ({ table, id }) => {
      const [row] = await db
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.id, id), eq(table.tenantId, tenantId)))
        .limit(1);
      return Boolean(row);
    }),
  );
  const missing = pending.find((_, index) => !found[index]);
  return missing?.label ?? null;
}
