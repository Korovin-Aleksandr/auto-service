CREATE TABLE "auto_achievements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auto_id" uuid NOT NULL,
	"code" varchar(64) NOT NULL,
	"tier" text,
	"period_year" integer,
	"xp_awarded" integer NOT NULL,
	"unlocked_by_user_id" text,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "auto_achievement_tier_check" CHECK ("auto_achievements"."tier" is null or "auto_achievements"."tier" in ('bronze', 'silver', 'gold', 'platinum', 'diamond')),
	CONSTRAINT "auto_achievement_year_check" CHECK ("auto_achievements"."period_year" is null or "auto_achievements"."period_year" between 2000 and 2100),
	CONSTRAINT "auto_achievement_xp_check" CHECK ("auto_achievements"."xp_awarded" > 0)
);
--> statement-breakpoint
CREATE TABLE "user_achievements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"code" varchar(64) NOT NULL,
	"period_year" integer,
	"xp_awarded" integer NOT NULL,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "user_achievement_year_check" CHECK ("user_achievements"."period_year" is null or "user_achievements"."period_year" between 2000 and 2100),
	CONSTRAINT "user_achievement_xp_check" CHECK ("user_achievements"."xp_awarded" > 0)
);
--> statement-breakpoint
CREATE TABLE "xp_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_type" text NOT NULL,
	"auto_id" uuid,
	"user_id" text,
	"amount" integer NOT NULL,
	"reason" text NOT NULL,
	"achievement_code" varchar(64) NOT NULL,
	"tier" text,
	"period_year" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "xp_ledger_subject_check" CHECK (
    ("xp_ledger"."subject_type" = 'auto' and "xp_ledger"."auto_id" is not null and "xp_ledger"."user_id" is null)
    or ("xp_ledger"."subject_type" = 'user' and "xp_ledger"."user_id" is not null and "xp_ledger"."auto_id" is null)
  ),
	CONSTRAINT "xp_ledger_reason_check" CHECK ("xp_ledger"."reason" in ('achievement_unlock', 'moderation_revoke')),
	CONSTRAINT "xp_ledger_amount_check" CHECK ("xp_ledger"."amount" <> 0),
	CONSTRAINT "xp_ledger_tier_check" CHECK ("xp_ledger"."tier" is null or "xp_ledger"."tier" in ('bronze', 'silver', 'gold', 'platinum', 'diamond'))
);
--> statement-breakpoint
CREATE TABLE "auto_license_plate_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auto_id" uuid NOT NULL,
	"ownership_id" uuid NOT NULL,
	"changed_by_user_id" text NOT NULL,
	"license_plate" varchar(9) NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_to" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auto_license_plate_history_format" CHECK ("auto_license_plate_history"."license_plate" ~ '^[ABEKMHOPCTYX][0-9]{3}[ABEKMHOPCTYX]{2}[0-9]{2,3}$'),
	CONSTRAINT "auto_license_plate_history_range" CHECK ("auto_license_plate_history"."effective_to" is null or "auto_license_plate_history"."effective_to" >= "auto_license_plate_history"."effective_from")
);
--> statement-breakpoint
UPDATE "autos"
SET "fuel_type" = CASE
  WHEN lower(coalesce("fuel_type", '')) ~ '(diesel|дизел|дт)' THEN 'diesel'
  ELSE 'gasoline'
END
WHERE "fuel_type" IS NULL OR "fuel_type" NOT IN ('gasoline', 'diesel');--> statement-breakpoint
ALTER TABLE "autos" ALTER COLUMN "fuel_type" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "auto_ownerships" ADD COLUMN "license_plate" varchar(9);--> statement-breakpoint
WITH ranked AS (
  SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS rn
  FROM "auto_ownerships"
  WHERE "license_plate" IS NULL
)
UPDATE "auto_ownerships" AS o
SET "license_plate" = 'A' || lpad(((ranked.rn - 1) % 1000)::text, 3, '0') || 'AA' || lpad((10 + ((ranked.rn - 1) / 1000) % 90)::text, 2, '0')
FROM ranked
WHERE o."id" = ranked."id";--> statement-breakpoint
ALTER TABLE "auto_ownerships" ALTER COLUMN "license_plate" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "auto_achievements" ADD CONSTRAINT "auto_achievements_auto_id_autos_id_fk" FOREIGN KEY ("auto_id") REFERENCES "public"."autos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_achievements" ADD CONSTRAINT "auto_achievements_unlocked_by_user_id_user_id_fk" FOREIGN KEY ("unlocked_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "xp_ledger" ADD CONSTRAINT "xp_ledger_auto_id_autos_id_fk" FOREIGN KEY ("auto_id") REFERENCES "public"."autos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "xp_ledger" ADD CONSTRAINT "xp_ledger_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_license_plate_history" ADD CONSTRAINT "auto_license_plate_history_ownership_fk" FOREIGN KEY ("ownership_id","auto_id","changed_by_user_id") REFERENCES "public"."auto_ownerships"("id","auto_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "auto_license_plate_history" ("auto_id", "ownership_id", "changed_by_user_id", "license_plate", "effective_from", "effective_to", "created_at")
SELECT
  "auto_id",
  "id",
  "user_id",
  "license_plate",
  "created_at",
  CASE WHEN "status" = 'ended' THEN GREATEST("updated_at", "created_at") ELSE NULL END,
  "created_at"
FROM "auto_ownerships";--> statement-breakpoint
CREATE UNIQUE INDEX "auto_achievement_unique_key" ON "auto_achievements" USING btree ("auto_id","code",coalesce("tier", ''),coalesce("period_year", 0));--> statement-breakpoint
CREATE INDEX "auto_achievement_auto_unlocked_idx" ON "auto_achievements" USING btree ("auto_id","unlocked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "user_achievement_unique_key" ON "user_achievements" USING btree ("user_id","code",coalesce("period_year", 0));--> statement-breakpoint
CREATE INDEX "user_achievement_user_unlocked_idx" ON "user_achievements" USING btree ("user_id","unlocked_at");--> statement-breakpoint
CREATE INDEX "xp_ledger_auto_idx" ON "xp_ledger" USING btree ("auto_id","created_at");--> statement-breakpoint
CREATE INDEX "xp_ledger_user_idx" ON "xp_ledger" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "auto_license_plate_history_active_key" ON "auto_license_plate_history" USING btree ("ownership_id") WHERE "auto_license_plate_history"."effective_to" is null;--> statement-breakpoint
CREATE INDEX "auto_license_plate_history_auto_idx" ON "auto_license_plate_history" USING btree ("auto_id","effective_from");--> statement-breakpoint
CREATE INDEX "expense_auto_manual_created_idx" ON "expenses" USING btree ("auto_id","created_at") WHERE "expenses"."source" = 'manual';--> statement-breakpoint
CREATE INDEX "expense_author_manual_created_idx" ON "expenses" USING btree ("author_id","created_at") WHERE "expenses"."source" = 'manual';--> statement-breakpoint
CREATE INDEX "fuel_record_auto_created_idx" ON "fuel_records" USING btree ("auto_id","created_at");--> statement-breakpoint
CREATE INDEX "fuel_record_author_created_idx" ON "fuel_records" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "auto_ownership_active_license_plate_key" ON "auto_ownerships" USING btree ("license_plate") WHERE "auto_ownerships"."status" = 'active';--> statement-breakpoint
CREATE INDEX "auto_event_auto_created_idx" ON "auto_events" USING btree ("auto_id","created_at");--> statement-breakpoint
CREATE INDEX "auto_event_author_created_idx" ON "auto_events" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "mileage_auto_created_idx" ON "mileage_records" USING btree ("auto_id","created_at");--> statement-breakpoint
CREATE INDEX "mileage_author_manual_created_idx" ON "mileage_records" USING btree ("author_id","created_at") WHERE "mileage_records"."source" = 'manual';--> statement-breakpoint
ALTER TABLE "autos" ADD CONSTRAINT "auto_fuel_type_check" CHECK ("autos"."fuel_type" in ('gasoline', 'diesel'));--> statement-breakpoint
ALTER TABLE "auto_ownerships" ADD CONSTRAINT "auto_ownership_license_plate_format" CHECK ("auto_ownerships"."license_plate" ~ '^[ABEKMHOPCTYX][0-9]{3}[ABEKMHOPCTYX]{2}[0-9]{2,3}$');