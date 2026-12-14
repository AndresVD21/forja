import { describe, expect, it } from "vitest";
import { DEFAULT_BAR_WEIGHT } from "./barbell";
import {
  bestFailureSet,
  heaviestSet,
  epleyProposal,
  estimateOneRepMax,
  percentageProposal,
  proposeNextWeight,
  representativeSet,
  weightForReps,
  type ProposalInput,
} from "./proposal";
import type { SetLog, SetType } from "./set-log";
import type { Unit } from "./units";

function set(reps: number, value: number, setType: SetType, unit: Unit = "kg", setNumber = 1): SetLog {
  return { setNumber, reps, weight: { value, unit }, setType };
}

describe("Epley maths", () => {
  it("estimates the 1RM", () => {
    expect(estimateOneRepMax(60, 12)).toBeCloseTo(84, 10);
    expect(estimateOneRepMax(60, 0)).toBe(60);
  });
  it("weightForReps is the inverse", () => {
    expect(weightForReps(estimateOneRepMax(60, 12), 12)).toBeCloseTo(60, 10);
    expect(weightForReps(84, 8)).toBeCloseTo(66.3, 1);
  });
});

describe("bestFailureSet", () => {
  it("returns undefined without failure sets", () => {
    expect(bestFailureSet([])).toBeUndefined();
    expect(bestFailureSet([set(10, 60, "normal")])).toBeUndefined();
  });
  it("ignores warm-ups, even heavy ones", () => {
    expect(bestFailureSet([set(10, 200, "warm_up")])).toBeUndefined();
    const failure = set(8, 50, "failure");
    expect(bestFailureSet([set(10, 200, "warm_up"), failure])).toBe(failure);
  });
  it("ignores failure sets with zero reps", () => {
    expect(bestFailureSet([set(0, 100, "failure")])).toBeUndefined();
  });
  it("ignores normal sets even if they look stronger", () => {
    const failure = set(8, 50, "failure");
    expect(bestFailureSet([set(10, 100, "normal"), failure])).toBe(failure);
  });
  it("picks the highest estimated 1RM, not the most reps", () => {
    const heavy = set(6, 70, "failure"); // 84
    const light = set(12, 55, "failure"); // 77
    expect(bestFailureSet([light, heavy])).toBe(heavy);
  });
  it("converts to kg before comparing: 70 kg beats 135 lb although 135 > 70", () => {
    const kg = set(10, 70, "failure", "kg"); // 1RM 93.3
    const lb = set(10, 135, "failure", "lb"); // 61.2 kg -> 81.6
    expect(bestFailureSet([lb, kg])).toBe(kg);
    expect(bestFailureSet([kg, lb])).toBe(kg);
  });
  it("compares across units", () => {
    const lb = set(10, 135, "failure", "lb"); // 61.2 kg -> 81.6
    const kg = set(10, 60, "failure", "kg"); // 80
    expect(bestFailureSet([kg, lb])).toBe(lb);
  });
});

const base: ProposalInput = {
  sets: [],
  currentWeight: { value: 50, unit: "kg" },
  nextTargetReps: 8,
  weightStep: 2.5,
  loadMode: "total",
  barWeight: DEFAULT_BAR_WEIGHT,
};

describe("epleyProposal", () => {
  it("total: 60 kg x 12 -> 65 kg for 8 reps", () => {
    const w = epleyProposal({ ...base, sets: [set(12, 60, "failure")], currentWeight: { value: 60, unit: "kg" } });
    expect(w).toEqual({ value: 65, unit: "kg" });
  });
  it("per side: works on total load, then rounds the per-side number", () => {
    const w = epleyProposal({
      ...base,
      sets: [set(14, 20, "failure")],
      currentWeight: { value: 20, unit: "kg" },
      loadMode: "per_side",
      weightStep: 1.25,
    });
    expect(w).toEqual({ value: 23.75, unit: "kg" });
  });
  it("per side picks the best set on total load", () => {
    // Per-side numbers would pick A (30 x 1 beats 25 x 6 by weight), but on total load:
    // A = 80 kg x 1 -> 1RM 82.7, B = 70 kg x 6 -> 1RM 84. B is the real best set.
    const a = set(1, 30, "failure");
    const b = set(6, 25, "failure");
    const w = epleyProposal({
      ...base,
      sets: [a, b],
      currentWeight: { value: 25, unit: "kg" },
      loadMode: "per_side",
      nextTargetReps: 1,
      weightStep: 0.01,
    });
    // B has the higher total 1RM (84); 1 rep -> 84/(1+1/30) = 81.29 total -> 30.645 per side.
    expect(w.value).toBeCloseTo(30.64, 1);
  });
  it("lb sets and lb current weight with a kg bar: result in lb", () => {
    const w = epleyProposal({
      ...base,
      sets: [set(10, 45, "failure", "lb")],
      currentWeight: { value: 45, unit: "lb" },
      loadMode: "per_side",
      weightStep: 2.5,
    });
    expect(w.unit).toBe("lb");
    // total = 90 + 44.09 = 134.09; 1RM 178.8; for 8 -> 141.2; per side 48.5 -> 47.5
    expect(w.value).toBe(47.5);
  });
  it("throws without a failure set", () => {
    expect(() => epleyProposal({ ...base, sets: [set(10, 50, "normal")] })).toThrow();
  });
});

describe("proposal unit and validation", () => {
  it("proposes in currentWeight's unit: 135 lb x 8 logged, current 60 kg, target 6 -> 62.5 kg", () => {
    // 1RM 171 lb; /1.2 = 142.5 lb = 64.64 kg; floor to 2.5 -> 62.5
    const w = epleyProposal({
      ...base,
      sets: [set(8, 135, "failure", "lb")],
      currentWeight: { value: 60, unit: "kg" },
      nextTargetReps: 6,
    });
    expect(w).toEqual({ value: 62.5, unit: "kg" });
  });
  it("empty bar x 8 to failure, target 10: clamped to bar only (0 per side)", () => {
    const w = epleyProposal({
      ...base,
      sets: [set(8, 0, "failure")],
      currentWeight: { value: 0, unit: "kg" },
      loadMode: "per_side",
      nextTargetReps: 10,
      weightStep: 1.25,
    });
    expect(w).toEqual({ value: 0, unit: "kg" });
  });
  it.each([0, -1, 1.5, NaN, Infinity])("rejects nextTargetReps %s", (nextTargetReps) => {
    expect(() => epleyProposal({ ...base, sets: [set(10, 50, "failure")], nextTargetReps })).toThrow(RangeError);
    expect(() => percentageProposal({ ...base, nextTargetReps })).toThrow(RangeError);
  });
});

describe("percentageProposal", () => {
  it("total: 50 kg -> 52.5 kg", () => {
    expect(percentageProposal(base)).toEqual({ value: 52.5, unit: "kg" });
  });
  it("per side: total 60 -> 63 -> 21.5 per side -> nearest 1.25 = 21.25", () => {
    const w = percentageProposal({
      ...base,
      currentWeight: { value: 20, unit: "kg" },
      loadMode: "per_side",
      weightStep: 1.25,
    });
    expect(w).toEqual({ value: 21.25, unit: "kg" });
  });
  it("keeps the unit of the current weight", () => {
    const w = percentageProposal({ ...base, currentWeight: { value: 100, unit: "lb" }, weightStep: 5 });
    expect(w).toEqual({ value: 105, unit: "lb" });
  });
});

describe("per side with sets and currentWeight in different units", () => {
  const perSide = { ...base, loadMode: "per_side" as const, barWeight: { value: 20, unit: "kg" as const } };

  it("lb sets, kg currentWeight: the total is converted to kg, not relabelled", () => {
    // total = 2 x 45 lb + 20 kg (44.09 lb) = 134.09 lb; 1RM = 134.09 x (1 + 10/30) = 178.79 lb
    // for 8 reps: 178.79 / (1 + 8/30) = 141.15 lb = 64.02 kg; per side (64.02 - 20) / 2 = 22.01
    // rounded down to 1.25 -> 21.25 kg. Relabelling 141.15 as kg would give 60.6 -> 60.
    const r = proposeNextWeight({
      ...perSide,
      sets: [set(10, 45, "failure", "lb")],
      currentWeight: { value: 20, unit: "kg" },
      nextTargetReps: 8,
      weightStep: 1.25,
    });
    expect(r.weight).toEqual({ value: 21.25, unit: "kg" });
  });

  it("kg sets, lb currentWeight: the total is converted to lb, not relabelled", () => {
    // total = 2 x 20 + 20 = 60 kg; 1RM = 60 x (1 + 10/30) = 80 kg
    // for 8 reps: 80 / (1 + 8/30) = 63.16 kg = 139.24 lb; bar 20 kg = 44.09 lb
    // per side (139.24 - 44.09) / 2 = 47.57 -> rounded down to 2.5 = 47.5 lb.
    const r = proposeNextWeight({
      ...perSide,
      sets: [set(10, 20, "failure", "kg")],
      currentWeight: { value: 45, unit: "lb" },
      nextTargetReps: 8,
      weightStep: 2.5,
    });
    expect(r.weight).toEqual({ value: 47.5, unit: "lb" });
  });

  it("clamp to bar only converts the bar to currentWeight's unit", () => {
    // total = 0 + 20 kg = 44.09 lb; 1RM = 44.09 x (1 + 8/30) = 55.85; for 10 reps: 55.85 / (1 + 10/30)
    // = 41.89 lb, below the bar (44.09 lb) -> clamped to the bar -> 0 per side.
    // Clamping against the bar as "20 lb" would keep 41.89 lb, and toPerSideLoad (bar = 44.09 lb) would throw.
    const r = proposeNextWeight({
      ...perSide,
      sets: [set(8, 0, "failure", "lb")],
      currentWeight: { value: 0, unit: "lb" },
      nextTargetReps: 10,
      weightStep: 2.5,
    });
    expect(r.weight).toEqual({ value: 0, unit: "lb" });
  });
});

describe("proposeNextWeight", () => {
  it("uses Epley when a failure set exists", () => {
    const r = proposeNextWeight({ ...base, sets: [set(12, 60, "failure")] });
    expect(r).toEqual({ weight: { value: 65, unit: "kg" }, method: "epley" });
  });
  it("falls back to the percentage with no sets", () => {
    expect(proposeNextWeight(base)).toEqual({ weight: { value: 52.5, unit: "kg" }, method: "percentage" });
  });
  it("falls back when the only failure set has zero reps", () => {
    expect(proposeNextWeight({ ...base, sets: [set(0, 50, "failure")] }).method).toBe("percentage");
  });
  // The two warm-up tests below pass even without the filter in proposeNextWeight, because
  // bestFailureSet already ignores warm-ups and percentageProposal does not read `sets`. No current
  // strategy can make them fail; they are regression guards for the entry point's contract.
  it("ignores a heavy warm-up and still uses the real failure set", () => {
    const withWarmUp = proposeNextWeight({ ...base, sets: [set(12, 60, "failure"), set(5, 200, "warm_up", "kg", 2)] });
    expect(withWarmUp).toEqual(proposeNextWeight({ ...base, sets: [set(12, 60, "failure")] }));
    expect(withWarmUp.method).toBe("epley");
  });
  it("treats warm-up-only input like no sets", () => {
    const r = proposeNextWeight({ ...base, sets: [set(12, 60, "warm_up")] });
    expect(r).toEqual(proposeNextWeight(base));
    expect(r.method).toBe("percentage");
  });
});

describe("heaviestSet", () => {
  const kg = (value: number) => ({ value, unit: "kg" as const });
  const lb = (value: number) => ({ value, unit: "lb" as const });
  const bar = DEFAULT_BAR_WEIGHT;

  it("returns undefined for an empty list", () => {
    expect(heaviestSet([], "total", bar)).toBeUndefined();
  });
  it("compares total loads in kg across units", () => {
    const a = { reps: 8, weight: kg(60) };
    const b = { reps: 8, weight: lb(140) }; // 63.5 kg
    expect(heaviestSet([a, b], "total", bar)).toBe(b);
  });
  it("per-side: lb plates with a kg bar, returned as entered", () => {
    const a = { reps: 8, weight: kg(20) }; // 60 kg total
    const b = { reps: 8, weight: lb(45) }; // 90 lb + 20 kg bar = 40.82 + 20 = 60.82 kg
    expect(heaviestSet([a, b], "per_side", bar)).toBe(b);
    expect(heaviestSet([a, b], "per_side", bar)?.weight).toEqual({ value: 45, unit: "lb" });
  });
  it("total: the larger raw number can be the lighter load", () => {
    const a = { reps: 8, weight: lb(100) }; // 100 lb = 45.36 kg
    const b = { reps: 8, weight: kg(50) }; // 50 kg is heavier, though 50 < 100
    expect(heaviestSet([a, b], "total", bar)).toBe(b);
    expect(heaviestSet([b, a], "total", bar)).toBe(b);
  });
  it("per-side: the larger raw number can be the lighter load", () => {
    const a = { reps: 8, weight: lb(40) }; // 2 x 18.14 + 20 = 56.29 kg
    const b = { reps: 8, weight: kg(25) }; // 2 x 25 + 20 = 70 kg, though 25 < 40
    expect(heaviestSet([a, b], "per_side", bar)).toBe(b);
    expect(heaviestSet([b, a], "per_side", bar)).toBe(b);
  });
  it("ties go to more reps, then to the earlier set", () => {
    const first = { reps: 6, weight: kg(50) };
    const moreReps = { reps: 8, weight: kg(50) };
    const same = { reps: 8, weight: kg(50) };
    expect(heaviestSet([first, moreReps], "total", bar)).toBe(moreReps);
    expect(heaviestSet([moreReps, same], "total", bar)).toBe(moreReps);
  });
  it("accepts zero-rep sets", () => {
    const only = { reps: 0, weight: kg(10) };
    expect(heaviestSet([only], "total", bar)).toBe(only);
  });
});

describe("representativeSet", () => {
  const bar = DEFAULT_BAR_WEIGHT;
  const row = (reps: number, value: number, setType: SetType, unit: Unit = "kg") => ({
    reps,
    weight: { value, unit },
    setType,
  });

  it("prefers the working set over a warm-up with the same weight and more reps", () => {
    const warmUp = row(15, 20, "warm_up");
    const working = row(10, 20, "normal");
    expect(heaviestSet([warmUp, working], "total", bar)).toBe(warmUp);
    expect(representativeSet([warmUp, working], "total", bar)).toBe(working);
  });
  it("returns undefined for warm-up-only or empty input", () => {
    expect(representativeSet([row(15, 20, "warm_up")], "total", bar)).toBeUndefined();
    expect(representativeSet([], "total", bar)).toBeUndefined();
  });
  it("counts failure sets as working sets", () => {
    const failure = row(8, 60, "failure");
    expect(representativeSet([row(10, 40, "normal"), failure], "total", bar)).toBe(failure);
  });
  it("compares per-side sets on total load across units", () => {
    // Total load: 45 lb per side is about 40.8 kg of plates plus the bar, less than 25 kg per side (50 kg plus the bar).
    const lbSide = row(5, 45, "normal", "lb");
    const kgSide = row(5, 25, "normal", "kg");
    expect(representativeSet([lbSide, kgSide], "per_side", bar)).toBe(kgSide);
    // A heavier warm-up is still skipped.
    expect(representativeSet([row(5, 100, "warm_up"), lbSide], "per_side", bar)).toBe(lbSide);
  });
});

describe("bodyweight exercises (decision 0015)", () => {
  const bar = DEFAULT_BAR_WEIGHT;
  const row = (reps: number, value: number, setType: SetType, unit: Unit = "kg") => ({
    reps,
    weight: { value, unit },
    setType,
  });

  it("all-zero sets: the one with the most reps wins", () => {
    const a = row(8, 0, "normal");
    const b = row(12, 0, "normal");
    const c = row(10, 0, "normal");
    expect(heaviestSet([a, b, c], "bodyweight", bar)).toBe(b);
    expect(representativeSet([a, b, c], "bodyweight", bar)).toBe(b);
  });
  it("equal reps and zero load keep the earlier set", () => {
    const a = row(10, 0, "normal");
    const b = row(10, 0, "normal");
    expect(heaviestSet([a, b], "bodyweight", bar)).toBe(a);
  });
  it("added load beats none regardless of reps", () => {
    const plain = row(20, 0, "normal");
    const weighted = row(3, 10, "normal");
    expect(heaviestSet([plain, weighted], "bodyweight", bar)).toBe(weighted);
    expect(heaviestSet([weighted, plain], "bodyweight", bar)).toBe(weighted);
  });
  it("compares added load across units without adding a bar", () => {
    // 25 lb is about 11.3 kg, more than 10 kg. The bar weight is ignored for bodyweight.
    const kgSet = row(5, 10, "normal", "kg");
    const lbSet = row(5, 25, "normal", "lb");
    expect(heaviestSet([kgSet, lbSet], "bodyweight", bar)).toBe(lbSet);
  });
  it("excludes warm-ups from the representative set", () => {
    const warmUp = row(15, 20, "warm_up");
    const working = row(6, 0, "normal");
    expect(representativeSet([warmUp, working], "bodyweight", bar)).toBe(working);
    expect(representativeSet([warmUp], "bodyweight", bar)).toBeUndefined();
  });

  describe("proposals are refused", () => {
    const input: ProposalInput = {
      sets: [set(8, 10, "failure")],
      currentWeight: { value: 10, unit: "kg" },
      nextTargetReps: 6,
      weightStep: 2.5,
      loadMode: "bodyweight",
      barWeight: DEFAULT_BAR_WEIGHT,
    };
    it("epleyProposal throws RangeError", () => {
      expect(() => epleyProposal(input)).toThrow(RangeError);
      expect(() => epleyProposal(input)).toThrow(/decision 0015/);
    });
    it("percentageProposal throws RangeError", () => {
      expect(() => percentageProposal(input)).toThrow(RangeError);
    });
    it("proposeNextWeight throws RangeError with and without a failure set", () => {
      expect(() => proposeNextWeight(input)).toThrow(RangeError);
      expect(() => proposeNextWeight({ ...input, sets: [set(8, 0, "normal")] })).toThrow(RangeError);
      expect(() => proposeNextWeight({ ...input, sets: [] })).toThrow(RangeError);
    });
  });
});
