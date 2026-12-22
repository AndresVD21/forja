import { describe, expect, it } from "vitest";
import { DEFAULT_BAR_WEIGHT } from "./barbell";
import { changePhase, proposeNewBodyweightStart, proposeNewPlanStart, type PhaseChangeInput } from "./phase-change";
import type { SetLog, SetType } from "./set-log";
import type { Unit } from "./units";

const kg = (value: number) => ({ value, unit: "kg" as const });

function set(reps: number, value: number, setType: SetType = "failure", unit: Unit = "kg"): SetLog {
  return { setNumber: 1, reps, weight: { value, unit }, setType };
}

/** Bench press: 20 kg of plates per side on a 20 kg bar, going from the 10-rep to the 8-rep phase. */
const bench: PhaseChangeInput = {
  sets: [],
  currentWeight: kg(20),
  currentTargetReps: 10,
  nextTargetReps: 8,
  weightStep: 1.25,
  loadMode: "per_side",
  barWeight: DEFAULT_BAR_WEIGHT,
};
const dumbbell: PhaseChangeInput = { ...bench, loadMode: "total", weightStep: 2.5 };
const pullUp: PhaseChangeInput = { ...dumbbell, loadMode: "bodyweight" };

// Rule numbers refer to the table the owner approved (docs/decisions/0017-plan-progression-rules.md).
describe("changePhase: the owner's bench example", () => {
  it("rule 3: 12 reps at 20 per side -> 22.5 for the 8-rep weeks", () => {
    expect(changePhase({ ...bench, sets: [set(12, 20)] })).toEqual({ kind: "increase", weight: kg(22.5) });
  });
  it("rule 4: 10 reps at 22.5 per side -> 25 for the 6-rep weeks", () => {
    const input = { ...bench, sets: [set(10, 22.5)], currentWeight: kg(22.5), currentTargetReps: 8, nextTargetReps: 6 };
    expect(changePhase(input)).toEqual({ kind: "increase", weight: kg(25) });
  });
});

describe("changePhase: at least one step up when the target was reached (rule 5)", () => {
  it("20 kg dumbbell x 12: Epley rounds down to 20, the rule gives 22.5", () => {
    expect(changePhase({ ...dumbbell, sets: [set(12, 20)] })).toEqual({ kind: "increase", weight: kg(22.5) });
  });
  it("exactly the target reps counts as reached", () => {
    expect(changePhase({ ...dumbbell, sets: [set(10, 20)] })).toEqual({ kind: "increase", weight: kg(22.5) });
  });
  it("a strong failure week can go up more than one step", () => {
    expect(changePhase({ ...dumbbell, sets: [set(12, 60)], currentWeight: kg(60) })).toEqual({
      kind: "increase",
      weight: kg(65),
    });
  });
  it("one step up from a weight between steps lands on a step and is still heavier", () => {
    // 23.8 kg is a real machine in the owner's notes. Epley for 10 reps gives 25.05 -> 25.
    expect(changePhase({ ...dumbbell, sets: [set(10, 23.8)], currentWeight: kg(23.8) })).toEqual({
      kind: "increase",
      weight: kg(25),
    });
  });
  it("the best set decides, whatever the later sets did", () => {
    const sets = [set(12, 20), set(9, 20), set(7, 20), set(6, 20)];
    expect(changePhase({ ...bench, sets }).kind).toBe("increase");
  });
  it("the same weight logged in the other unit still counts as reached", () => {
    // 20 kg = 44.0925 lb, which the app stores as 44.09 lb: a hair lighter, only because of rounding.
    expect(changePhase({ ...dumbbell, sets: [set(10, 44.09, "failure", "lb")] }).kind).toBe("increase");
    expect(changePhase({ ...dumbbell, sets: [set(7, 44.09, "failure", "lb")] }).kind).toBe("repeat");
  });
});

describe("changePhase: target missed (rule 6)", () => {
  it("7 of 10 reps: repeat the week with the same weight, never lighter", () => {
    expect(changePhase({ ...bench, sets: [set(7, 20)] })).toEqual({ kind: "repeat", weight: kg(20) });
  });
  it("not one full rep is a miss, not a skipped week", () => {
    expect(changePhase({ ...bench, sets: [set(0, 20)] })).toEqual({ kind: "repeat", weight: kg(20) });
  });
  it("many reps with a lighter weight don't count as reaching it", () => {
    expect(changePhase({ ...dumbbell, sets: [set(10, 15), set(8, 20)] }).kind).toBe("repeat");
  });
  it("fewer reps with a heavier weight can count: 25 x 8 shows more strength than 20 x 10", () => {
    // The normal week was done at the chosen 20 kg; only the to-failure week went heavier.
    const sets = [set(10, 20, "normal"), set(8, 25)];
    expect(changePhase({ ...dumbbell, sets })).toEqual({ kind: "increase", weight: kg(25) });
  });
  it("after an extended week, the best failure week counts", () => {
    expect(changePhase({ ...bench, sets: [set(7, 20), set(12, 20)] })).toEqual({ kind: "increase", weight: kg(22.5) });
  });
});

describe("changePhase: mixed weights in one phase", () => {
  it.each([
    ["dumbbell", dumbbell, set(6, 17.5)],
    ["bench", bench, set(5, 17.5)],
    ["pull-up with 20 kg", pullUp, set(4, 15)],
  ])("%s: only lighter failure sets are a miss, not a skipped week", (_name, input, failure) => {
    expect(changePhase({ ...input, sets: [set(10, 20, "normal"), failure] })).toEqual({ kind: "repeat", weight: kg(20) });
  });
  it("a ramp is judged on the weight chosen for the phase", () => {
    const sets = [set(12, 25), set(11, 27.5), set(8, 30), set(7, 30)];
    expect(changePhase({ ...dumbbell, sets, currentWeight: kg(25) })).toEqual({ kind: "increase", weight: kg(30) });
    expect(changePhase({ ...dumbbell, sets, currentWeight: kg(30) })).toEqual({ kind: "repeat", weight: kg(30) });
  });
  it("per side: strength is compared with the bar included", () => {
    // 65 kg total x 6 is worth 58.5 for 10 reps, less than 60. On plates alone it would look like more.
    expect(changePhase({ ...bench, sets: [set(6, 22.5)] }).kind).toBe("repeat");
  });
  it("a long drop set does not push the weight up", () => {
    expect(changePhase({ ...bench, sets: [set(10, 20), set(30, 12.5)] })).toEqual({ kind: "increase", weight: kg(21.25) });
  });
  it("a heavier set with zero reps proves nothing", () => {
    expect(changePhase({ ...dumbbell, sets: [set(0, 30)] }).kind).toBe("repeat");
  });
  it("bodyweight: heavier added load with too few reps is a miss, because body mass is unknown", () => {
    expect(changePhase({ ...pullUp, sets: [set(8, 15)], currentWeight: kg(5) }).kind).toBe("repeat");
  });
  it("a weight of 0 still needs the target reps", () => {
    expect(changePhase({ ...dumbbell, sets: [set(3, 0)], currentWeight: kg(0) }).kind).toBe("repeat");
  });
});

describe("changePhase: weights just under a step", () => {
  it("55 lb converted to 24.95 kg goes to 27.5, not to 25", () => {
    expect(changePhase({ ...dumbbell, sets: [set(10, 24.95)], currentWeight: kg(24.95) })).toEqual({
      kind: "increase",
      weight: kg(27.5),
    });
  });
  it.each([
    ["a gain just under a quarter step is skipped", 24.4, 27.5],
    ["a gain just over a quarter step counts", 24.3, 25],
  ])("%s", (_name, current, expected) => {
    // Bodyweight, because there only the step decides.
    const input = { ...pullUp, sets: [set(10, current)], currentWeight: kg(current) };
    expect(changePhase(input)).toEqual({ kind: "increase", weight: kg(expected) });
  });
});

describe("changePhase: no to-failure sets (rule 7)", () => {
  it("+5 % when that is at least a step", () => {
    expect(changePhase({ ...dumbbell, sets: [set(10, 100, "normal")], currentWeight: kg(100) })).toEqual({
      kind: "increase",
      weight: kg(105),
    });
  });
  it("one step when +5 % would round to nothing", () => {
    expect(changePhase({ ...dumbbell, sets: [set(10, 20, "normal")] })).toEqual({ kind: "increase", weight: kg(22.5) });
  });
  it("a warm-up is not evidence either way", () => {
    expect(changePhase({ ...dumbbell, sets: [set(3, 20, "warm_up")] }).kind).toBe("increase");
  });
});

describe("changePhase: bodyweight exercises", () => {
  it("with added load: one step up when the target was reached", () => {
    expect(changePhase({ ...pullUp, sets: [set(11, 5)], currentWeight: kg(5) })).toEqual({
      kind: "increase",
      weight: kg(7.5),
    });
  });
  it("with added load: repeat when it was missed", () => {
    expect(changePhase({ ...pullUp, sets: [set(8, 5)], currentWeight: kg(5) })).toEqual({
      kind: "repeat",
      weight: kg(5),
    });
  });
  it("with added load: reps done without it don't count", () => {
    expect(changePhase({ ...pullUp, sets: [set(15, 0), set(6, 5)], currentWeight: kg(5) }).kind).toBe("repeat");
  });
  it("with added load and no failure week: one step up", () => {
    expect(changePhase({ ...pullUp, sets: [], currentWeight: kg(5) })).toEqual({ kind: "increase", weight: kg(7.5) });
  });
  it("without added load: beat the best to-failure reps", () => {
    expect(changePhase({ ...pullUp, sets: [set(9, 0), set(12, 0), set(20, 0, "warm_up")], currentWeight: kg(0) })).toEqual({
      kind: "beat_reps",
      weight: kg(0),
      repsToBeat: 12,
    });
  });
  it("without added load or failure sets there is nothing to beat yet", () => {
    expect(changePhase({ ...pullUp, sets: [set(10, 0, "normal")], currentWeight: kg(0) })).toEqual({
      kind: "beat_reps",
      weight: kg(0),
      repsToBeat: null,
    });
  });
});

describe("changePhase: units and validation", () => {
  it("stays in the unit of the current weight", () => {
    const input = { ...dumbbell, currentWeight: { value: 45, unit: "lb" as const }, weightStep: 5 };
    expect(changePhase({ ...input, sets: [set(10, 45, "failure", "lb")] })).toEqual({
      kind: "increase",
      weight: { value: 50, unit: "lb" },
    });
  });
  it.each([0, -1, 1.5, NaN])("rejects rep targets of %s", (reps) => {
    expect(() => changePhase({ ...bench, currentTargetReps: reps })).toThrow(RangeError);
    expect(() => changePhase({ ...bench, nextTargetReps: reps, sets: [set(7, 20)] })).toThrow(RangeError);
  });
  it("rejects a step of 0 even when the weight would not change", () => {
    expect(() => changePhase({ ...bench, weightStep: 0, sets: [set(7, 20)] })).toThrow(RangeError);
  });
});

describe("proposeNewPlanStart (rule 10)", () => {
  const week6: PhaseChangeInput = { ...bench, currentWeight: kg(25), currentTargetReps: 6, nextTargetReps: 10 };

  it("25 per side x 8 in week 6 -> 22.5 for 10 reps", () => {
    expect(proposeNewPlanStart({ ...week6, sets: [set(8, 25)] })).toEqual(kg(22.5));
  });
  it("without a to-failure week, assumes the target reps were possible", () => {
    // 70 kg total x 6 -> 1RM 84 -> 63 kg for 10 reps -> 21.5 per side -> 21.25
    expect(proposeNewPlanStart({ ...week6, sets: [] })).toEqual(kg(21.25));
  });
  it("ignores a long drop set", () => {
    expect(proposeNewPlanStart({ ...week6, sets: [set(6, 25), set(30, 15)] })).toEqual(kg(21.25));
  });
  it("suggests nothing when no full rep was done at the last weight", () => {
    expect(proposeNewPlanStart({ ...week6, sets: [set(0, 25)] })).toBeNull();
    expect(proposeNewPlanStart({ ...week6, sets: [set(5, 20)] })).toBeNull();
  });
  it("is refused for bodyweight exercises: body mass is unknown", () => {
    expect(() => proposeNewPlanStart({ ...week6, loadMode: "bodyweight" })).toThrow(RangeError);
  });
});

describe("proposeNewBodyweightStart (rule 10, bodyweight)", () => {
  const lb = (value: number) => ({ value, unit: "lb" as const });

  it.each([
    ["started at +5, ended at +10: one step above the start", 5, 10, 7.5],
    ["ended exactly one step up: that weight", 5, 7.5, 7.5],
    ["ended between the start and one step up: that load", 5, 6, 6],
    ["never went up: the same start, not a heavier one", 5, 5, 5],
    ["ended lighter than it started: the lighter load", 10, 5, 5],
    ["no added load in the whole plan: still none", 0, 0, 0],
    ["load added during the plan: one step above 0", 0, 5, 2.5],
  ])("%s", (_name, start, end, expected) => {
    expect(proposeNewBodyweightStart({ lastStart: kg(start), lastWeight: kg(end), weightStep: 2.5 })).toEqual(kg(expected));
  });
  it("compares across units", () => {
    expect(proposeNewBodyweightStart({ lastStart: lb(10), lastWeight: kg(10), weightStep: 5 })).toEqual(lb(15));
    // 7.5 kg is stored as 16.53 lb, a hair lighter only because of rounding.
    expect(proposeNewBodyweightStart({ lastStart: kg(5), lastWeight: lb(16.53), weightStep: 2.5 })).toEqual(kg(7.5));
  });
  it("returns the last load as entered when that is the limit", () => {
    expect(proposeNewBodyweightStart({ lastStart: lb(10), lastWeight: kg(5), weightStep: 5 })).toEqual(kg(5));
  });
  it("rejects a step of 0", () => {
    expect(() => proposeNewBodyweightStart({ lastStart: kg(5), lastWeight: kg(10), weightStep: 0 })).toThrow(RangeError);
  });
});
