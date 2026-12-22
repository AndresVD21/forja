import { toPerSideLoad, toTotalLoad } from "./barbell";
import { workingSets, type SetLog, type SetType } from "./set-log";
import { convertWeight, roundDownToStep, roundToNearestStep, weightToKg, type LoadMode, type Weight } from "./weight";

/** Epley: 1RM = weight * (1 + reps / 30). */
export function estimateOneRepMax(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}

/** Inverse of Epley: the weight you can lift for `reps` given a 1RM. */
export function weightForReps(oneRepMax: number, reps: number): number {
  return oneRepMax / (1 + reps / 30);
}

/**
 * The to-failure set (with at least one rep) that shows the most strength.
 * Compared in kg because sets may have been logged in different units.
 */
export function bestFailureSet(sets: readonly SetLog[]): SetLog | undefined {
  let best: SetLog | undefined;
  let bestOneRepMax = -Infinity;
  for (const set of sets) {
    if (set.setType !== "failure" || set.reps <= 0) continue;
    const oneRepMax = estimateOneRepMax(weightToKg(set.weight), set.reps);
    if (oneRepMax > bestOneRepMax) {
      best = set;
      bestOneRepMax = oneRepMax;
    }
  }
  return best;
}

/**
 * The set with the highest total load (the weight actually lifted), compared in kg so sets in
 * different units and per-side sets are comparable (CLAUDE.md rule 4). For bodyweight the entered
 * number is the added load, so +10 kg beats 0 whatever the reps, and all-zero sets fall to reps. Ties go to more reps, then
 * to the earlier set. Returns the set as entered, not converted.
 */
export function heaviestSet<T extends { reps: number; weight: Weight }>(
  sets: readonly T[],
  loadMode: LoadMode,
  barWeight: Readonly<Weight>,
): T | undefined {
  const totalKg = (set: T) =>
    weightToKg(loadMode === "per_side" ? toTotalLoad(set.weight, barWeight) : set.weight);
  let best: T | undefined;
  let bestKg = -Infinity;
  for (const set of sets) {
    const kg = totalKg(set);
    // Strict comparisons keep the earlier set when everything is equal.
    if (kg > bestKg || (kg === bestKg && set.reps > best!.reps)) {
      best = set;
      bestKg = kg;
    }
  }
  return best;
}

/**
 * The set that stands for an exercise in one session: the heaviest WORKING set. This is what
 * "Last time" shows (decision 0013: warm-ups are excluded from representative weights), so a
 * light warm-up with more reps can never be picked over the real work. Undefined when there are
 * no working sets (including warm-up-only sessions).
 */
export function representativeSet<T extends { reps: number; weight: Weight; setType: SetType }>(
  sets: readonly T[],
  loadMode: LoadMode,
  barWeight: Readonly<Weight>,
): T | undefined {
  return heaviestSet(workingSets(sets), loadMode, barWeight);
}

export type ProposalInput = {
  /** Sets logged in the phase that just ended. */
  sets: readonly SetLog[];
  /** Weight used in that phase, as the user records it (per side for per_side exercises). */
  currentWeight: Weight;
  nextTargetReps: number;
  /**
   * In `currentWeight`'s unit (the proposal is always returned in that unit) and in the user's
   * representation (per side for per_side). At most 2 decimals, see WeightStepSchema.
   */
  weightStep: number;
  loadMode: LoadMode;
  barWeight: Readonly<Weight>;
};

/** Strategy pattern: a plan can swap how the next weight is computed. */
export type ProposalStrategy = (input: ProposalInput) => Weight;

export const FALLBACK_INCREASE = 0.05;

type Rounder = (value: number, step: number) => number;

/**
 * The only place where per-side loads are converted (CLAUDE.md rule 4, ARCHITECTURE 2.9b).
 * `computeTotal` always sees total loads, so the formulas can never be applied to a
 * per-side number. Rounding happens last, on the number in the user's representation.
 * It is also the only guard against bodyweight exercises: epleyProposal, percentageProposal and
 * therefore proposeNextWeight all go through here.
 */
function proposeOnTotalLoad(
  input: ProposalInput,
  computeTotal: (sets: readonly SetLog[], currentWeight: Weight) => Weight,
  round: Rounder,
): Weight {
  // Epley or +5 % on the added load alone would ignore the body, which is most of the load.
  if (input.loadMode === "bodyweight") {
    throw new RangeError("bodyweight exercises have no weight proposal from a formula (decision 0015)");
  }
  // One guard for both strategies: 0 would return the 1RM itself, negatives a nonsense weight.
  if (!Number.isInteger(input.nextTargetReps) || input.nextTargetReps < 1) {
    throw new RangeError(`nextTargetReps must be an integer >= 1, got ${input.nextTargetReps}`);
  }
  // The result is always in currentWeight's unit, so the caller knows which unit weightStep is in.
  const unit = input.currentWeight.unit;
  let proposed: Weight;
  if (input.loadMode === "per_side") {
    const totalSets = input.sets.map((s) => ({ ...s, weight: toTotalLoad(s.weight, input.barWeight) }));
    const totalCurrent = toTotalLoad(input.currentWeight, input.barWeight);
    const total = convertWeight(computeTotal(totalSets, totalCurrent), unit);
    // A target with many reps can ask for less than the empty bar. Nobody lifts less than the bar,
    // so propose "bar only" (0 per side). toPerSideLoad stays strict for other callers.
    const bar = convertWeight(input.barWeight, unit);
    proposed = toPerSideLoad({ value: Math.max(total.value, bar.value), unit }, input.barWeight);
  } else {
    proposed = convertWeight(computeTotal(input.sets, input.currentWeight), unit);
  }
  return { value: round(proposed.value, input.weightStep), unit };
}

/**
 * Epley from the best failure set, solved for the next rep target. Rounds DOWN: it is better to
 * start a phase slightly light than to miss the rep target. Throws without a failure set;
 * use proposeNextWeight, which falls back to a percentage.
 */
export const epleyProposal: ProposalStrategy = (input) =>
  proposeOnTotalLoad(
    input,
    (sets) => {
      const best = bestFailureSet(sets);
      if (best === undefined) throw new Error("epleyProposal needs a to-failure set with reps > 0");
      const oneRepMax = estimateOneRepMax(best.weight.value, best.reps);
      return { value: weightForReps(oneRepMax, input.nextTargetReps), unit: best.weight.unit };
    },
    roundDownToStep,
  );

/**
 * Current weight + 5 %. Rounds to the NEAREST step (PLAN: "rounded to the plate step"), unlike
 * Epley which rounds down: rounding a small +5 % down would often give no increase at all.
 */
export const percentageProposal: ProposalStrategy = (input) =>
  proposeOnTotalLoad(
    input,
    (_sets, current) => ({ value: current.value * (1 + FALLBACK_INCREASE), unit: current.unit }),
    roundToNearestStep,
  );

export function proposeNextWeight(input: ProposalInput): { weight: Weight; method: "epley" | "percentage" } {
  // Deliberate safeguard, not a current necessity: bestFailureSet already accepts only "failure"
  // sets and percentageProposal does not read `sets`. Filtering here keeps any future strategy
  // that does read them from mistaking a ramp-up set for working weight.
  // M4 NOTE: percentageProposal reads `currentWeight`, which this filter cannot protect. The
  // caller must pass the weight chosen for the phase (decision 0017), never a warm-up's.
  const working = { ...input, sets: workingSets(input.sets) };
  // Only *whether* a failure set exists matters here, not which one is best. Comparing per-side
  // numbers as recorded is therefore harmless; epleyProposal re-picks the best set on total load.
  if (bestFailureSet(working.sets) !== undefined) {
    return { weight: epleyProposal(working), method: "epley" };
  }
  return { weight: percentageProposal(working), method: "percentage" };
}
