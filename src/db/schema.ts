import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  json,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  AppointmentType,
  CommissionStatus,
  CommissionType,
  ContactType,
  DealStage,
  DealStatus,
  DocumentType,
  ListingStatus,
  Recurrence,
  TeamRole,
  TenantPlan,
} from "@/lib/config";
import type {
  ListingAddress,
  ListingFeatures,
  NotificationSettings,
  TenantBranding,
} from "@/lib/types";

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    image: text("image"),
    notifications: json("notifications").$type<NotificationSettings>(),
    createdAt: timestamp("createdAt").notNull().defaultNow(),
    updatedAt: timestamp("updatedAt").notNull().defaultNow(),
    tenantId: text("tenantId").references(() => tenant.id, { onDelete: "set null" }),
  },
  (table) => ({
    tenantIdIdx: index("user_tenantid_idx").on(table.tenantId),
  }),
);

// Application Tables

export const tenant = pgTable(
  "tenant",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    customDomain: text("customDomain").unique(),
    logoUrl: text("logoUrl"),
    branding: json("branding").$type<TenantBranding>(),
    onboardingCompleted: boolean("onboardingCompleted").default(false).notNull(),
    plan: text("plan").$type<TenantPlan>().default("free").notNull(),
    status: text("status").default("active").notNull(),
    polarSubscriptionId: text("polarSubscriptionId"),
    polarCustomerId: text("polarCustomerId"),
    currentPeriodEnd: timestamp("currentPeriodEnd"),
    pipelineStages: json("pipelineStages").$type<{ name: string; order: number }[]>(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({
    planCheck: check("chk_tenant_plan", sql`${table.plan} in ('free', 'pro', 'enterprise')`),
    slugCheck: check("chk_tenant_slug_not_blank", sql`length(btrim(${table.slug})) > 0`),
  }),
);

export const teamMember = pgTable(
  "teamMember",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    role: text("role").$type<TeamRole>().default("agent").notNull(),
    title: text("title"),
    phone: text("phone"),
    bio: text("bio"),
    image: text("image"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantIdIdx: index("teamMember_tenant_idx").on(table.tenantId),
    userTenantUnique: uniqueIndex("teamMember_userId_tenantId_unique").on(
      table.userId,
      table.tenantId,
    ),
    tenantIdIdUnique: uniqueIndex("teamMember_tenant_id_unique").on(table.tenantId, table.id),
    roleCheck: check(
      "chk_team_member_role",
      sql`${table.role} in ('owner', 'admin', 'agent', 'viewer')`,
    ),
  }),
);

export const listing = pgTable(
  "listing",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    title: text("title").notNull(),
    description: text("description"),
    price: doublePrecision("price").notNull(),
    status: text("status").$type<ListingStatus>().default("DRAFT").notNull(),
    images: text("images").array(),
    address: json("address").$type<ListingAddress>(),
    features: json("features").$type<ListingFeatures>(),
    agentId: text("agentId"),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantStatusIdx: index("listing_status_idx").on(table.tenantId, table.status),
    tenantCreatedIdx: index("listing_tenant_created_idx").on(table.tenantId, table.createdAt),
    agentIdIdx: index("listing_agentid_idx").on(table.agentId),
    tenantIdIdUnique: uniqueIndex("listing_tenant_id_unique").on(table.tenantId, table.id),
    // ON DELETE SET NULL (agentId) is written in the migration SQL: drizzle
    // cannot express the column list, and plain SET NULL would null tenantId.
    agentTenantFk: foreignKey({
      name: "listing_agent_tenant_fk",
      columns: [table.tenantId, table.agentId],
      foreignColumns: [teamMember.tenantId, teamMember.id],
    }).onDelete("set null"),
    priceCheck: check("chk_listing_price_positive", sql`${table.price} >= 0`),
    statusCheck: check(
      "chk_listing_status",
      sql`${table.status} in ('DRAFT', 'PUBLISHED', 'ARCHIVED')`,
    ),
  }),
);

export const contact = pgTable(
  "contact",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    firstName: text("firstName").notNull(),
    lastName: text("lastName"),
    email: text("email"),
    phone: text("phone"),
    type: text("type").$type<ContactType>().default("LEAD").notNull(),
    source: text("source"),
    notes: text("notes"),
    assignedAgentId: text("assignedAgentId"),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantTypeIdx: index("contact_type_idx").on(table.tenantId, table.type),
    tenantCreatedIdx: index("contact_tenant_created_idx").on(table.tenantId, table.createdAt),
    assignedAgentIdIdx: index("contact_assignedagentid_idx").on(table.assignedAgentId),
    tenantIdIdUnique: uniqueIndex("contact_tenant_id_unique").on(table.tenantId, table.id),
    agentTenantFk: foreignKey({
      name: "contact_agent_tenant_fk",
      columns: [table.tenantId, table.assignedAgentId],
      foreignColumns: [teamMember.tenantId, teamMember.id],
    }).onDelete("set null"),
    typeCheck: check(
      "chk_contact_type",
      sql`${table.type} in ('LEAD', 'CLIENT', 'VENDOR', 'OTHER')`,
    ),
  }),
);

export const activity = pgTable(
  "activity",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    type: text("type").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    userId: text("userId").references(() => user.id, { onDelete: "set null" }),
    listingId: text("listingId"),
    contactId: text("contactId"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantCreatedIdx: index("activity_tenantid_createdat_idx").on(table.tenantId, table.createdAt),
    userIdIdx: index("activity_userid_idx").on(table.userId),
    listingIdIdx: index("activity_listingid_idx").on(table.listingId),
    contactIdIdx: index("activity_contactid_idx").on(table.contactId),
    listingTenantFk: foreignKey({
      name: "activity_listing_tenant_fk",
      columns: [table.tenantId, table.listingId],
      foreignColumns: [listing.tenantId, listing.id],
    }).onDelete("set null"),
    contactTenantFk: foreignKey({
      name: "activity_contact_tenant_fk",
      columns: [table.tenantId, table.contactId],
      foreignColumns: [contact.tenantId, contact.id],
    }).onDelete("set null"),
  }),
);

export const deal = pgTable(
  "deal",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    stage: text("stage").$type<DealStage>().default("new").notNull(),
    status: text("status").$type<DealStatus>().default("active").notNull(),
    price: doublePrecision("price"),
    commission: doublePrecision("commission"),
    closedAt: timestamp("closedAt"),
    listingId: text("listingId"),
    contactId: text("contactId"),
    agentId: text("agentId"),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantStageIdx: index("deal_stage_idx").on(table.tenantId, table.stage),
    agentIdIdx: index("deal_agentid_idx").on(table.agentId),
    listingIdIdx: index("deal_listingid_idx").on(table.listingId),
    contactIdIdx: index("deal_contactid_idx").on(table.contactId),
    tenantIdIdUnique: uniqueIndex("deal_tenant_id_unique").on(table.tenantId, table.id),
    listingTenantFk: foreignKey({
      name: "deal_listing_tenant_fk",
      columns: [table.tenantId, table.listingId],
      foreignColumns: [listing.tenantId, listing.id],
    }).onDelete("set null"),
    contactTenantFk: foreignKey({
      name: "deal_contact_tenant_fk",
      columns: [table.tenantId, table.contactId],
      foreignColumns: [contact.tenantId, contact.id],
    }).onDelete("set null"),
    agentTenantFk: foreignKey({
      name: "deal_agent_tenant_fk",
      columns: [table.tenantId, table.agentId],
      foreignColumns: [teamMember.tenantId, teamMember.id],
    }).onDelete("set null"),
    priceCheck: check(
      "chk_deal_price_non_negative",
      sql`${table.price} is null or ${table.price} >= 0`,
    ),
    commissionCheck: check(
      "chk_deal_commission_non_negative",
      sql`${table.commission} is null or ${table.commission} >= 0`,
    ),
    stageCheck: check(
      "chk_deal_stage",
      sql`${table.stage} in ('new', 'contacted', 'viewing', 'offer', 'negotiation', 'closed_won', 'closed_lost')`,
    ),
    statusCheck: check(
      "chk_deal_status",
      sql`${table.status} in ('active', 'completed', 'cancelled')`,
    ),
  }),
);

export const commission = pgTable(
  "commission",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    dealId: text("dealId").notNull(),
    agentId: text("agentId").notNull(),
    amount: doublePrecision("amount"),
    type: text("type").$type<CommissionType>().notNull(),
    status: text("status").$type<CommissionStatus>().default("pending").notNull(),
    paidAt: timestamp("paidAt"),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantStatusIdx: index("commission_status_idx").on(table.tenantId, table.status),
    tenantCreatedIdx: index("commission_tenant_created_idx").on(table.tenantId, table.createdAt),
    dealIdIdx: index("commission_dealid_idx").on(table.dealId),
    agentIdIdx: index("commission_agentid_idx").on(table.agentId),
    dealTenantFk: foreignKey({
      name: "commission_deal_tenant_fk",
      columns: [table.tenantId, table.dealId],
      foreignColumns: [deal.tenantId, deal.id],
    }).onDelete("cascade"),
    agentTenantFk: foreignKey({
      name: "commission_agent_tenant_fk",
      columns: [table.tenantId, table.agentId],
      foreignColumns: [teamMember.tenantId, teamMember.id],
    }).onDelete("cascade"),
    amountCheck: check(
      "chk_commission_amount_positive",
      sql`${table.amount} is null or ${table.amount} >= 0`,
    ),
    statusCheck: check(
      "chk_commission_status",
      sql`${table.status} in ('pending', 'paid', 'cancelled')`,
    ),
    typeCheck: check(
      "chk_commission_type",
      sql`${table.type} in ('listing_side', 'buying_side', 'referral', 'bonus')`,
    ),
  }),
);

export const document = pgTable(
  "document",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    url: text("url").notNull(),
    type: text("type").$type<DocumentType>().notNull(),
    size: doublePrecision("size"),
    dealId: text("dealId"),
    listingId: text("listingId"),
    contactId: text("contactId"),
    uploadedBy: text("uploadedBy")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantIdIdx: index("document_tenant_idx").on(table.tenantId),
    tenantCreatedIdx: index("document_tenant_created_idx").on(table.tenantId, table.createdAt),
    dealIdIdx: index("document_dealid_idx").on(table.dealId),
    listingIdIdx: index("document_listingid_idx").on(table.listingId),
    contactIdIdx: index("document_contactid_idx").on(table.contactId),
    uploadedByIdx: index("document_uploadedby_idx").on(table.uploadedBy),
    dealTenantFk: foreignKey({
      name: "document_deal_tenant_fk",
      columns: [table.tenantId, table.dealId],
      foreignColumns: [deal.tenantId, deal.id],
    }).onDelete("set null"),
    listingTenantFk: foreignKey({
      name: "document_listing_tenant_fk",
      columns: [table.tenantId, table.listingId],
      foreignColumns: [listing.tenantId, listing.id],
    }).onDelete("set null"),
    contactTenantFk: foreignKey({
      name: "document_contact_tenant_fk",
      columns: [table.tenantId, table.contactId],
      foreignColumns: [contact.tenantId, contact.id],
    }).onDelete("set null"),
    typeCheck: check(
      "chk_document_type",
      sql`${table.type} in ('contract', 'disclosure', 'inspection', 'appraisal', 'other')`,
    ),
  }),
);

export const appointment = pgTable(
  "appointment",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    title: text("title").notNull(),
    type: text("type").$type<AppointmentType>().notNull(),
    startAt: timestamp("startAt").notNull(),
    endAt: timestamp("endAt").notNull(),
    notes: text("notes"),
    recurrence: text("recurrence").$type<Recurrence>(),
    recurrenceEnd: timestamp("recurrenceEnd"),
    parentId: text("parentId"),
    listingId: text("listingId"),
    contactId: text("contactId"),
    agentId: text("agentId"),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantStartIdx: index("appointment_start_idx").on(table.tenantId, table.startAt),
    agentIdIdx: index("appointment_agentid_idx").on(table.agentId),
    contactIdIdx: index("appointment_contactid_idx").on(table.contactId),
    listingIdIdx: index("appointment_listingid_idx").on(table.listingId),
    tenantIdIdUnique: uniqueIndex("appointment_tenant_id_unique").on(table.tenantId, table.id),
    listingTenantFk: foreignKey({
      name: "appointment_listing_tenant_fk",
      columns: [table.tenantId, table.listingId],
      foreignColumns: [listing.tenantId, listing.id],
    }).onDelete("set null"),
    contactTenantFk: foreignKey({
      name: "appointment_contact_tenant_fk",
      columns: [table.tenantId, table.contactId],
      foreignColumns: [contact.tenantId, contact.id],
    }).onDelete("set null"),
    agentTenantFk: foreignKey({
      name: "appointment_agent_tenant_fk",
      columns: [table.tenantId, table.agentId],
      foreignColumns: [teamMember.tenantId, teamMember.id],
    }).onDelete("set null"),
    parentTenantFk: foreignKey({
      name: "appointment_parent_tenant_fk",
      columns: [table.tenantId, table.parentId],
      foreignColumns: [table.tenantId, table.id],
    }).onDelete("set null"),
    endAfterStartCheck: check(
      "chk_appointment_end_after_start",
      sql`${table.endAt} > ${table.startAt}`,
    ),
    typeCheck: check(
      "chk_appointment_type",
      sql`${table.type} in ('viewing', 'meeting', 'inspection', 'open_house')`,
    ),
    recurrenceCheck: check(
      "chk_appointment_recurrence",
      sql`${table.recurrence} is null or ${table.recurrence} in ('daily', 'weekly', 'biweekly', 'monthly')`,
    ),
    recurrenceEndCheck: check(
      "chk_appointment_recurrence_end",
      sql`${table.recurrenceEnd} is null or ${table.recurrenceEnd} > ${table.startAt}`,
    ),
  }),
);

export const auditLog = pgTable(
  "auditLog",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entityId").notNull(),
    changes: json("changes"),
    userId: text("userId").references(() => user.id, { onDelete: "set null" }),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantCreatedIdx: index("auditlog_tenantid_createdat_idx").on(table.tenantId, table.createdAt),
    entityIdx: index("auditlog_entity_idx").on(table.entity, table.entityId),
    userIdIdx: index("auditlog_userid_idx").on(table.userId),
    actionCheck: check(
      "chk_audit_log_action",
      sql`${table.action} in ('CREATE', 'UPDATE', 'DELETE')`,
    ),
  }),
);

export const apiKey = pgTable(
  "apiKey",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    key: text("key").notNull().unique(),
    name: text("name").notNull(),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    lastUsedAt: timestamp("lastUsedAt"),
  },
  (table) => ({
    tenantIdIdx: index("apikey_tenant_idx").on(table.tenantId),
  }),
);

export const webhook = pgTable(
  "webhook",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    url: text("url").notNull(),
    events: text("events").array().notNull(),
    secret: text("secret").notNull(),
    active: boolean("active").default(true).notNull(),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantIdIdx: index("webhook_tenant_idx").on(table.tenantId),
  }),
);

export const invitation = pgTable(
  "invitation",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    email: text("email").notNull(),
    tenantId: text("tenantId")
      .notNull()
      .references(() => tenant.id, { onDelete: "cascade" }),
    role: text("role").$type<TeamRole>().default("agent").notNull(),
    invitedBy: text("invitedBy").references(() => user.id, { onDelete: "set null" }),
    status: text("status")
      .$type<"pending" | "accepted" | "canceled">()
      .default("pending")
      .notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    tenantIdIdx: index("invitation_tenant_idx").on(table.tenantId),
    invitedByIdx: index("invitation_invitedby_idx").on(table.invitedBy),
    pendingEmailUnique: uniqueIndex("invitation_email_tenantId_pending_unique")
      .on(table.email, table.tenantId)
      .where(sql`${table.status} = 'pending'`),
    pendingTenantIdx: index("invitation_tenant_pending_idx")
      .on(table.tenantId, table.expiresAt)
      .where(sql`${table.status} = 'pending'`),
    roleCheck: check(
      "chk_invitation_role",
      sql`${table.role} in ('owner', 'admin', 'agent', 'viewer')`,
    ),
    statusCheck: check(
      "chk_invitation_status",
      sql`${table.status} in ('pending', 'accepted', 'canceled')`,
    ),
  }),
);

// Infrastructure

/**
 * Fixed-window counters shared across serverless instances. Rows are keyed by
 * limiter scope (e.g. `inquiry:<ip>`) and swept opportunistically.
 */
export const rateLimit = pgTable(
  "rateLimit",
  {
    key: text("key").primaryKey(),
    count: integer("count").default(0).notNull(),
    resetAt: timestamp("resetAt", { withTimezone: true }).notNull(),
  },
  (table) => ({
    resetAtIdx: index("rateLimit_resetat_idx").on(table.resetAt),
  }),
);

// Only relations actually loaded via `db.query…with` (dashboard activity feed).
export const activityRelations = relations(activity, ({ one }) => ({
  listing: one(listing, { fields: [activity.listingId], references: [listing.id] }),
  contact: one(contact, { fields: [activity.contactId], references: [contact.id] }),
}));

// Types

export type ListingSelect = typeof listing.$inferSelect;
export type ActivitySelect = typeof activity.$inferSelect;
