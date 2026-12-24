ALTER TABLE "auto_reports" ALTER COLUMN "schema_version" SET DEFAULT 2;--> statement-breakpoint
ALTER TABLE "auto_reports" ADD COLUMN "cover_attachment_id" uuid;--> statement-breakpoint
ALTER TABLE "auto_reports" ADD CONSTRAINT "auto_reports_cover_attachment_id_attachments_id_fk" FOREIGN KEY ("cover_attachment_id") REFERENCES "public"."attachments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attachment_auto_public_idx" ON "attachments" USING btree ("auto_id","created_at") WHERE "attachments"."event_id" is not null and "attachments"."type" in ('work_photo', 'part_photo');--> statement-breakpoint
CREATE INDEX "auto_license_plate_history_plate_idx" ON "auto_license_plate_history" USING btree ("license_plate","effective_from" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "auto_ownership_plate_idx" ON "auto_ownerships" USING btree ("license_plate","started_at" DESC NULLS LAST,"created_at" DESC NULLS LAST);