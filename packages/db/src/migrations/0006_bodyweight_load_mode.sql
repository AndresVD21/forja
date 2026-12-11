-- Bodyweight exercises (decision 0015): a third load mode, and the bar check rewritten around per_side.
-- This migration only ADDS (an enum value, a looser-in-wording check), so no existing row changes and the previous
-- app build keeps working against it.
-- Why the check says `<> 'per_side'` and never names the new value: drizzle runs all pending migrations in ONE
-- transaction, and Postgres refuses to USE an enum value in the transaction that added it ("unsafe use of new value").
-- ADD VALUE below is the only place 'bodyweight' may appear in this file. Meaning: per_side needs a bar, every other
-- mode (total, bodyweight) must have none.

ALTER TYPE "public"."load_mode" ADD VALUE 'bodyweight';--> statement-breakpoint
ALTER TABLE "exercises" DROP CONSTRAINT "exercises_bar_weight_matches_load_mode";--> statement-breakpoint
ALTER TABLE "exercises" ADD CONSTRAINT "exercises_bar_weight_matches_load_mode" CHECK (("exercises"."load_mode" = 'per_side' and "exercises"."bar_weight" is not null and "exercises"."bar_weight_unit" is not null)
        or ("exercises"."load_mode" <> 'per_side' and "exercises"."bar_weight" is null and "exercises"."bar_weight_unit" is null));