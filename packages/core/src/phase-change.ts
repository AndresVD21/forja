import { toTotalLoad } from "./barbell";
import {
  bestFailureSet,
  epleyProposal,
  estimateOneRepMax,
  percentageProposal,
  weightForReps,
  type ProposalInput,
} from "./proposal";
import type { SetLog } from "./set-log";
import { roundDownToStep, weightToKg, type Weight } from "./weight";

/**
 * What the plan suggests when a phase ends (decision 0017). proposal.ts answers "what weight does the
 * formula give?"; this file adds the owner's rules on top: up when the target was reached, never down.
 */
export type PhaseChangeInput = ProposalInput & {
  /** Rep target of the phase that just ended. `nextTargetReps` is the one about to start. */
  currentTargetReps: number;
  // `currentWeight` is the weight chosen for the phase (plan_targets.chosen_weight), not the heaviest set
  // logged: going heavier in the to-failure week must count for the user, not become a harder target.
};

export type PhaseChange =
  /** Move on with a heavier weight. */
  | { kind: "increase"; weight: Weight }
  /** Target missed: suggest repeating the week. `weight` also applies if the user moves on anyway. */
  | { kind: "repeat"; weight: Weight }
  /** Bodyweight without added load: fewer reps would only be easier, so beat the last reps instead. */
  | { kind: "beat_reps"; weight: Weight; repsToBeat: number | null };

/**
 * Weights are stored with 2 decimals, so 20 kg logged in lb (44.09) comes back as 19.999 kg. On a
 * barbell that error counts twice, once per side. Real weight steps are far bigger than this.
 */
const ROUNDING_TOLERANCE_KG = 0.02;

function assertReps(name: string, reps: number): void {
  if (!Number.isInteger(reps) || reps < 1) throw new RangeError(`${name} must be an integer >= 1, got ${reps}`);
}

/**
 * The next weight on the exercise's step grid. A weight converted from the other unit can sit just under
 * a step (55 lb = 24.95 kg); going to 25 would be no real increase, so a gain under a quarter step moves on.
 */
function oneStepUp(weight: Weight, step: number): Weight {
  const next = roundDownToStep(weight.value + step, step);
  const value = next - weight.value < step / 4 ? roundDownToStep(next + step, step) : next;
  return { value, unit: weight.unit };
}

function heavier(a: Weight, b: Weight): Weight {
  return a.value >= b.value ? a : b;
}

/** Total load in kg. For bodyweight it is the added load only, the one part of it we know. */
function loadKg(weight: Weight, input: PhaseChangeInput): number {
  return weightToKg(input.loadMode === "per_side" ? toTotalLoad(weight, input.barWeight) : weight);
}

/**
 * To-failure sets done with the current weight or a heavier one. A lighter drop set says nothing reliable
 * about the current weight, however many reps it had.
 */
function setsAtCurrentWeight(failureSets: readonly SetLog[], input: PhaseChangeInput): SetLog[] {
  const currentKg = loadKg(input.currentWeight, input);
  return failureSets.filter((s) => loadKg(s.weight, input) >= currentKg - ROUNDING_TOLERANCE_KG);
}

/**
 * Expects sets from setsAtCurrentWeight. Enough reps reaches the target, and so do fewer reps with a
 * heavier weight if they show more strength. Epley needs the full load, so bodyweight only counts reps.
 */
function reachedTarget(set: SetLog, input: PhaseChangeInput): boolean {
  if (set.reps >= input.currentTargetReps) return true;
  if (set.reps === 0 || input.loadMode === "bodyweight") return false;
  const oneRepMax = estimateOneRepMax(loadKg(set.weight, input), set.reps);
  return weightForReps(oneRepMax, input.currentTargetReps) > loadKg(input.currentWeight, input);
}

/** Rules 3 to 7 of decision 0017. The result is only a default: whatever the user types wins. */
export function changePhase(input: PhaseChangeInput): PhaseChange {
  assertReps("currentTargetReps", input.currentTargetReps);
  assertReps("nextTargetReps", input.nextTargetReps);
  const { currentWeight } = input;
  // Computed first so that an invalid step is always reported, not only when the weight goes up.
  const stepUp = oneStepUp(currentWeight, input.weightStep);
  const failureSets = input.sets.filter((s) => s.setType === "failure");

  if (input.loadMode === "bodyweight" && currentWeight.value === 0) {
    const repsToBeat = failureSets.length > 0 ? Math.max(...failureSets.map((s) => s.reps)) : null;
    return { kind: "beat_reps", weight: currentWeight, repsToBeat };
  }

  const evidence = setsAtCurrentWeight(failureSets, input);
  // Failure sets that were all lighter are a miss too: the user had to take weight off.
  if (failureSets.length > 0 && !evidence.some((s) => reachedTarget(s, input))) {
    return { kind: "repeat", weight: currentWeight };
  }
  // Added load alone can't go through Epley or a percentage (decision 0015), so it moves by steps.
  if (input.loadMode === "bodyweight") return { kind: "increase", weight: stepUp };

  const proposed = evidence.length > 0 ? epleyProposal({ ...input, sets: evidence }) : percentageProposal(input);
  return { kind: "increase", weight: heavier(proposed, stepUp) };
}

/**
 * Rule 10: the starting weight to suggest for a new plan, from the last phase of the finished one.
 * Without a to-failure set it assumes the target reps were possible with the weight used. Null when the
 * user tried and has no full rep at that weight: there is nothing to calculate from.
 */
export function proposeNewPlanStart(input: PhaseChangeInput): Weight | null {
  assertReps("currentTargetReps", input.currentTargetReps);
  if (input.loadMode === "bodyweight") throw new RangeError("use proposeNewBodyweightStart: the formula needs the full load");
  const failureSets = input.sets.filter((s) => s.setType === "failure");
  if (failureSets.length === 0) {
    const assumed: SetLog = {
      setNumber: 1,
      reps: input.currentTargetReps,
      weight: input.currentWeight,
      setType: "failure",
    };
    return epleyProposal({ ...input, sets: [assumed] });
  }
  const evidence = setsAtCurrentWeight(failureSets, input);
  return bestFailureSet(evidence) === undefined ? null : epleyProposal({ ...input, sets: evidence });
}

/**
 * Rule 10 for bodyweight exercises, where the formula can't help: one step above the added load the last
 * plan started with. Never more than the load it ended with, because one step more would then be heavier than
 * anything that plan asked for. That also keeps an exercise done without added load at 0.
 * When that limit applies, the load comes back as it was entered, so it can be in `lastWeight`'s unit.
 */
export function proposeNewBodyweightStart(input: {
  /** Added load in week 1 of the finished plan. */
  lastStart: Weight;
  /** Added load chosen for its last phase, like `currentWeight` in PhaseChangeInput. */
  lastWeight: Weight;
  /** In `lastStart`'s unit. */
  weightStep: number;
}): Weight {
  const { lastStart, lastWeight, weightStep } = input;
  const stepUp = oneStepUp(lastStart, weightStep);
  return weightToKg(stepUp) <= weightToKg(lastWeight) + ROUNDING_TOLERANCE_KG ? stepUp : lastWeight;
}
