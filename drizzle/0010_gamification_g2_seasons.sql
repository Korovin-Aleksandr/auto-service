CREATE TABLE "gamification_seasons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(16) NOT NULL,
	"title" varchar(64) NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"target_points" integer DEFAULT 100 NOT NULL,
	"rules_version" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gamification_seasons_code_unique" UNIQUE("code"),
	CONSTRAINT "gamification_season_range_check" CHECK ("gamification_seasons"."ends_at" > "gamification_seasons"."starts_at"),
	CONSTRAINT "gamification_season_target_check" CHECK ("gamification_seasons"."target_points" > 0),
	CONSTRAINT "gamification_season_status_check" CHECK ("gamification_seasons"."status" in ('active', 'closed'))
);
--> statement-breakpoint
CREATE TABLE "gamification_season_awards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"season_id" uuid NOT NULL,
	"auto_id" uuid NOT NULL,
	"code" varchar(64) NOT NULL,
	"xp_awarded" integer NOT NULL,
	"rank" integer,
	"awarded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gamification_season_award_xp_check" CHECK ("gamification_season_awards"."xp_awarded" > 0)
);
--> statement-breakpoint
CREATE TABLE "gamification_season_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"season_id" uuid NOT NULL,
	"auto_id" uuid NOT NULL,
	"eligible" boolean DEFAULT false NOT NULL,
	"raw_score_tenths" integer DEFAULT 0 NOT NULL,
	"season_score" integer DEFAULT 0 NOT NULL,
	"breakdown" jsonb NOT NULL,
	"final_global_rank" integer,
	"final_brand_rank" integer,
	"final_model_rank" integer,
	"final_percentile" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gamification_season_score_raw_check" CHECK ("gamification_season_scores"."raw_score_tenths" >= 0),
	CONSTRAINT "gamification_season_score_norm_check" CHECK ("gamification_season_scores"."season_score" between 0 and 100)
);
--> statement-breakpoint
ALTER TABLE "auto_ownerships" DROP CONSTRAINT "auto_ownership_status_check";--> statement-breakpoint
ALTER TABLE "auto_ownerships" ADD COLUMN "rating_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "gamification_season_awards" ADD CONSTRAINT "gamification_season_awards_season_id_gamification_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."gamification_seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_season_awards" ADD CONSTRAINT "gamification_season_awards_auto_id_autos_id_fk" FOREIGN KEY ("auto_id") REFERENCES "public"."autos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_season_scores" ADD CONSTRAINT "gamification_season_scores_season_id_gamification_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."gamification_seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gamification_season_scores" ADD CONSTRAINT "gamification_season_scores_auto_id_autos_id_fk" FOREIGN KEY ("auto_id") REFERENCES "public"."autos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gamification_season_status_ends_idx" ON "gamification_seasons" USING btree ("status","ends_at");--> statement-breakpoint
CREATE INDEX "gamification_season_range_idx" ON "gamification_seasons" USING btree ("starts_at","ends_at");--> statement-breakpoint
CREATE UNIQUE INDEX "gamification_season_award_unique_key" ON "gamification_season_awards" USING btree ("season_id","auto_id","code");--> statement-breakpoint
CREATE INDEX "gamification_season_award_auto_idx" ON "gamification_season_awards" USING btree ("auto_id","awarded_at");--> statement-breakpoint
CREATE UNIQUE INDEX "gamification_season_score_unique_key" ON "gamification_season_scores" USING btree ("season_id","auto_id");--> statement-breakpoint
CREATE INDEX "gamification_season_score_rank_idx" ON "gamification_season_scores" USING btree ("season_id","eligible","raw_score_tenths","auto_id");--> statement-breakpoint
CREATE INDEX "auto_ownership_rating_enabled_idx" ON "auto_ownerships" USING btree ("auto_id") WHERE "auto_ownerships"."status" = 'active' and "auto_ownerships"."rating_enabled";--> statement-breakpoint
ALTER TABLE "auto_ownerships" ADD CONSTRAINT "auto_ownership_status_check" CHECK (
    ("auto_ownerships"."status" = 'active' and "auto_ownerships"."ended_at" is null and "auto_ownerships"."sale_mileage" is null and "auto_ownerships"."sale_price" is null)
    or ("auto_ownerships"."status" = 'ended' and "auto_ownerships"."ended_at" is not null and "auto_ownerships"."ended_at" >= "auto_ownerships"."started_at" and not "auto_ownerships"."is_primary" and not "auto_ownerships"."rating_enabled")
  );