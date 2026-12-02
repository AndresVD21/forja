import { describe, expect, it } from "vitest";
import { SetLogSchema, SetTypeSchema, isWorkingSet, setTypeFromLegacyFlag, workingSets, type SetType } from "./set-log";

const ok = { setNumber: 1, reps: 10, weight: { value: 60, unit: "kg" }, setType: "normal" };

describe("SetLogSchema", () => {
  it("accepts a normal set", () => {
    expect(SetLogSchema.safeParse(ok).success).toBe(true);
  });
  it("accepts zero reps (failed set)", () => {
    expect(SetLogSchema.safeParse({ ...ok, reps: 0, setType: "failure" }).success).toBe(true);
  });
  it("rejects negative or fractional reps", () => {
    expect(SetLogSchema.safeParse({ ...ok, reps: -1 }).success).toBe(false);
    expect(SetLogSchema.safeParse({ ...ok, reps: 8.5 }).success).toBe(false);
  });
  it("rejects setNumber below 1", () => {
    expect(SetLogSchema.safeParse({ ...ok, setNumber: 0 }).success).toBe(false);
  });
  it("rejects an invalid weight", () => {
    expect(SetLogSchema.safeParse({ ...ok, weight: { value: -5, unit: "kg" } }).success).toBe(false);
  });
});

describe("set types", () => {
  it("accepts only the three known types", () => {
    for (const t of ["warm_up", "normal", "failure"]) expect(SetTypeSchema.safeParse(t).success).toBe(true);
    expect(SetTypeSchema.safeParse("drop").success).toBe(false);
  });
  it("SetLogSchema rejects the legacy toFailure flag without a setType", () => {
    const legacy = { setNumber: 1, reps: 10, weight: ok.weight, toFailure: true };
    expect(SetLogSchema.safeParse(legacy).success).toBe(false);
  });
  it("isWorkingSet is false only for warm-ups", () => {
    expect(isWorkingSet({ setType: "warm_up" })).toBe(false);
    expect(isWorkingSet({ setType: "normal" })).toBe(true);
    expect(isWorkingSet({ setType: "failure" })).toBe(true);
  });
  it("workingSets drops only warm-ups and keeps order", () => {
    const types: SetType[] = ["warm_up", "failure", "normal", "warm_up", "normal"];
    const sets = types.map((setType, i) => ({ id: i, setType }));
    expect(workingSets(sets).map((s) => s.id)).toEqual([1, 2, 4]);
    expect(workingSets([])).toEqual([]);
    expect(workingSets([{ setType: "warm_up" as const }])).toEqual([]);
  });
  it("setTypeFromLegacyFlag maps both ways", () => {
    expect(setTypeFromLegacyFlag(true)).toBe("failure");
    expect(setTypeFromLegacyFlag(false)).toBe("normal");
  });
});
