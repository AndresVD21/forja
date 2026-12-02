// Decision 0013, CONTRACT release rehearsal: after the contract migration drops trigger, function and to_failure,
// this build must keep working. If the Drizzle schema still named to_failure, every statement below would fail with
// 'column "to_failure" does not exist' (insert lists every column, select() lists every column).
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { exercises, users } from "./schema";
import * as schema from "./schema";
import { createRepositories } from "./repositories";

describe("this build after the contract migration", () => {
  it("creates, reads the detail and finds lastFor without the to_failure column", async () => {
    const pg = new PGlite();
    const db = drizzle(pg, { schema });
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)) });

    // The contract migration, in the required order.
    await pg.exec(`DROP TRIGGER "workout_sets_sync_set_type" ON "workout_sets"`);
    await pg.exec(`DROP FUNCTION "workout_sets_sync_set_type"()`);
    await pg.exec(`ALTER TABLE "workout_sets" DROP COLUMN "to_failure"`);

    const [user] = await db.insert(users).values({ name: "A", email: "a@example.com" }).returning({ id: users.id });
    const [exercise] = await db
      .insert(exercises)
      .values({ slug: "leg-press", nameEn: "Leg press", nameEs: "Prensa", muscleGroup: "legs", equipment: "machine", defaultUnit: "kg", weightStep: 2.5, loadMode: "total" })
      .returning({ id: exercises.id });
    const repos = createRepositories(db);
    const userId = user!.id;
    const exerciseId = exercise!.id;
    expect(await db.select({ id: exercises.id }).from(exercises).where(eq(exercises.id, exerciseId))).toHaveLength(1);

    const locationId = (await repos.locations.findOrCreate(userId, "Gym")).id;
    const created = await repos.workouts.create(userId, {
      locationId, performedOn: "2026-03-01",
      exercises: [{ exerciseId, sets: [
        { reps: 12, weight: { value: 10, unit: "kg" }, setType: "warm_up" },
        { reps: 8, weight: { value: 20, unit: "kg" }, setType: "failure" },
      ] }],
    });

    const detail = await repos.workouts.getById(userId, created.id); // what the detail page reads
    expect(detail.exercises[0]?.sets.map((s) => s.setType)).toEqual(["warm_up", "failure"]);
    const edited = await repos.workouts.update(userId, created.id, detail.version, {
      locationId, performedOn: "2026-03-01",
      exercises: [{ exerciseId, sets: [{ reps: 9, weight: { value: 20, unit: "kg" }, setType: "normal" }] }],
    });
    expect(edited.exercises[0]?.sets).toHaveLength(1);
    expect(await repos.workouts.listForUser(userId, { from: "2026-03-01", to: "2026-03-31" })).toHaveLength(1);
    expect(await repos.history.lastFor(userId, exerciseId, locationId)).toMatchObject({ source: "workout", locationMatched: true });
  });
});
