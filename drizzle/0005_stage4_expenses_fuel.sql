CREATE TABLE "fuel_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auto_id" uuid NOT NULL,
	"ownership_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"expense_id" uuid NOT NULL,
	"fuel_type" text NOT NULL,
	"liters" numeric(10, 3) NOT NULL,
	"price_per_liter" bigint NOT NULL,
	"distance_km" numeric(10, 1),
	"odometer" integer,
	"gas_station" varchar(150),
	"description" varchar(500),
	"refueled_at" timestamp with time zone NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fuel_records_expense_id_unique" UNIQUE("expense_id"),
	CONSTRAINT "fuel_record_context_key" UNIQUE("id","ownership_id","auto_id","author_id"),
	CONSTRAINT "fuel_record_type_check" CHECK ("fuel_records"."fuel_type" in ('ai92', 'ai95', 'ai98', 'ai100', 'diesel')),
	CONSTRAINT "fuel_record_liters_check" CHECK ("fuel_records"."liters" > 0 and "fuel_records"."liters" <> 'NaN'::numeric),
	CONSTRAINT "fuel_record_price_check" CHECK ("fuel_records"."price_per_liter" > 0),
	CONSTRAINT "fuel_record_distance_check" CHECK ("fuel_records"."distance_km" > 0 and "fuel_records"."distance_km" <> 'NaN'::numeric),
	CONSTRAINT "fuel_record_odometer_check" CHECK ("fuel_records"."odometer" between 0 and 9999999)
);
--> statement-breakpoint
ALTER TABLE "expenses" DROP CONSTRAINT "expense_category_check";--> statement-breakpoint
ALTER TABLE "mileage_records" DROP CONSTRAINT "mileage_source_check";--> statement-breakpoint
ALTER TABLE "expenses" ALTER COLUMN "event_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN "source" text;--> statement-breakpoint
UPDATE "expenses" SET "source" = 'event';--> statement-breakpoint
ALTER TABLE "expenses" ALTER COLUMN "source" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN "description" varchar(500);--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "mileage_records" ADD COLUMN "fuel_record_id" uuid;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expense_context_key" UNIQUE("id","ownership_id","auto_id","author_id");--> statement-breakpoint
ALTER TABLE "fuel_records" ADD CONSTRAINT "fuel_record_ownership_fk" FOREIGN KEY ("ownership_id","auto_id","author_id") REFERENCES "public"."auto_ownerships"("id","auto_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fuel_records" ADD CONSTRAINT "fuel_record_expense_fk" FOREIGN KEY ("expense_id","ownership_id","auto_id","author_id") REFERENCES "public"."expenses"("id","ownership_id","auto_id","author_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fuel_record_ownership_time_key" ON "fuel_records" USING btree ("ownership_id","refueled_at");--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expense_ownership_fk" FOREIGN KEY ("ownership_id","auto_id","author_id") REFERENCES "public"."auto_ownerships"("id","auto_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mileage_records" ADD CONSTRAINT "mileage_fuel_fk" FOREIGN KEY ("fuel_record_id","ownership_id","auto_id","author_id") REFERENCES "public"."fuel_records"("id","ownership_id","auto_id","author_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mileage_records" ADD CONSTRAINT "mileage_records_fuel_record_id_unique" UNIQUE("fuel_record_id");--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expense_source_check" CHECK (
    ("expenses"."source" = 'event' and "expenses"."event_id" is not null)
    or ("expenses"."source" = 'manual' and "expenses"."event_id" is null)
    or ("expenses"."source" = 'fuel' and "expenses"."event_id" is null and "expenses"."category_id" = 'fuel')
  );--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expense_category_check" CHECK (
    "expenses"."category_id" in (
      'fuel', 'maintenance', 'repair', 'parts', 'tuning', 'improvement', 'tires', 'detailing',
      'insurance', 'tax', 'parking', 'car_wash', 'toll_road', 'fine', 'other'
    )
  );--> statement-breakpoint
ALTER TABLE "mileage_records" ADD CONSTRAINT "mileage_source_check" CHECK (
    ("mileage_records"."source" = 'event' and "mileage_records"."event_id" is not null and "mileage_records"."fuel_record_id" is null)
    or ("mileage_records"."source" = 'fuel' and "mileage_records"."fuel_record_id" is not null and "mileage_records"."event_id" is null)
    or ("mileage_records"."source" in ('manual', 'purchase', 'sale') and "mileage_records"."event_id" is null and "mileage_records"."fuel_record_id" is null)
  );
