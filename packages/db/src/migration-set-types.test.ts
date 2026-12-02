// Migration 0005 (set types, EXPAND release) run on data written the OLD way, and the sync trigger it installs.
// Like migration-shared-gyms.test.ts: apply 0000-0004, insert old-style rows with raw SQL, then apply 0005.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { setup } from "./repositories/test-utils";

const folder = fileURLToPath(new URL("./migrations", import.meta.url));
const files = readdirSync(folder).filter((f) => f.endsWith(".sql")).sort();

async function apply(pg: PGlite, file: string) {
  for (const statement of readFileSync(`${folder}/${file}`, "utf8").split("--> statement-breakpoint")) {
    if (statement.trim()) await pg.exec(statement);
  }
}

const U = "00000000-0000-4000-8000-00000000000a";
const E = "00000000-0000-4000-8000-0000000000e1";
const L = "00000000-0000-4000-8000-0000000000a1";
const W = "00000000-0000-4000-8000-0000000000c1";
const WE = "00000000-0000-4000-8000-0000000000f1";

/** The schema as it was before 0005, with one workout exercise ready to hold sets. */
async function oldDatabase() {
  expect(files[5]).toBe("0005_set_types.sql");
  const pg = new PGlite();
  for (const file of files.slice(0, 5)) await apply(pg, file);
  await pg.exec(`
    insert into users (id, name, email) values ('${U}', 'A', 'a@x.test');
    insert into exercises (id, slug, name_en, name_es, muscle_group, equipment, default_unit, weight_step, load_mode)
      values ('${E}', 'leg-press', 'Leg press', 'Prensa', 'legs', 'machine', 'kg', 2.5, 'total');
    insert into locations (id, created_by, name, name_key) values ('${L}', '${U}', 'Gym', 'gym');
    insert into workouts (id, user_id, location_id, performed_on) values ('${W}', '${U}', '${L}', '2026-03-01');
    insert into workout_exercises (id, workout_id, exercise_id, position) values ('${WE}', '${W}', '${E}', 0);
  `);
  return pg;
}

const sets = async (pg: PGlite) =>
  (await pg.query<{ set_number: number; set_type: string; to_failure: boolean }>(
    "select set_number, set_type, to_failure from workout_sets order by set_number",
  )).rows;
const insertOld = (pg: PGlite, n: number, toFailure: boolean) =>
  pg.exec(`insert into workout_sets (workout_exercise_id, set_number, reps, weight, unit, to_failure) values ('${WE}', ${n}, 10, 20, 'kg', ${toFailure})`);

describe("migration 0005_set_types", () => {
  it("works on an empty database", async () => {
    const pg = await oldDatabase();
    await pg.exec(`delete from workout_exercises`);
    await apply(pg, files[5]!);
    expect(await sets(pg)).toEqual([]);
  });

  it("backfills rows written before it: to_failure true -> failure, false -> normal", async () => {
    const pg = await oldDatabase();
    await insertOld(pg, 1, false);
    await insertOld(pg, 2, true);
    await apply(pg, files[5]!);
    expect(await sets(pg)).toEqual([
      { set_number: 1, set_type: "normal", to_failure: false },
      { set_number: 2, set_type: "failure", to_failure: true },
    ]);
  });
});

describe("the set_type / to_failure sync trigger", () => {
  async function migrated() {
    const pg = await oldDatabase();
    await apply(pg, files[5]!);
    return pg;
  }

  it("old app INSERT (no set_type): derived from to_failure", async () => {
    const pg = await migrated();
    await insertOld(pg, 1, true);
    await insertOld(pg, 2, false);
    expect(await sets(pg)).toEqual([
      { set_number: 1, set_type: "failure", to_failure: true },
      { set_number: 2, set_type: "normal", to_failure: false },
    ]);
  });

  it("old app UPDATE of to_failure: set_type follows, both ways", async () => {
    const pg = await migrated();
    await insertOld(pg, 1, false);
    await pg.exec(`update workout_sets set to_failure = true`);
    expect(await sets(pg)).toEqual([{ set_number: 1, set_type: "failure", to_failure: true }]);
    await pg.exec(`update workout_sets set to_failure = false`);
    expect(await sets(pg)).toEqual([{ set_number: 1, set_type: "normal", to_failure: false }]);
  });

  it("an old-app UPDATE that leaves to_failure alone keeps a warm-up a warm-up", async () => {
    const pg = await migrated();
    await pg.exec(`insert into workout_sets (workout_exercise_id, set_number, reps, weight, unit, set_type) values ('${WE}', 1, 10, 20, 'kg', 'warm_up')`);
    await pg.exec(`update workout_sets set reps = 12, to_failure = false`);
    expect(await sets(pg)).toEqual([{ set_number: 1, set_type: "warm_up", to_failure: false }]);
  });

  it("new app INSERT with set_type: to_failure follows, whatever it was given", async () => {
    const pg = await migrated();
    const insert = (n: number, type: string, flag: boolean) =>
      pg.exec(`insert into workout_sets (workout_exercise_id, set_number, reps, weight, unit, set_type, to_failure) values ('${WE}', ${n}, 10, 20, 'kg', '${type}', ${flag})`);
    await insert(1, "failure", false);
    await insert(2, "normal", true);
    await insert(3, "warm_up", true);
    expect(await sets(pg)).toEqual([
      { set_number: 1, set_type: "failure", to_failure: true },
      { set_number: 2, set_type: "normal", to_failure: false },
      { set_number: 3, set_type: "warm_up", to_failure: false },
    ]);
  });

  it("new app UPDATE of set_type: to_failure follows", async () => {
    const pg = await migrated();
    await insertOld(pg, 1, false);
    await pg.exec(`update workout_sets set set_type = 'failure'`);
    expect(await sets(pg)).toEqual([{ set_number: 1, set_type: "failure", to_failure: true }]);
    await pg.exec(`update workout_sets set set_type = 'warm_up'`);
    expect(await sets(pg)).toEqual([{ set_number: 1, set_type: "warm_up", to_failure: false }]);
  });

  it("an UPDATE that changes both columns: set_type wins", async () => {
    const pg = await migrated();
    await insertOld(pg, 1, false);
    await pg.exec(`update workout_sets set set_type = 'warm_up', to_failure = true`);
    expect(await sets(pg)).toEqual([{ set_number: 1, set_type: "warm_up", to_failure: false }]);
    await pg.exec(`update workout_sets set set_type = 'failure', to_failure = false`);
    expect(await sets(pg)).toEqual([{ set_number: 1, set_type: "failure", to_failure: true }]);
  });

  it("a Failure set created through the repository reads back with to_failure = true (what the old build sees after a rollback)", async () => {
    const t = await setup();
    const locationId = (await t.repos.locations.findOrCreate(t.userA, "Gym")).id;
    await t.repos.workouts.create(t.userA, {
      locationId, performedOn: "2026-03-01",
      exercises: [{ exerciseId: await t.exerciseId("incline-barbell-press"), sets: [
        { reps: 10, weight: { value: 20, unit: "kg" }, setType: "normal" },
        { reps: 8, weight: { value: 20, unit: "kg" }, setType: "failure" },
        { reps: 12, weight: { value: 10, unit: "kg" }, setType: "warm_up" },
      ] }],
    });
    const rows = (await t.db.execute(sql`select set_type, to_failure from workout_sets order by set_number`)) as { rows: unknown[] };
    expect(rows.rows).toEqual([
      { set_type: "normal", to_failure: false },
      { set_type: "failure", to_failure: true },
      { set_type: "warm_up", to_failure: false },
    ]);
  });

  it("set_type is NOT NULL for good", async () => {
    const pg = await migrated();
    await insertOld(pg, 1, false);
    await expect(pg.exec(`update workout_sets set set_type = null`)).rejects.toThrow();
  });
});
