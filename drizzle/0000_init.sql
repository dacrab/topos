CREATE TABLE "activity" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"tenantId" text NOT NULL,
	"userId" text,
	"listingId" text,
	"contactId" text,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apiKey" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"tenantId" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"lastUsedAt" timestamp,
	CONSTRAINT "apiKey_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "appointment" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"type" text NOT NULL,
	"startAt" timestamp NOT NULL,
	"endAt" timestamp NOT NULL,
	"notes" text,
	"recurrence" text,
	"recurrenceEnd" timestamp,
	"parentId" text,
	"listingId" text,
	"contactId" text,
	"agentId" text,
	"tenantId" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_appointment_end_after_start" CHECK ("appointment"."endAt" > "appointment"."startAt"),
	CONSTRAINT "chk_appointment_type" CHECK ("appointment"."type" in ('viewing', 'meeting', 'inspection', 'open_house'))
);
--> statement-breakpoint
CREATE TABLE "auditLog" (
	"id" text PRIMARY KEY NOT NULL,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entityId" text NOT NULL,
	"changes" json,
	"userId" text,
	"tenantId" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "commission" (
	"id" text PRIMARY KEY NOT NULL,
	"dealId" text NOT NULL,
	"agentId" text NOT NULL,
	"amount" double precision,
	"type" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"paidAt" timestamp,
	"tenantId" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_commission_amount_positive" CHECK ("commission"."amount" is null or "commission"."amount" >= 0),
	CONSTRAINT "chk_commission_status" CHECK ("commission"."status" in ('pending', 'paid', 'cancelled')),
	CONSTRAINT "chk_commission_type" CHECK ("commission"."type" in ('listing_side', 'buying_side', 'referral', 'bonus'))
);
--> statement-breakpoint
CREATE TABLE "contact" (
	"id" text PRIMARY KEY NOT NULL,
	"firstName" text NOT NULL,
	"lastName" text,
	"email" text,
	"phone" text,
	"type" text DEFAULT 'LEAD' NOT NULL,
	"source" text,
	"notes" text,
	"assignedAgentId" text,
	"tenantId" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_contact_type" CHECK ("contact"."type" in ('LEAD', 'CLIENT', 'VENDOR', 'OTHER'))
);
--> statement-breakpoint
CREATE TABLE "deal" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"stage" text DEFAULT 'new' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"price" double precision,
	"commission" double precision,
	"closedAt" timestamp,
	"listingId" text,
	"contactId" text,
	"agentId" text,
	"tenantId" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_deal_price_non_negative" CHECK ("deal"."price" is null or "deal"."price" >= 0),
	CONSTRAINT "chk_deal_stage" CHECK ("deal"."stage" in ('new', 'contacted', 'viewing', 'offer', 'negotiation', 'closed_won', 'closed_lost')),
	CONSTRAINT "chk_deal_status" CHECK ("deal"."status" in ('active', 'completed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "document" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"type" text NOT NULL,
	"size" double precision,
	"dealId" text,
	"listingId" text,
	"contactId" text,
	"uploadedBy" text NOT NULL,
	"tenantId" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_document_type" CHECK ("document"."type" in ('contract', 'disclosure', 'inspection', 'appraisal', 'other'))
);
--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"tenantId" text NOT NULL,
	"role" text DEFAULT 'agent' NOT NULL,
	"invitedBy" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"expiresAt" timestamp NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_invitation_role" CHECK ("invitation"."role" in ('owner', 'admin', 'agent', 'viewer'))
);
--> statement-breakpoint
CREATE TABLE "listing" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"price" double precision NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"images" text[],
	"address" json,
	"features" json,
	"agentId" text,
	"tenantId" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_listing_price_positive" CHECK ("listing"."price" >= 0),
	CONSTRAINT "chk_listing_status" CHECK ("listing"."status" in ('DRAFT', 'PUBLISHED', 'ARCHIVED'))
);
--> statement-breakpoint
CREATE TABLE "rateLimit" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"resetAt" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teamMember" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"tenantId" text NOT NULL,
	"role" text DEFAULT 'agent' NOT NULL,
	"title" text,
	"phone" text,
	"bio" text,
	"image" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_team_member_role" CHECK ("teamMember"."role" in ('owner', 'admin', 'agent', 'viewer'))
);
--> statement-breakpoint
CREATE TABLE "tenant" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"customDomain" text,
	"logoUrl" text,
	"branding" json,
	"onboardingCompleted" boolean DEFAULT false NOT NULL,
	"plan" text DEFAULT 'free' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"polarSubscriptionId" text,
	"polarCustomerId" text,
	"currentPeriodEnd" timestamp,
	"pipelineStages" json,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_slug_unique" UNIQUE("slug"),
	CONSTRAINT "tenant_customDomain_unique" UNIQUE("customDomain")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"image" text,
	"notifications" json,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"tenantId" text,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "webhook" (
	"id" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"events" text[] NOT NULL,
	"secret" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"tenantId" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "appointment_tenant_id_unique" ON "appointment" USING btree ("tenantId","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "contact_tenant_id_unique" ON "contact" USING btree ("tenantId","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "deal_tenant_id_unique" ON "deal" USING btree ("tenantId","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "listing_tenant_id_unique" ON "listing" USING btree ("tenantId","id");
--> statement-breakpoint
CREATE UNIQUE INDEX "teamMember_tenant_id_unique" ON "teamMember" USING btree ("tenantId","id");
--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_listing_tenant_fk" FOREIGN KEY ("tenantId","listingId") REFERENCES "public"."listing"("tenantId","id") ON DELETE set null ("listingId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_contact_tenant_fk" FOREIGN KEY ("tenantId","contactId") REFERENCES "public"."contact"("tenantId","id") ON DELETE set null ("contactId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "apiKey" ADD CONSTRAINT "apiKey_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_listing_tenant_fk" FOREIGN KEY ("tenantId","listingId") REFERENCES "public"."listing"("tenantId","id") ON DELETE set null ("listingId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_contact_tenant_fk" FOREIGN KEY ("tenantId","contactId") REFERENCES "public"."contact"("tenantId","id") ON DELETE set null ("contactId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_agent_tenant_fk" FOREIGN KEY ("tenantId","agentId") REFERENCES "public"."teamMember"("tenantId","id") ON DELETE set null ("agentId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "appointment_parent_tenant_fk" FOREIGN KEY ("tenantId","parentId") REFERENCES "public"."appointment"("tenantId","id") ON DELETE set null ("parentId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "auditLog" ADD CONSTRAINT "auditLog_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "auditLog" ADD CONSTRAINT "auditLog_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission" ADD CONSTRAINT "commission_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission" ADD CONSTRAINT "commission_deal_tenant_fk" FOREIGN KEY ("tenantId","dealId") REFERENCES "public"."deal"("tenantId","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission" ADD CONSTRAINT "commission_agent_tenant_fk" FOREIGN KEY ("tenantId","agentId") REFERENCES "public"."teamMember"("tenantId","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_agent_tenant_fk" FOREIGN KEY ("tenantId","assignedAgentId") REFERENCES "public"."teamMember"("tenantId","id") ON DELETE set null ("assignedAgentId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "deal" ADD CONSTRAINT "deal_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "deal" ADD CONSTRAINT "deal_listing_tenant_fk" FOREIGN KEY ("tenantId","listingId") REFERENCES "public"."listing"("tenantId","id") ON DELETE set null ("listingId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "deal" ADD CONSTRAINT "deal_contact_tenant_fk" FOREIGN KEY ("tenantId","contactId") REFERENCES "public"."contact"("tenantId","id") ON DELETE set null ("contactId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "deal" ADD CONSTRAINT "deal_agent_tenant_fk" FOREIGN KEY ("tenantId","agentId") REFERENCES "public"."teamMember"("tenantId","id") ON DELETE set null ("agentId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_uploadedBy_user_id_fk" FOREIGN KEY ("uploadedBy") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_deal_tenant_fk" FOREIGN KEY ("tenantId","dealId") REFERENCES "public"."deal"("tenantId","id") ON DELETE set null ("dealId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_listing_tenant_fk" FOREIGN KEY ("tenantId","listingId") REFERENCES "public"."listing"("tenantId","id") ON DELETE set null ("listingId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_contact_tenant_fk" FOREIGN KEY ("tenantId","contactId") REFERENCES "public"."contact"("tenantId","id") ON DELETE set null ("contactId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_invitedBy_user_id_fk" FOREIGN KEY ("invitedBy") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_agent_tenant_fk" FOREIGN KEY ("tenantId","agentId") REFERENCES "public"."teamMember"("tenantId","id") ON DELETE set null ("agentId") ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "teamMember" ADD CONSTRAINT "teamMember_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "teamMember" ADD CONSTRAINT "teamMember_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "webhook" ADD CONSTRAINT "webhook_tenantId_tenant_id_fk" FOREIGN KEY ("tenantId") REFERENCES "public"."tenant"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "activity_tenantid_createdat_idx" ON "activity" USING btree ("tenantId","createdAt");
--> statement-breakpoint
CREATE INDEX "activity_userid_idx" ON "activity" USING btree ("userId");
--> statement-breakpoint
CREATE INDEX "activity_listingid_idx" ON "activity" USING btree ("listingId");
--> statement-breakpoint
CREATE INDEX "activity_contactid_idx" ON "activity" USING btree ("contactId");
--> statement-breakpoint
CREATE INDEX "apikey_tenant_idx" ON "apiKey" USING btree ("tenantId");
--> statement-breakpoint
CREATE INDEX "appointment_start_idx" ON "appointment" USING btree ("tenantId","startAt");
--> statement-breakpoint
CREATE INDEX "appointment_agentid_idx" ON "appointment" USING btree ("agentId");
--> statement-breakpoint
CREATE INDEX "appointment_contactid_idx" ON "appointment" USING btree ("contactId");
--> statement-breakpoint
CREATE INDEX "appointment_listingid_idx" ON "appointment" USING btree ("listingId");
--> statement-breakpoint
CREATE INDEX "auditlog_tenantid_createdat_idx" ON "auditLog" USING btree ("tenantId","createdAt");
--> statement-breakpoint
CREATE INDEX "auditlog_entity_idx" ON "auditLog" USING btree ("entity","entityId");
--> statement-breakpoint
CREATE INDEX "auditlog_userid_idx" ON "auditLog" USING btree ("userId");
--> statement-breakpoint
CREATE INDEX "commission_status_idx" ON "commission" USING btree ("tenantId","status");
--> statement-breakpoint
CREATE INDEX "commission_dealid_idx" ON "commission" USING btree ("dealId");
--> statement-breakpoint
CREATE INDEX "commission_agentid_idx" ON "commission" USING btree ("agentId");
--> statement-breakpoint
CREATE INDEX "contact_type_idx" ON "contact" USING btree ("tenantId","type");
--> statement-breakpoint
CREATE INDEX "contact_assignedagentid_idx" ON "contact" USING btree ("assignedAgentId");
--> statement-breakpoint
CREATE INDEX "deal_stage_idx" ON "deal" USING btree ("tenantId","stage");
--> statement-breakpoint
CREATE INDEX "deal_agentid_idx" ON "deal" USING btree ("agentId");
--> statement-breakpoint
CREATE INDEX "deal_listingid_idx" ON "deal" USING btree ("listingId");
--> statement-breakpoint
CREATE INDEX "deal_contactid_idx" ON "deal" USING btree ("contactId");
--> statement-breakpoint
CREATE INDEX "document_tenant_idx" ON "document" USING btree ("tenantId");
--> statement-breakpoint
CREATE INDEX "document_dealid_idx" ON "document" USING btree ("dealId");
--> statement-breakpoint
CREATE INDEX "document_listingid_idx" ON "document" USING btree ("listingId");
--> statement-breakpoint
CREATE INDEX "document_contactid_idx" ON "document" USING btree ("contactId");
--> statement-breakpoint
CREATE INDEX "document_uploadedby_idx" ON "document" USING btree ("uploadedBy");
--> statement-breakpoint
CREATE INDEX "invitation_tenant_idx" ON "invitation" USING btree ("tenantId");
--> statement-breakpoint
CREATE INDEX "invitation_invitedby_idx" ON "invitation" USING btree ("invitedBy");
--> statement-breakpoint
CREATE UNIQUE INDEX "invitation_email_tenantId_pending_unique" ON "invitation" USING btree ("email","tenantId") WHERE "invitation"."status" = 'pending';
--> statement-breakpoint
CREATE INDEX "listing_status_idx" ON "listing" USING btree ("tenantId","status");
--> statement-breakpoint
CREATE INDEX "listing_agentid_idx" ON "listing" USING btree ("agentId");
--> statement-breakpoint
CREATE INDEX "teamMember_tenant_idx" ON "teamMember" USING btree ("tenantId");
--> statement-breakpoint
CREATE UNIQUE INDEX "teamMember_userId_tenantId_unique" ON "teamMember" USING btree ("userId","tenantId");
--> statement-breakpoint
CREATE INDEX "user_tenantid_idx" ON "user" USING btree ("tenantId");
--> statement-breakpoint
CREATE INDEX "webhook_tenant_idx" ON "webhook" USING btree ("tenantId");
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.update_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW."updatedAt" = now(); RETURN NEW; END; $$;
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "user" FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON tenant FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON "teamMember" FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON listing FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON contact FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON deal FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON appointment FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
--> statement-breakpoint
CREATE TRIGGER set_updated_at BEFORE UPDATE ON webhook FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.set_deal_closed_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."stage" = 'closed_won' AND (OLD."stage" IS DISTINCT FROM 'closed_won') THEN NEW."closedAt" = now(); END IF; IF NEW."stage" != 'closed_won' AND NEW."stage" != 'closed_lost' THEN NEW."closedAt" = NULL; END IF; RETURN NEW; END; $$;
--> statement-breakpoint
CREATE TRIGGER trg_deal_closed_at BEFORE UPDATE ON deal FOR EACH ROW EXECUTE FUNCTION public.set_deal_closed_at();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.set_commission_paid_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."status" = 'paid' AND (OLD."status" IS DISTINCT FROM 'paid') THEN NEW."paidAt" = now(); END IF; IF NEW."status" != 'paid' THEN NEW."paidAt" = NULL; END IF; RETURN NEW; END; $$;
--> statement-breakpoint
CREATE TRIGGER trg_commission_paid_at BEFORE UPDATE ON commission FOR EACH ROW EXECUTE FUNCTION public.set_commission_paid_at();
