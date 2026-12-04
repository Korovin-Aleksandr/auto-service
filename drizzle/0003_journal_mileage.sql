CREATE TABLE "auto_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auto_id" uuid NOT NULL,
	"ownership_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"category_id" text NOT NULL,
	"title" varchar(150) NOT NULL,
	"description" varchar(500),
	"event_date" date NOT NULL,
	"mileage" integer,
	"execution_type" text DEFAULT 'unspecified' NOT NULL,
	"service_center_name" varchar(150),
	"visibility" text DEFAULT 'private' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auto_event_context_key" UNIQUE("id","ownership_id","auto_id","author_id"),
	CONSTRAINT "auto_event_mileage_check" CHECK ("auto_events"."mileage" between 0 and 9999999),
	CONSTRAINT "auto_event_execution_check" CHECK ("auto_events"."execution_type" in ('self', 'service', 'dealer', 'unspecified')),
	CONSTRAINT "auto_event_visibility_check" CHECK ("auto_events"."visibility" = 'private'),
	CONSTRAINT "auto_event_title_check" CHECK (length(btrim("auto_events"."title")) > 0)
);
--> statement-breakpoint
CREATE TABLE "event_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"name" varchar(80) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"type" text NOT NULL,
	"position" integer NOT NULL,
	"name" varchar(150) NOT NULL,
	"manufacturer" varchar(120),
	"part_number" varchar(80),
	"quantity" numeric(10, 3),
	"description" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_item_type_check" CHECK ("event_items"."type" in ('work', 'part', 'material')),
	CONSTRAINT "event_item_position_check" CHECK ("event_items"."position" between 0 and 49),
	CONSTRAINT "event_item_name_check" CHECK (length(btrim("event_items"."name")) > 0),
	CONSTRAINT "event_item_quantity_check" CHECK ("event_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "event_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"revision_author_id" text NOT NULL,
	"previous_data" jsonb NOT NULL,
	"new_data" jsonb NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_revision_event_version_key" UNIQUE("event_id","version")
);
--> statement-breakpoint
CREATE TABLE "mileage_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auto_id" uuid NOT NULL,
	"ownership_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"event_id" uuid,
	"mileage" integer NOT NULL,
	"recorded_at" date NOT NULL,
	"source" text NOT NULL,
	"note" varchar(500),
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mileage_records_event_id_unique" UNIQUE("event_id"),
	CONSTRAINT "mileage_value_check" CHECK ("mileage_records"."mileage" between 0 and 9999999),
	CONSTRAINT "mileage_source_check" CHECK (
    ("mileage_records"."source" = 'event' and "mileage_records"."event_id" is not null)
    or ("mileage_records"."source" in ('manual', 'purchase', 'sale') and "mileage_records"."event_id" is null)
  )
);
--> statement-breakpoint
ALTER TABLE "auto_ownerships" ADD CONSTRAINT "auto_ownership_context_key" UNIQUE("id","auto_id","user_id");--> statement-breakpoint
ALTER TABLE "auto_events" ADD CONSTRAINT "auto_events_category_id_event_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."event_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auto_events" ADD CONSTRAINT "auto_event_ownership_fk" FOREIGN KEY ("ownership_id","auto_id","author_id") REFERENCES "public"."auto_ownerships"("id","auto_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_items" ADD CONSTRAINT "event_items_event_id_auto_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."auto_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_revisions" ADD CONSTRAINT "event_revisions_event_id_auto_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."auto_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_revisions" ADD CONSTRAINT "event_revisions_revision_author_id_user_id_fk" FOREIGN KEY ("revision_author_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mileage_records" ADD CONSTRAINT "mileage_ownership_fk" FOREIGN KEY ("ownership_id","auto_id","author_id") REFERENCES "public"."auto_ownerships"("id","auto_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mileage_records" ADD CONSTRAINT "mileage_event_fk" FOREIGN KEY ("event_id","ownership_id","auto_id","author_id") REFERENCES "public"."auto_events"("id","ownership_id","auto_id","author_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auto_event_history_idx" ON "auto_events" USING btree ("ownership_id","event_date","created_at","id");--> statement-breakpoint
CREATE INDEX "event_item_event_idx" ON "event_items" USING btree ("event_id","position");--> statement-breakpoint
CREATE INDEX "mileage_history_idx" ON "mileage_records" USING btree ("ownership_id","recorded_at","created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "mileage_ownership_boundary_key" ON "mileage_records" USING btree ("ownership_id","source") WHERE "mileage_records"."source" in ('purchase', 'sale');--> statement-breakpoint
INSERT INTO "event_categories" ("id", "name") VALUES
  ('maintenance', 'ТО'),
  ('repair', 'Ремонт'),
  ('tuning', 'Тюнинг'),
  ('improvement', 'Улучшения'),
  ('tires', 'Колёса'),
  ('detailing', 'Детейлинг'),
  ('diagnostics', 'Диагностика'),
  ('bodywork', 'Кузовные работы'),
  ('accident_damage', 'ДТП и повреждения'),
  ('travel', 'Путешествия'),
  ('photoshoot', 'Фотосессии'),
  ('milestone', 'Важные события'),
  ('documents', 'Документы'),
  ('other', 'Прочее');
--> statement-breakpoint
INSERT INTO "mileage_records" ("auto_id", "ownership_id", "author_id", "mileage", "recorded_at", "source", "created_at")
SELECT "auto_id", "id", "user_id", "purchase_mileage", "started_at", 'purchase', "created_at"
FROM "auto_ownerships" WHERE "purchase_mileage" IS NOT NULL
UNION ALL
SELECT "auto_id", "id", "user_id", "sale_mileage", "ended_at", 'sale', "updated_at"
FROM "auto_ownerships" WHERE "sale_mileage" IS NOT NULL;
