-- NOTE for the contract release: the snapshot (meta/0005_snapshot.json) intentionally omits workout_sets.to_failure
-- (see the comment on workoutSets in schema/training.ts), and drizzle-kit does not track the trigger. So the contract
-- migration must be hand-written (drizzle-kit `generate --custom`): DROP TRIGGER, DROP FUNCTION, then DROP COLUMN,
-- in that order (the trigger function reads the column).
-- Set types (decision 0013), EXPAND release: workout_sets gets one `set_type` (warm_up | normal | failure) next to the
-- old to_failure boolean. The generated structure is kept; the data and trigger steps are hand-written.
-- Vercel runs this migration BEFORE the new app serves traffic, and Instant Rollback can bring the old app back, so
-- for a while both app versions read and write this table. to_failure is dropped in a later "contract" migration.

-- 1. The enum (same pattern as "unit").
CREATE TYPE "public"."set_type" AS ENUM('warm_up', 'normal', 'failure');--> statement-breakpoint

-- 2. Nullable first, and with NO default: existing rows have no value until step 3, and a default would hide from
-- the trigger (step 4) that the old app simply never mentions the column.
ALTER TABLE "workout_sets" ADD COLUMN "set_type" "set_type";--> statement-breakpoint

-- 3. Backfill history: a set flagged to-failure becomes 'failure', every other set 'normal'. Warm-ups did not exist yet.
UPDATE "workout_sets" SET "set_type" = CASE WHEN "to_failure" THEN 'failure'::"set_type" ELSE 'normal'::"set_type" END;--> statement-breakpoint

-- 4. Keep the two columns in step while old and new code both write. A BEFORE row trigger may change the row
-- before it is stored, so it also runs before the NOT NULL check of step 5.
--   INSERT: set_type missing (old app)  -> derive it from to_failure.
--           set_type given (new app)    -> to_failure follows it.
--   UPDATE: set_type changed (new app)  -> to_failure follows it (wins if both changed).
--           else to_failure changed (old app) -> derive set_type from it.
CREATE FUNCTION "workout_sets_sync_set_type"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."set_type" IS NULL THEN
      NEW."set_type" := CASE WHEN NEW."to_failure" THEN 'failure'::"set_type" ELSE 'normal'::"set_type" END;
    ELSE
      NEW."to_failure" := (NEW."set_type" = 'failure');
    END IF;
  ELSE
    IF NEW."set_type" IS DISTINCT FROM OLD."set_type" THEN
      NEW."to_failure" := (NEW."set_type" = 'failure');
    ELSIF NEW."to_failure" IS DISTINCT FROM OLD."to_failure" THEN
      NEW."set_type" := CASE WHEN NEW."to_failure" THEN 'failure'::"set_type" ELSE 'normal'::"set_type" END;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER "workout_sets_sync_set_type" BEFORE INSERT OR UPDATE ON "workout_sets"
FOR EACH ROW EXECUTE FUNCTION "workout_sets_sync_set_type"();--> statement-breakpoint

-- 5. Every row has a value now (backfill) and every future row gets one (trigger), so enforce it.
ALTER TABLE "workout_sets" ALTER COLUMN "set_type" SET NOT NULL;
