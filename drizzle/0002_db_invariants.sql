-- Drop redundant single-column foreign keys left by an older push; the
-- tenant-scoped composite FKs already enforce the same relationships.
DO $$
DECLARE
  item record;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('contact', 'contact_assignedAgentId_teamMember_id_fk'),
      ('listing', 'listing_agentId_teamMember_id_fk'),
      ('activity', 'activity_contactId_fkey'),
      ('activity', 'activity_listingId_fkey'),
      ('deal', 'deal_agentId_teamMember_id_fk'),
      ('deal', 'deal_contactId_fkey'),
      ('deal', 'deal_listingId_fkey'),
      ('commission', 'commission_agentId_teamMember_id_fk'),
      ('commission', 'commission_dealId_fkey'),
      ('document', 'document_contactId_fkey'),
      ('document', 'document_dealId_fkey'),
      ('document', 'document_listingId_fkey'),
      ('appointment', 'appointment_agentId_teamMember_id_fk'),
      ('appointment', 'appointment_contactId_fkey'),
      ('appointment', 'appointment_listingId_fkey'),
      ('appointment', 'appointment_parentId_fkey')
    ) AS t(tbl, conname)
  LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I', item.tbl, item.conname);
  END LOOP;
END $$;
--> statement-breakpoint
-- Align legacy auto-generated FK names with the names created by the baseline
-- migration so live and fresh databases stay identical.
DO $$
DECLARE
  item record;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('activity', 'activity_tenantId_fkey', 'activity_tenantId_tenant_id_fk'),
      ('activity', 'activity_userId_fkey', 'activity_userId_user_id_fk'),
      ('apiKey', 'apiKey_tenantId_fkey', 'apiKey_tenantId_tenant_id_fk'),
      ('appointment', 'appointment_tenantId_fkey', 'appointment_tenantId_tenant_id_fk'),
      ('auditLog', 'auditLog_tenantId_fkey', 'auditLog_tenantId_tenant_id_fk'),
      ('auditLog', 'auditLog_userId_fkey', 'auditLog_userId_user_id_fk'),
      ('commission', 'commission_tenantId_fkey', 'commission_tenantId_tenant_id_fk'),
      ('deal', 'deal_tenantId_fkey', 'deal_tenantId_tenant_id_fk'),
      ('document', 'document_tenantId_fkey', 'document_tenantId_tenant_id_fk'),
      ('document', 'document_uploadedBy_fkey', 'document_uploadedBy_user_id_fk'),
      ('invitation', 'invitation_tenantId_fkey', 'invitation_tenantId_tenant_id_fk'),
      ('invitation', 'invitation_invitedBy_fkey', 'invitation_invitedBy_user_id_fk'),
      ('teamMember', 'teamMember_tenantId_fkey', 'teamMember_tenantId_tenant_id_fk'),
      ('teamMember', 'teamMember_userId_fkey', 'teamMember_userId_user_id_fk'),
      ('user', 'user_tenantid_fkey', 'user_tenantId_tenant_id_fk'),
      ('webhook', 'webhook_tenantId_fkey', 'webhook_tenantId_tenant_id_fk')
    ) AS t(tbl, old_name, new_name)
  LOOP
    IF EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = format('public.%I', item.tbl)::regclass AND conname = item.old_name
    ) AND NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = format('public.%I', item.tbl)::regclass AND conname = item.new_name
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.%I RENAME CONSTRAINT %I TO %I',
        item.tbl, item.old_name, item.new_name
      );
    END IF;
  END LOOP;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.set_deal_closed_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."stage" IN ('closed_won', 'closed_lost') THEN
    IF TG_OP = 'INSERT' THEN
      NEW."closedAt" = now();
    ELSIF OLD."stage" IS DISTINCT FROM NEW."stage" THEN
      NEW."closedAt" = now();
    END IF;
  ELSE
    NEW."closedAt" = NULL;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS trg_deal_closed_at ON "deal";
--> statement-breakpoint
CREATE TRIGGER trg_deal_closed_at BEFORE INSERT OR UPDATE ON "deal" FOR EACH ROW EXECUTE FUNCTION public.set_deal_closed_at();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.set_commission_paid_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."status" = 'paid' THEN
    IF TG_OP = 'INSERT' THEN
      NEW."paidAt" = now();
    ELSIF OLD."status" IS DISTINCT FROM NEW."status" THEN
      NEW."paidAt" = now();
    END IF;
  ELSE
    NEW."paidAt" = NULL;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS trg_commission_paid_at ON "commission";
--> statement-breakpoint
CREATE TRIGGER trg_commission_paid_at BEFORE INSERT OR UPDATE ON "commission" FOR EACH ROW EXECUTE FUNCTION public.set_commission_paid_at();
