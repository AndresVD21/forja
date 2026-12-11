// How one set's weight reads on screen. The only place that decides "Body weight" versus "+10 kg" versus
// "20 kg/side", so the entry card, the set sheet and the workout page cannot drift apart (decision 0015).
import type { LoadMode, Unit } from "@forja/core";

/** The four message keys every namespace that shows a set weight provides (Entry and Detail both do). */
export type SetWeightKey = "weightTotal" | "weightPerSide" | "weightBodyweight" | "weightAdded";
type Translate = (key: SetWeightKey, values: { value: string; unit: Unit }) => string;

/** Blank counts as zero: a bodyweight row with reps and no weight is a body-weight-only set. */
function isNoAddedLoad(text: string): boolean {
  const cleaned = text.trim().replace(",", ".");
  return cleaned === "" || Number(cleaned) === 0;
}

/**
 * `text` is the number as it should appear (already formatted, or as typed in a draft row: it is never
 * reformatted here). For bodyweight exercises the number is the ADDED load: 0 reads "Body weight", more reads "+N unit".
 */
export function formatSetWeight(t: Translate, loadMode: LoadMode, text: string, unit: Unit): string {
  if (loadMode === "bodyweight") {
    return isNoAddedLoad(text) ? t("weightBodyweight", { value: text, unit }) : t("weightAdded", { value: text, unit });
  }
  return t(loadMode === "per_side" ? "weightPerSide" : "weightTotal", { value: text, unit });
}
