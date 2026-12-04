CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auto_id" uuid NOT NULL,
	"ownership_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"event_id" uuid NOT NULL,
	"category_id" text NOT NULL,
	"title" varchar(150) NOT NULL,
	"amount" bigint NOT NULL,
	"expense_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_event_id_unique" UNIQUE("event_id"),
	CONSTRAINT "expense_amount_check" CHECK ("expenses"."amount" between 0 and 99999999999),
	CONSTRAINT "expense_category_check" CHECK (
    "expenses"."category_id" in ('maintenance', 'repair', 'tuning', 'improvement', 'tires', 'detailing', 'other')
  )
);
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expense_event_context_fk" FOREIGN KEY ("event_id","ownership_id","auto_id","author_id") REFERENCES "public"."auto_events"("id","ownership_id","auto_id","author_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "expense_ownership_date_idx" ON "expenses" USING btree ("ownership_id","expense_date");