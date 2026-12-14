// Migration 0006 (bodyweight load mode, decision 0015): old rows survive, the new value works, the rewritten check
// still guards the bar. Like migration-set-types.test.ts: apply 0000-0005, insert old rows with raw SQL, then 0006.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

const folder = fileURLToPath(new URL("./migrations", import.meta.url));
const files = readdirSync(folder).filter((f) => f.endsWith(".sql")).sort();
const statementsOf = (file: string) =>
  readFileSync(`${folder}/${file}`, "utf8").split("--> statement-breakpoint").filter((s) => s.trim());

async function apply(pg: PGlite, file: string) {
  for (const statement of statementsOf(file)) await pg.exec(statement);
}

const insertExercise = (slug: string, mode: string, bar: string) =>
  `insert into exercises (slug, name_en, name_es, muscle_group, equipment, default_unit, weight_step, load_mode, bar_weight, bar_weight_unit)
   values ('${slug}', '${slug}', '${slug}', 'chest', 'x', 'kg', 2.5, '${mode}', ${bar})`;

async function oldDatabase() {
  expect(files[6]).toBe("0006_bodyweight_load_mode.sql");
  const pg = new PGlite();
  for (const file of files.slice(0, 6)) await apply(pg, file);
  await pg.exec(insertExercise("old-total", "total", "null, null"));
  await pg.exec(insertExercise("old-per-side", "per_side", "20, 'kg'"));
  return pg;
}

describe("migration 0006_bodyweight_load_mode", () => {
  it("applies from an empty database through the full file list", async () => {
    const pg = new PGlite();
    for (const file of files) await apply(pg, file);
    await pg.exec(insertExercise("dips", "bodyweight", "null, null"));
  });

  it("only the ADD VALUE statement names 'bodyweight'", () => {
    const named = statementsOf(files[6]!).filter((s) => s.replace(/--.*$/gm, "").includes("bodyweight"));
    expect(named).toHaveLength(1);
    expect(named[0]).toContain("ADD VALUE");
  });

  it("runs in one transaction, as drizzle does, and leaves old rows untouched", async () => {
    const pg = await oldDatabase();
    const before = (await pg.query("select * from exercises order by slug")).rows;
    await pg.exec(`begin;\n${statementsOf(files[6]!).join(";\n")};\ncommit;`);
    expect((await pg.query("select * from exercises order by slug")).rows).toEqual(before);
  });

  describe("after it", () => {
    async function migrated() {
      const pg = await oldDatabase();
      await apply(pg, files[6]!);
      return pg;
    }

    it("accepts a bodyweight exercise without a bar", async () => {
      const pg = await migrated();
      await pg.exec(insertExercise("dips", "bodyweight", "null, null"));
      expect((await pg.query("select load_mode from exercises where slug = 'dips'")).rows).toEqual([{ load_mode: "bodyweight" }]);
    });

    it("refuses a bodyweight exercise with a bar", async () => {
      const pg = await migrated();
      await expect(pg.exec(insertExercise("dips", "bodyweight", "20, 'kg'"))).rejects.toThrow(/exercises_bar_weight_matches_load_mode/);
    });

    it("still refuses per_side without a bar, and total with one", async () => {
      const pg = await migrated();
      await expect(pg.exec(insertExercise("a", "per_side", "null, null"))).rejects.toThrow(/exercises_bar_weight_matches_load_mode/);
      await expect(pg.exec(insertExercise("b", "total", "20, 'kg'"))).rejects.toThrow(/exercises_bar_weight_matches_load_mode/);
    });
  });
});
