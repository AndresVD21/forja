import { beforeAll, describe, expect, it } from "vitest";
import { expectNotFound, MISSING_ID, setup } from "./test-utils";

let t: Awaited<ReturnType<typeof setup>>;
let hacienda: string, valle: string, pasoancho: string, mall: string;
let pressId: string;
const kg = (value: number) => ({ value, unit: "kg" as const });

beforeAll(async () => {
  t = await setup();
  hacienda = (await t.repos.locations.findOrCreate(t.userA, "Hacienda")).id;
  valle = (await t.repos.locations.findOrCreate(t.userA, "Valle del Lili")).id;
  pasoancho = (await t.repos.locations.findOrCreate(t.userA, "Pasoancho")).id;
  mall = (await t.repos.locations.findOrCreate(t.userA, "Mall Plaza")).id;
  pressId = await t.exerciseId("incline-barbell-press");
});

const log = (locationId: string, performedOn: string, weight: number) =>
  t.repos.workouts.create(t.userA, {
    locationId, performedOn,
    exercises: [{ exerciseId: pressId, sets: [{ reps: 10, weight: kg(weight), setType: "normal" }] }],
  });

describe("history.lastFor fallback order", () => {
  it("returns undefined when there is nothing at all", async () => {
    expect(await t.repos.history.lastFor(t.userA, pressId, hacienda)).toBeUndefined();
  });

  it("5. any other location's reference weight", async () => {
    await t.repos.referenceWeights.upsert(t.userA, { exerciseId: pressId, locationId: valle, weight: kg(30) });
    expect(await t.repos.history.lastFor(t.userA, pressId, hacienda)).toMatchObject({
      source: "reference", locationMatched: false, locationName: "Valle del Lili", weight: kg(30),
    });
  });

  it("4. a reference weight with no location beats another gym's", async () => {
    await t.repos.referenceWeights.upsert(t.userA, { exerciseId: pressId, locationId: null, weight: kg(25) });
    expect(await t.repos.history.lastFor(t.userA, pressId, hacienda)).toMatchObject({
      source: "reference", locationMatched: false, locationId: null, weight: kg(25),
    });
  });

  it("3. the reference weight at the asked location beats the unlocated one", async () => {
    await t.repos.referenceWeights.upsert(t.userA, { exerciseId: pressId, locationId: hacienda, weight: kg(20) });
    expect(await t.repos.history.lastFor(t.userA, pressId, hacienda)).toMatchObject({
      source: "reference", locationMatched: true, weight: kg(20),
    });
  });

  it("2. the reference weight at the asked location beats a workout at another gym (decision 0003)", async () => {
    await log(valle, "2026-01-10", 40);
    expect(await t.repos.history.lastFor(t.userA, pressId, hacienda)).toMatchObject({
      source: "reference", locationMatched: true, locationName: "Hacienda", weight: kg(20),
    });
    // Asked for another gym with no reference of its own, the workout elsewhere still comes before
    // the unlocated and other-gym references (step 3 before 4 and 5).
    expect(await t.repos.history.lastFor(t.userA, pressId, mall)).toMatchObject({
      source: "workout", locationMatched: false, locationName: "Valle del Lili", performedOn: "2026-01-10",
      sets: [{ setNumber: 1, reps: 10, weight: kg(40), setType: "normal" }],
    });
  });

  it("1. the latest workout at the asked location wins, even if an older one is more recent elsewhere", async () => {
    await log(hacienda, "2026-01-01", 35);
    await log(hacienda, "2026-01-05", 37.5);
    await log(valle, "2026-02-01", 45);
    const result = await t.repos.history.lastFor(t.userA, pressId, hacienda);
    expect(result).toMatchObject({ source: "workout", locationMatched: true, performedOn: "2026-01-05" });
    expect(result?.source === "workout" && result.sets[0]?.weight).toEqual(kg(37.5));
  });

  it("a warm-up-only workout at this gym is skipped: falls through to the next rule (decision 0013)", async () => {
    const warmUpOnly = (locationId: string, performedOn: string) =>
      t.repos.workouts.create(t.userA, {
        locationId, performedOn,
        exercises: [{ exerciseId: pressId, sets: [{ reps: 12, weight: kg(10), setType: "warm_up" }] }],
      });
    // Here: the newer warm-up-only workout at Hacienda must not displace the real one from 2026-01-05.
    await warmUpOnly(hacienda, "2026-03-01");
    const here = await t.repos.history.lastFor(t.userA, pressId, hacienda);
    expect(here).toMatchObject({ source: "workout", locationMatched: true, performedOn: "2026-01-05" });
    // Anywhere: a warm-up-only workout at a gym with nothing else is skipped too.
    await warmUpOnly(pasoancho, "2026-04-01");
    expect(await t.repos.history.lastFor(t.userA, pressId, pasoancho)).toMatchObject({
      source: "workout", locationMatched: false, performedOn: "2026-02-01", // Valle, not the Pasoancho warm-up
    });
  });

  it("a warm-up-only workout at this gym does not hide this gym's reference weight, which beats a workout at another gym (rule 2)", async () => {
    // Pasoancho: a real workout (other gym relative to Mall) exists elsewhere; here only a warm-up and a reference.
    const gym = (await t.repos.locations.findOrCreate(t.userA, "Unicentro")).id;
    await t.repos.workouts.create(t.userA, {
      locationId: gym, performedOn: "2026-06-01",
      exercises: [{ exerciseId: pressId, sets: [{ reps: 12, weight: kg(10), setType: "warm_up" }] }],
    });
    await t.repos.referenceWeights.upsert(t.userA, { exerciseId: pressId, locationId: gym, weight: kg(32.5) });
    expect(await t.repos.history.lastFor(t.userA, pressId, gym)).toMatchObject({
      source: "reference", locationMatched: true, locationName: "Unicentro", weight: kg(32.5),
    });
  });

  it("still returns the warm-ups inside an eligible workout", async () => {
    await t.repos.workouts.create(t.userA, {
      locationId: mall, performedOn: "2026-05-01",
      exercises: [{ exerciseId: pressId, sets: [
        { reps: 12, weight: kg(10), setType: "warm_up" }, { reps: 10, weight: kg(30), setType: "normal" }, { reps: 8, weight: kg(30), setType: "failure" },
      ] }],
    });
    const result = await t.repos.history.lastFor(t.userA, pressId, mall);
    expect(result).toMatchObject({ source: "workout", locationMatched: true, performedOn: "2026-05-01" });
    expect(result?.source === "workout" && result.sets.map((s) => s.setType)).toEqual(["warm_up", "normal", "failure"]);
  });

  it("is scoped by user and checks the ids it receives", async () => {
    // B has no data of their own: A's workouts and reference weights must not leak.
    const bLocation = (await t.repos.locations.findOrCreate(t.userB, "Hacienda")).id;
    expect(await t.repos.history.lastFor(t.userB, pressId, bLocation)).toBeUndefined();
    expect(await t.repos.history.lastFor(t.userB, pressId, hacienda)).toBeUndefined(); // shared gym, but none of A's history
    await expectNotFound(t.repos.history.lastFor(t.userB, pressId, MISSING_ID), "location");
    void pasoancho; void mall;
  });
});
