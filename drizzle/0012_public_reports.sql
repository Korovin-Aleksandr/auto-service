CREATE TABLE "auto_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_code" varchar(24) NOT NULL,
	"auto_id" uuid NOT NULL,
	"license_plate_queried" varchar(9) NOT NULL,
	"requested_by_user_id" text,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"preview_json" jsonb NOT NULL,
	"snapshot_json" jsonb NOT NULL,
	"allowed_attachment_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"access_mode" text DEFAULT 'preview_only' NOT NULL,
	"unlocked_at" timestamp with time zone,
	"status" text DEFAULT 'ready' NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auto_reports_public_code_unique" UNIQUE("public_code"),
	CONSTRAINT "auto_reports_schema_version_check" CHECK ("auto_reports"."schema_version" > 0),
	CONSTRAINT "auto_reports_access_mode_check" CHECK ("auto_reports"."access_mode" in ('preview_only', 'test_free', 'paid')),
	CONSTRAINT "auto_reports_status_check" CHECK ("auto_reports"."status" in ('ready', 'expired')),
	CONSTRAINT "auto_reports_plate_format" CHECK ("auto_reports"."license_plate_queried" ~ '^[ABEKMHOPCTYX][0-9]{3}[ABEKMHOPCTYX]{2}[0-9]{2,3}$')
);
--> statement-breakpoint
ALTER TABLE "auto_reports" ADD CONSTRAINT "auto_reports_auto_id_autos_id_fk" FOREIGN KEY ("auto_id") REFERENCES "public"."autos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_reports" ADD CONSTRAINT "auto_reports_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auto_reports_auto_idx" ON "auto_reports" USING btree ("auto_id","generated_at");--> statement-breakpoint
CREATE INDEX "auto_reports_plate_idx" ON "auto_reports" USING btree ("license_plate_queried","generated_at");