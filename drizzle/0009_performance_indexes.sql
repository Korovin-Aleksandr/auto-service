DROP INDEX "mileage_history_idx";--> statement-breakpoint
CREATE INDEX "expense_auto_positive_idx" ON "expenses" USING btree ("auto_id") WHERE "expenses"."amount" > 0;--> statement-breakpoint
CREATE INDEX "auto_achievement_unlocked_by_idx" ON "auto_achievements" USING btree ("unlocked_by_user_id") WHERE "auto_achievements"."unlocked_by_user_id" is not null;--> statement-breakpoint
CREATE INDEX "auto_license_plate_history_ownership_idx" ON "auto_license_plate_history" USING btree ("ownership_id");--> statement-breakpoint
CREATE INDEX "auto_ownership_user_active_idx" ON "auto_ownerships" USING btree ("user_id","is_primary" DESC NULLS LAST,"started_at" DESC NULLS LAST,"created_at" DESC NULLS LAST) WHERE "auto_ownerships"."status" = 'active';--> statement-breakpoint
CREATE INDEX "mileage_auto_manual_created_idx" ON "mileage_records" USING btree ("auto_id","created_at") WHERE "mileage_records"."source" = 'manual';--> statement-breakpoint
CREATE INDEX "mileage_history_idx" ON "mileage_records" USING btree ("ownership_id","recorded_at",(case "source" when 'purchase' then 0 when 'sale' then 2 else 1 end),"created_at","id");