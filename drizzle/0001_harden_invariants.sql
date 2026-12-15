CREATE INDEX "commission_tenant_created_idx" ON "commission" USING btree ("tenantId","createdAt");--> statement-breakpoint
CREATE INDEX "contact_tenant_created_idx" ON "contact" USING btree ("tenantId","createdAt");--> statement-breakpoint
CREATE INDEX "document_tenant_created_idx" ON "document" USING btree ("tenantId","createdAt");--> statement-breakpoint
CREATE INDEX "invitation_tenant_pending_idx" ON "invitation" USING btree ("tenantId","expiresAt") WHERE "invitation"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "listing_tenant_created_idx" ON "listing" USING btree ("tenantId","createdAt");--> statement-breakpoint
CREATE INDEX "rateLimit_resetat_idx" ON "rateLimit" USING btree ("resetAt");--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "chk_appointment_recurrence" CHECK ("appointment"."recurrence" is null or "appointment"."recurrence" in ('daily', 'weekly', 'biweekly', 'monthly'));--> statement-breakpoint
ALTER TABLE "appointment" ADD CONSTRAINT "chk_appointment_recurrence_end" CHECK ("appointment"."recurrenceEnd" is null or "appointment"."recurrenceEnd" > "appointment"."startAt");--> statement-breakpoint
ALTER TABLE "auditLog" ADD CONSTRAINT "chk_audit_log_action" CHECK ("auditLog"."action" in ('CREATE', 'UPDATE', 'DELETE'));--> statement-breakpoint
ALTER TABLE "deal" ADD CONSTRAINT "chk_deal_commission_non_negative" CHECK ("deal"."commission" is null or "deal"."commission" >= 0);--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "chk_invitation_status" CHECK ("invitation"."status" in ('pending', 'accepted', 'canceled'));--> statement-breakpoint
ALTER TABLE "tenant" ADD CONSTRAINT "chk_tenant_plan" CHECK ("tenant"."plan" in ('free', 'pro', 'enterprise'));--> statement-breakpoint
ALTER TABLE "tenant" ADD CONSTRAINT "chk_tenant_slug_not_blank" CHECK (length(btrim("tenant"."slug")) > 0);