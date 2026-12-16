"use client";
// Client Component: the inputs are controlled by the form's draft state (typing updates it), and the table
// keeps a little UI state of its own (which row's sheet is open, the screen-reader announcement, focus moves).

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { FieldError, invalidFieldClasses } from "@/components/field-error";
import { SetNumberMark } from "@/components/set-number-mark";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LoadMode } from "@forja/core";
import {
  addSet,
  applySetUnit,
  clearFailureMarks,
  deleteSet,
  lastDeleted,
  markWorkingSetsToFailure,
  undoDelete,
  updateSet,
  type ExerciseDraft,
} from "./draft";
import { SetDetailsSheet } from "./set-details-sheet";

type Props = {
  draft: ExerciseDraft;
  /** Typed name, or a numbered fallback; used in accessible names so rows of different exercises differ. */
  exerciseName: string;
  loadMode: LoadMode;
  /** True in the saved-workout editor (changes the wording of the sheet's draft note). */
  editing: boolean;
  /** Set index -> already-translated message, shown under that row. */
  problems: Record<number, string>;
  /** True while the workout is being saved: the draft must not change under the request. */
  disabled: boolean;
  onChange: (draft: ExerciseDraft) => void;
};

const inputClasses =
  "h-11 w-full rounded-xl border border-field bg-surface px-3 text-base tabular-nums text-ink placeholder:text-muted " +
  invalidFieldClasses;

// Set number (a button, with its type marker), weight, reps.
// The two bulk buttons share a line when they fit; their labels may wrap (Spanish does), so the height is a minimum.
// iOS: secondary bulk actions are plain accent text, not boxes; they wrap onto a second line when they must.
const bulkButton = "min-h-11 px-0 py-1.5 text-meta leading-tight";

// 3.25rem, not 3rem: a two-digit number with a marker ("12F") needs about 51 px. A fixed width (not `auto`) keeps
// the header and every row aligned, since each row is its own grid.
// Under text zoom the table's own width (a container, so it is not the phone's width) drops below 16rem, i.e.
// 256 px at 100% text; a 320 px phone at 100% has a wider table and keeps three columns. Then each row stacks:
// set number + weight on one line, reps below, with visible labels (the shared header is hidden).
const columns = "grid-cols-[3.25rem_minmax(0,1fr)_minmax(0,1fr)]";
const stackedColumns = "@max-[16rem]:grid-cols-[auto_minmax(0,1fr)]";
// The text comes from a data attribute through ::before, so the label is not a second text node next to the header
// (a duplicate would also be read twice by tools that search the page text; screen readers use the input's own name).
const stackedLabel = "mb-0.5 hidden text-footnote font-semibold text-muted before:content-[attr(data-label)] @max-[16rem]:block";

export function SetsTable({ draft, exerciseName, loadMode, editing, problems, disabled, onChange }: Props) {
  const t = useTranslations("Entry");
  const locale = useLocale();
  const sets = draft.sets;
  const baseId = useId();

  // Which row's sheet is open, by key (an array index would point at the wrong row after a delete).
  const [openKey, setOpenKey] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const numberButtons = useRef(new Map<number, HTMLButtonElement>());
  const undoButton = useRef<HTMLButtonElement>(null);
  // Where focus goes when the sheet closes: Undo after a delete, otherwise back to the row's set number.
  const focusUndoOnClose = useRef(false);
  const openerKey = useRef<number | null>(null); // the row whose set number opened the sheet
  const focusNumberAfterUndo = useRef<number | null>(null);

  // After Undo the restored row exists only once React has rendered it, hence an effect (it runs when the
  // number of deleted rows changes). A ref, not state: remembering where to focus must not cause a render.
  const deletedCount = draft.deleted.length;
  useEffect(() => {
    if (focusNumberAfterUndo.current === null) return;
    numberButtons.current.get(focusNumberAfterUndo.current)?.focus();
    focusNumberAfterUndo.current = null;
  }, [deletedCount]);

  function closeSheet() {
    setOpenKey(null);
  }

  function handleCloseAutoFocus(event: Event) {
    // We choose the target ourselves: Safari does not focus a button when it is tapped, so the browser's
    // "return to the opener" would find nothing, and after a delete the opener no longer exists.
    event.preventDefault();
    if (focusUndoOnClose.current) {
      focusUndoOnClose.current = false;
      undoButton.current?.focus();
    } else if (openerKey.current !== null) {
      numberButtons.current.get(openerKey.current)?.focus();
    }
  }

  function handleDelete(key: number) {
    const number = sets.findIndex((set) => set.key === key) + 1;
    focusUndoOnClose.current = true;
    onChange(deleteSet(draft, key));
    setAnnouncement(t("announceDeleted", { number, count: draft.deleted.length + 1 }));
    closeSheet();
  }

  function handleUndo() {
    const restored = lastDeleted(draft);
    if (!restored) return;
    const next = undoDelete(draft);
    onChange(next);
    setAnnouncement(t("announceRestored", { number: next.sets.findIndex((set) => set.key === restored.key) + 1 }));
    focusNumberAfterUndo.current = restored.key;
  }

  // Announce how many rows really changed (warm-ups and already-right rows do not count).
  function bulk(change: (draft: ExerciseDraft) => { draft: ExerciseDraft; changed: number }, message: "announceMarked" | "announceCleared") {
    const result = change(draft);
    onChange(result.draft);
    setAnnouncement(t(message, { count: result.changed }));
  }

  // The header may only name a unit when every row uses it; with mixed rows each value shows its own unit.
  const units = new Set(sets.map((set) => set.unit));
  const sharedUnit = units.size === 1 ? [...units][0] : null;
  const weightHeader =
    loadMode === "per_side"
      ? sharedUnit
        ? t("colSideUnit", { unit: sharedUnit })
        : t("colSideMixed")
      : loadMode === "bodyweight"
        ? sharedUnit
          ? t("colAddedUnit", { unit: sharedUnit })
          : t("colAddedMixed")
        : sharedUnit
          ? t("colTotalUnit", { unit: sharedUnit })
          : t("colTotalMixed");

  const openSet = sets.find((set) => set.key === openKey);

  return (
    <div className="@container flex flex-col">
      <div className="flex flex-wrap gap-x-4 pb-1">
        <Button variant="text" className={bulkButton} disabled={disabled} aria-label={t("markWorkingFailureFor", { exercise: exerciseName })} onClick={() => bulk(markWorkingSetsToFailure, "announceMarked")}>
          {t("markWorkingFailure")}
        </Button>
        <Button variant="text" className={bulkButton} disabled={disabled} aria-label={t("clearFailureFor", { exercise: exerciseName })} onClick={() => bulk(clearFailureMarks, "announceCleared")}>
          {t("clearFailure")}
        </Button>
      </div>
      {/* Polite: announced when the user pauses. Visually hidden; the visible UI shows the same change. */}
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div className={cn("grid gap-2 pb-1 text-footnote font-semibold text-muted @max-[16rem]:hidden", columns)}>
        <span className="min-w-0 break-words hyphens-auto">{t("colSet")}</span>
        <span className="min-w-0 break-words hyphens-auto">{weightHeader}</span>
        <span className="min-w-0 break-words hyphens-auto">{t("colReps")}</span>
      </div>
      <div className="flex flex-col gap-1 pt-1">
      {sets.map((set, index) => {
        const number = index + 1;
        const unitDescriptionId = `${baseId}-unit-${set.key}`;
        const problemId = `${baseId}-problem-${set.key}`;
        return (
          <div key={set.key}>
            <div className={cn("grid items-center gap-2", columns, stackedColumns, "@max-[16rem]:items-end")}>
              {/* The number is the way into the details sheet (type, unit, delete). Its name carries the type. */}
              <button
                type="button"
                ref={(element) => {
                  if (element) numberButtons.current.set(set.key, element);
                  else numberButtons.current.delete(set.key);
                }}
                aria-label={t("setNumberFor", { number, exercise: exerciseName, type: t(`setTypeName.${set.setType}`) })}
                aria-haspopup="dialog"
                disabled={disabled}
                onClick={() => {
                  openerKey.current = set.key;
                  setOpenKey(set.key);
                }}
                className="inline-flex size-fit rounded-xl disabled:opacity-60"
              >
                <SetNumberMark number={number} setType={set.setType} marker={set.setType === "normal" ? null : t(`setTypeMarker.${set.setType}`)} />
              </button>
              <div className="min-w-0">
                <span aria-hidden data-label={weightHeader} className={stackedLabel} />
                <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label={t("setWeight", { number })}
                  aria-describedby={[unitDescriptionId, problems[index] && problemId].filter(Boolean).join(" ") || undefined}
                  aria-invalid={problems[index] ? true : undefined}
                  value={set.weight}
                  onChange={(event) => onChange(updateSet(draft, set.key, { weight: event.target.value }))}
                  placeholder="–"
                  className={cn(inputClasses, "pr-9")}
                />
                {/* The unit sits next to the value, so rows in different units are never ambiguous.
                    Screen readers skip it, so the same information is given as the input's description. */}
                <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-meta text-muted">
                  {set.unit}
                </span>
                <span id={unitDescriptionId} className="sr-only">
                  {t(loadMode === "per_side" ? "setUnitPerSide" : loadMode === "bodyweight" ? "setUnitBodyweight" : "setUnitTotal", { unit: set.unit })}
                </span>
                </div>
              </div>
              <div className="min-w-0 @max-[16rem]:col-span-2">
              <span aria-hidden data-label={t("colReps")} className={stackedLabel} />
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                aria-label={t("setReps", { number })}
                aria-describedby={[problems[index] && problemId].filter(Boolean).join(" ") || undefined}
                aria-invalid={problems[index] ? true : undefined}
                value={set.reps}
                onChange={(event) => onChange(updateSet(draft, set.key, { reps: event.target.value }))}
                placeholder="–"
                className={inputClasses}
              />
              </div>
            </div>
            {problems[index] && (
              <FieldError id={problemId} className="mt-1">
                {problems[index]}
              </FieldError>
            )}
          </div>
        );
      })}
      </div>

      <Button variant="text" className="self-start px-0" disabled={disabled} onClick={() => onChange(addSet(draft))}>
        <Plus aria-hidden className="size-5" />
        {t("addSet")}
      </Button>

      {/* Stays until every deleted row is restored (or the draft goes away): no timer, so it cannot vanish unseen. */}
      {draft.deleted.length > 0 && (
        <div className="mt-1 flex items-center justify-between gap-3 rounded-xl bg-fill px-3 py-1">
          <span className="text-meta font-medium">{t("setRemoved")}</span>
          <Button ref={undoButton} variant="outline" disabled={disabled} aria-label={t("undoFor", { exercise: exerciseName })} onClick={handleUndo}>
            {t("undo")}
          </Button>
        </div>
      )}

      {openSet && (
        <SetDetailsSheet
          key={openSet.key}
          exerciseName={exerciseName}
          number={sets.indexOf(openSet) + 1}
          set={openSet}
          loadMode={loadMode}
          editing={editing}
          onSetTypeChange={(setType) => onChange(updateSet(draft, openSet.key, { setType }))}
          onApplyUnit={(unit, mode) => onChange(applySetUnit(draft, openSet.key, unit, mode, locale))}
          onDelete={() => handleDelete(openSet.key)}
          onClose={closeSheet}
          onCloseAutoFocus={handleCloseAutoFocus}
        />
      )}
    </div>
  );
}
