CREATE TABLE "attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"uploaded_by" text NOT NULL,
	"auto_id" uuid,
	"ownership_id" uuid,
	"event_id" uuid,
	"fuel_record_id" uuid,
	"expense_id" uuid,
	"type" text NOT NULL,
	"storage_key" text NOT NULL,
	"thumbnail_key" text,
	"file_name" varchar(255) NOT NULL,
	"mime_type" varchar(100) NOT NULL,
	"size" integer NOT NULL,
	"visibility" text DEFAULT 'private' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attachments_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "attachment_type_check" CHECK (
    "attachments"."type" in ('user_avatar', 'auto_photo', 'work_photo', 'part_photo', 'receipt', 'work_order', 'diagnostics', 'other')
  ),
	CONSTRAINT "attachment_size_check" CHECK ("attachments"."size" between 1 and 26214400),
	CONSTRAINT "attachment_visibility_check" CHECK ("attachments"."visibility" = 'private'),
	CONSTRAINT "attachment_context_check" CHECK (
    (
      "attachments"."type" = 'user_avatar'
      and "attachments"."auto_id" is null and "attachments"."ownership_id" is null
      and "attachments"."event_id" is null and "attachments"."fuel_record_id" is null and "attachments"."expense_id" is null
    )
    or (
      "attachments"."type" <> 'user_avatar'
      and "attachments"."auto_id" is not null and "attachments"."ownership_id" is not null
      and (("attachments"."event_id" is not null)::int + ("attachments"."fuel_record_id" is not null)::int + ("attachments"."expense_id" is not null)::int) <= 1
    )
  )
);
--> statement-breakpoint
ALTER TABLE "auto_ownerships" ADD COLUMN "cover_image_id" uuid;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachment_ownership_fk" FOREIGN KEY ("ownership_id","auto_id","uploaded_by") REFERENCES "public"."auto_ownerships"("id","auto_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachment_event_fk" FOREIGN KEY ("event_id","ownership_id","auto_id","uploaded_by") REFERENCES "public"."auto_events"("id","ownership_id","auto_id","author_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachment_fuel_record_fk" FOREIGN KEY ("fuel_record_id","ownership_id","auto_id","uploaded_by") REFERENCES "public"."fuel_records"("id","ownership_id","auto_id","author_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachment_expense_fk" FOREIGN KEY ("expense_id","ownership_id","auto_id","uploaded_by") REFERENCES "public"."expenses"("id","ownership_id","auto_id","author_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attachment_fuel_record_photo_key" ON "attachments" USING btree ("fuel_record_id") WHERE "attachments"."fuel_record_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "attachment_user_avatar_key" ON "attachments" USING btree ("uploaded_by") WHERE "attachments"."type" = 'user_avatar';--> statement-breakpoint
CREATE INDEX "attachment_ownership_idx" ON "attachments" USING btree ("ownership_id","created_at");--> statement-breakpoint
CREATE INDEX "attachment_event_idx" ON "attachments" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "attachment_expense_idx" ON "attachments" USING btree ("expense_id");--> statement-breakpoint
ALTER TABLE "auto_ownerships" ADD CONSTRAINT "auto_ownerships_cover_image_id_attachments_id_fk" FOREIGN KEY ("cover_image_id") REFERENCES "public"."attachments"("id") ON DELETE set null ON UPDATE no action;