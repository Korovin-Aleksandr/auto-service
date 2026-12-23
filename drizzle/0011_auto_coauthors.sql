CREATE TABLE "auto_access_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ownership_id" uuid NOT NULL,
	"auto_id" uuid NOT NULL,
	"created_by_user_id" text NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_by_user_id" text,
	"used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auto_access_invites_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "auto_access_invite_state_check" CHECK (
    ("auto_access_invites"."used_at" is null and "auto_access_invites"."used_by_user_id" is null)
    or ("auto_access_invites"."used_at" is not null and "auto_access_invites"."used_by_user_id" is not null and "auto_access_invites"."revoked_at" is null)
  )
);
--> statement-breakpoint
CREATE TABLE "auto_access_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ownership_id" uuid NOT NULL,
	"auto_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"invited_by_user_id" text NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auto_access_member_status_check" CHECK (
    ("auto_access_members"."status" = 'active' and "auto_access_members"."ended_at" is null)
    or ("auto_access_members"."status" in ('revoked', 'left') and "auto_access_members"."ended_at" is not null and not "auto_access_members"."is_primary")
  )
);
--> statement-breakpoint
ALTER TABLE "attachments" DROP CONSTRAINT "attachment_ownership_fk";
--> statement-breakpoint
ALTER TABLE "attachments" DROP CONSTRAINT "attachment_event_fk";
--> statement-breakpoint
ALTER TABLE "attachments" DROP CONSTRAINT "attachment_fuel_record_fk";
--> statement-breakpoint
ALTER TABLE "attachments" DROP CONSTRAINT "attachment_expense_fk";
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT "expense_ownership_fk";
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT "expense_event_context_fk";
--> statement-breakpoint
ALTER TABLE "fuel_records" DROP CONSTRAINT "fuel_record_ownership_fk";
--> statement-breakpoint
ALTER TABLE "fuel_records" DROP CONSTRAINT "fuel_record_expense_fk";
--> statement-breakpoint
ALTER TABLE "auto_events" DROP CONSTRAINT "auto_event_ownership_fk";
--> statement-breakpoint
ALTER TABLE "mileage_records" DROP CONSTRAINT "mileage_ownership_fk";
--> statement-breakpoint
ALTER TABLE "mileage_records" DROP CONSTRAINT "mileage_event_fk";
--> statement-breakpoint
ALTER TABLE "mileage_records" DROP CONSTRAINT "mileage_fuel_fk";
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT "expense_context_key";--> statement-breakpoint
ALTER TABLE "fuel_records" DROP CONSTRAINT "fuel_record_context_key";--> statement-breakpoint
ALTER TABLE "auto_events" DROP CONSTRAINT "auto_event_context_key";--> statement-breakpoint
ALTER TABLE "auto_ownerships" ADD CONSTRAINT "auto_ownership_period_auto_key" UNIQUE("id","auto_id");--> statement-breakpoint
ALTER TABLE "auto_events" ADD CONSTRAINT "auto_event_context_key" UNIQUE("id","ownership_id","auto_id");--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expense_context_key" UNIQUE("id","ownership_id","auto_id");--> statement-breakpoint
ALTER TABLE "fuel_records" ADD CONSTRAINT "fuel_record_context_key" UNIQUE("id","ownership_id","auto_id");--> statement-breakpoint
ALTER TABLE "auto_access_invites" ADD CONSTRAINT "auto_access_invites_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_access_invites" ADD CONSTRAINT "auto_access_invites_used_by_user_id_user_id_fk" FOREIGN KEY ("used_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_access_invites" ADD CONSTRAINT "auto_access_invite_ownership_fk" FOREIGN KEY ("ownership_id","auto_id") REFERENCES "public"."auto_ownerships"("id","auto_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_access_members" ADD CONSTRAINT "auto_access_members_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_access_members" ADD CONSTRAINT "auto_access_members_invited_by_user_id_user_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_access_members" ADD CONSTRAINT "auto_access_member_ownership_fk" FOREIGN KEY ("ownership_id","auto_id") REFERENCES "public"."auto_ownerships"("id","auto_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auto_access_invite_ownership_idx" ON "auto_access_invites" USING btree ("ownership_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "auto_access_member_active_key" ON "auto_access_members" USING btree ("ownership_id","user_id") WHERE "auto_access_members"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "auto_access_member_primary_user_key" ON "auto_access_members" USING btree ("user_id") WHERE "auto_access_members"."is_primary";--> statement-breakpoint
CREATE INDEX "auto_access_member_user_active_idx" ON "auto_access_members" USING btree ("user_id","joined_at" DESC NULLS LAST) WHERE "auto_access_members"."status" = 'active';--> statement-breakpoint
CREATE INDEX "auto_access_member_ownership_idx" ON "auto_access_members" USING btree ("ownership_id","status");--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachment_ownership_fk" FOREIGN KEY ("ownership_id","auto_id") REFERENCES "public"."auto_ownerships"("id","auto_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachment_event_fk" FOREIGN KEY ("event_id","ownership_id","auto_id") REFERENCES "public"."auto_events"("id","ownership_id","auto_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachment_fuel_record_fk" FOREIGN KEY ("fuel_record_id","ownership_id","auto_id") REFERENCES "public"."fuel_records"("id","ownership_id","auto_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachment_expense_fk" FOREIGN KEY ("expense_id","ownership_id","auto_id") REFERENCES "public"."expenses"("id","ownership_id","auto_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expense_ownership_fk" FOREIGN KEY ("ownership_id","auto_id") REFERENCES "public"."auto_ownerships"("id","auto_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expense_event_context_fk" FOREIGN KEY ("event_id","ownership_id","auto_id") REFERENCES "public"."auto_events"("id","ownership_id","auto_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_records" ADD CONSTRAINT "fuel_records_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_records" ADD CONSTRAINT "fuel_record_ownership_fk" FOREIGN KEY ("ownership_id","auto_id") REFERENCES "public"."auto_ownerships"("id","auto_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_records" ADD CONSTRAINT "fuel_record_expense_fk" FOREIGN KEY ("expense_id","ownership_id","auto_id") REFERENCES "public"."expenses"("id","ownership_id","auto_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_events" ADD CONSTRAINT "auto_events_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_events" ADD CONSTRAINT "auto_event_ownership_fk" FOREIGN KEY ("ownership_id","auto_id") REFERENCES "public"."auto_ownerships"("id","auto_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mileage_records" ADD CONSTRAINT "mileage_records_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mileage_records" ADD CONSTRAINT "mileage_ownership_fk" FOREIGN KEY ("ownership_id","auto_id") REFERENCES "public"."auto_ownerships"("id","auto_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mileage_records" ADD CONSTRAINT "mileage_event_fk" FOREIGN KEY ("event_id","ownership_id","auto_id") REFERENCES "public"."auto_events"("id","ownership_id","auto_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mileage_records" ADD CONSTRAINT "mileage_fuel_fk" FOREIGN KEY ("fuel_record_id","ownership_id","auto_id") REFERENCES "public"."fuel_records"("id","ownership_id","auto_id") ON DELETE cascade ON UPDATE no action;
