import { z } from "zod";
import { WeightSchema } from "./weight";

/**
 * What a set was for (decision 0013). A warm-up is recorded but is not working weight; "failure"
 * replaces the old boolean so the three states cannot contradict each other.
 */
export const SET_TYPES = ["warm_up", "normal", "failure"] as const;
export const SetTypeSchema = z.enum(SET_TYPES);
export type SetType = z.infer<typeof SetTypeSchema>;

/** One logged set. Always one object per set, never "sets x reps" (CLAUDE.md rule 5). */
export const SetLogSchema = z.object({
  setNumber: z.number().int().min(1),
  // Zero is allowed: a to-failure set where not one full rep was possible is still worth logging.
  reps: z.number().int().min(0),
  weight: WeightSchema,
  setType: SetTypeSchema,
});
export type SetLog = z.infer<typeof SetLogSchema>;

/** Warm-ups stay in the record but never count as working weight (0013). */
export function isWorkingSet(set: { setType: SetType }): boolean {
  return set.setType !== "warm_up";
}

/** Callers filter once, then compare or propose from what is left. Order is preserved. */
export function workingSets<T extends { setType: SetType }>(sets: readonly T[]): T[] {
  return sets.filter(isWorkingSet);
}

/**
 * Rollout bridge for clients still sending the old boolean. Remove together with the
 * `to_failure` column in the contract release.
 */
export function setTypeFromLegacyFlag(toFailure: boolean): SetType {
  return toFailure ? "failure" : "normal";
}
