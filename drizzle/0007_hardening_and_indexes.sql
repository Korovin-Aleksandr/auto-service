CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
ALTER TABLE "attachments" DROP CONSTRAINT "attachment_context_check";--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT "expense_source_check";--> statement-breakpoint
DROP INDEX "expense_ownership_date_idx";--> statement-breakpoint
CREATE INDEX "rate_limit_last_request_idx" ON "rate_limit" USING btree ("last_request");--> statement-breakpoint
CREATE INDEX "auto_ownership_cover_image_idx" ON "auto_ownerships" USING btree ("cover_image_id");--> statement-breakpoint
CREATE INDEX "expense_ownership_date_idx" ON "expenses" USING btree ("ownership_id","expense_date","created_at","id");--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachment_context_check" CHECK (
    (
      "attachments"."type" = 'user_avatar'
      and "attachments"."auto_id" is null and "attachments"."ownership_id" is null
      and "attachments"."event_id" is null and "attachments"."fuel_record_id" is null and "attachments"."expense_id" is null
    )
    or (
      "attachments"."type" = 'auto_photo'
      and "attachments"."auto_id" is not null and "attachments"."ownership_id" is not null
      and "attachments"."event_id" is null and "attachments"."fuel_record_id" is null and "attachments"."expense_id" is null
    )
    or (
      "attachments"."type" <> 'user_avatar'
      and "attachments"."auto_id" is not null and "attachments"."ownership_id" is not null
      and (("attachments"."event_id" is not null)::int + ("attachments"."fuel_record_id" is not null)::int + ("attachments"."expense_id" is not null)::int) = 1
    )
  );--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expense_title_check" CHECK (length(btrim("expenses"."title")) > 0);--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expense_source_check" CHECK (
    ("expenses"."source" = 'event' and "expenses"."event_id" is not null and "expenses"."category_id" <> 'fuel')
    or ("expenses"."source" = 'manual' and "expenses"."event_id" is null and "expenses"."category_id" <> 'fuel')
    or ("expenses"."source" = 'fuel' and "expenses"."event_id" is null and "expenses"."category_id" = 'fuel')
  );