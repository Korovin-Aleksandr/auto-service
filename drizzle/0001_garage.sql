CREATE TABLE "autos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vin" varchar(17) NOT NULL,
	"brand_id" uuid NOT NULL,
	"model_id" uuid NOT NULL,
	"generation" varchar(80),
	"production_year" integer,
	"engine_code" varchar(50),
	"engine_volume" numeric(4, 2),
	"horsepower" integer,
	"fuel_type" varchar(50),
	"transmission" varchar(50),
	"drive_type" varchar(50),
	"body_type" varchar(50),
	"color" varchar(50),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "autos_vin_unique" UNIQUE("vin"),
	CONSTRAINT "auto_vin_format" CHECK ("autos"."vin" ~ '^[A-HJ-NPR-Z0-9]{17}$'),
	CONSTRAINT "auto_production_year_check" CHECK ("autos"."production_year" between 1886 and 2100),
	CONSTRAINT "auto_engine_volume_check" CHECK ("autos"."engine_volume" >= 0),
	CONSTRAINT "auto_horsepower_check" CHECK ("autos"."horsepower" between 1 and 9999)
);
--> statement-breakpoint
CREATE TABLE "auto_brands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(80) NOT NULL,
	"slug" text NOT NULL,
	"logo" text,
	"country" text,
	CONSTRAINT "auto_brands_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "auto_models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"slug" text NOT NULL,
	CONSTRAINT "auto_model_brand_slug_key" UNIQUE("brand_id","slug"),
	CONSTRAINT "auto_model_brand_id_key" UNIQUE("brand_id","id")
);
--> statement-breakpoint
CREATE TABLE "auto_ownerships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auto_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"started_at" date NOT NULL,
	"ended_at" date,
	"purchase_mileage" integer,
	"sale_mileage" integer,
	"purchase_price" bigint,
	"sale_price" bigint,
	"nickname" varchar(80),
	"description" varchar(1000),
	"status" text DEFAULT 'active' NOT NULL,
	"source" text DEFAULT 'user_declared' NOT NULL,
	"verification_status" text DEFAULT 'unverified' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auto_ownership_status_check" CHECK (
    ("auto_ownerships"."status" = 'active' and "auto_ownerships"."ended_at" is null and "auto_ownerships"."sale_mileage" is null and "auto_ownerships"."sale_price" is null)
    or ("auto_ownerships"."status" = 'ended' and "auto_ownerships"."ended_at" is not null and "auto_ownerships"."ended_at" >= "auto_ownerships"."started_at" and not "auto_ownerships"."is_primary")
  ),
	CONSTRAINT "auto_ownership_source_check" CHECK ("auto_ownerships"."source" = 'user_declared' and "auto_ownerships"."verification_status" = 'unverified'),
	CONSTRAINT "auto_ownership_mileage_check" CHECK ("auto_ownerships"."purchase_mileage" between 0 and 9999999 and "auto_ownerships"."sale_mileage" between 0 and 9999999),
	CONSTRAINT "auto_ownership_price_check" CHECK ("auto_ownerships"."purchase_price" between 0 and 99999999999 and "auto_ownerships"."sale_price" between 0 and 99999999999)
);
--> statement-breakpoint
ALTER TABLE "autos" ADD CONSTRAINT "auto_brand_model_fk" FOREIGN KEY ("brand_id","model_id") REFERENCES "public"."auto_models"("brand_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_models" ADD CONSTRAINT "auto_models_brand_id_auto_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."auto_brands"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_ownerships" ADD CONSTRAINT "auto_ownerships_auto_id_autos_id_fk" FOREIGN KEY ("auto_id") REFERENCES "public"."autos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_ownerships" ADD CONSTRAINT "auto_ownerships_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auto_brand_model_idx" ON "autos" USING btree ("brand_id","model_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auto_brand_name_key" ON "auto_brands" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "auto_model_brand_name_key" ON "auto_models" USING btree ("brand_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "auto_ownership_active_auto_key" ON "auto_ownerships" USING btree ("auto_id") WHERE "auto_ownerships"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "auto_ownership_primary_user_key" ON "auto_ownerships" USING btree ("user_id") WHERE "auto_ownerships"."is_primary";--> statement-breakpoint
CREATE INDEX "auto_ownership_user_auto_idx" ON "auto_ownerships" USING btree ("user_id","auto_id");--> statement-breakpoint
CREATE INDEX "auto_ownership_auto_idx" ON "auto_ownerships" USING btree ("auto_id");