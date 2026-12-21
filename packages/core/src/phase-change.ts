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

/** The next weight on the exercise's step grid that is heavier than `weight`. */
function oneStepUp(weight: Weight, step: number): Weight {
  return { value: roundDownToStep(weight.value + step, step), unit: weight.unit };
}

function heavier(a: Weight, b: Weight): Weight {
  return a.value >= b.value ? a : b;
}

/** Total load in kg. For bodyweight it is the added load only, the one part of it we know. */
function loadKg(weight: Weight, input: PhaseChangeInput): number {
  return weightToKg(input.loadMode === "per_side" ? toTotalLoad(weight, input.barWeight) : weight);
}

/**
 * Did these to-failure sets show enough strength for the target? More reps than the target count, and
 * so do fewer reps with a heavier weight. Epley needs the full load, so bodyweight only counts reps.
 */
function reachedTarget(failureSets: readonly SetLog[], input: PhaseChangeInput): boolean {
  const { currentTargetReps } = input;
  if (input.loadMode === "bodyweight") return failureSets.some((s) => s.reps >= currentTargetReps);
  const currentKg = loadKg(input.currentWeight, input);
  return failureSets.some((s) => {
    if (s.reps === 0) return false;
    const weightAtTarget = weightForReps(estimateOneRepMax(loadKg(s.weight, input), s.reps), currentTargetReps);
    return weightAtTarget >= currentKg - ROUNDING_TOLERANCE_KG;
  });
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

  // A lighter drop set to failure says nothing reliable about the current weight, however many reps it had.
  const currentKg = loadKg(currentWeight, input);
  const evidence = failureSets.filter((s) => loadKg(s.weight, input) >= currentKg - ROUNDING_TOLERANCE_KG);

  if (evidence.length > 0 && !reachedTarget(evidence, input)) return { kind: "repeat", weight: currentWeight };
  // Added load alone can't go through Epley or a percentage (decision 0015), so it moves by steps.
  if (input.loadMode === "bodyweight") return { kind: "increase", weight: stepUp };

  const proposed = evidence.length > 0 ? epleyProposal({ ...input, sets: evidence }) : percentageProposal(input);
  return { kind: "increase", weight: heavier(proposed, stepUp) };
}

/**
 * Rule 10: the starting weight to suggest for a new plan, from the last phase of the finished one.
 * Without a to-failure set it assumes the target reps were possible with the weight used.
 */
export function proposeNewPlanStart(input: PhaseChangeInput): Weight {
  assertReps("currentTargetReps", input.currentTargetReps);
  if (bestFailureSet(input.sets) !== undefined) return epleyProposal(input);
  const assumed: SetLog = {
    setNumber: 1,
    reps: input.currentTargetReps,
    weight: input.currentWeight,
    setType: "failure",
  };
  return epleyProposal({ ...input, sets: [assumed] });
}
