"use client";
// Client Component: it asks the server for "last time" when an exercise is picked and holds the note toggle.

import { Plus, Trash2 } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { FieldError } from "@/components/field-error";
import { IconButton } from "@/components/icon-button";
import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { representativeSet, type Unit } from "@forja/core";
import { formatSetWeight } from "@/lib/set-weight";
import type { EntryExercise } from "@/server/queries";
import type { LastTime } from "@/server/workout-actions";
import type { CreateExerciseResult } from "@/server/exercise-actions";
import { getLastTime } from "./actions";
import { CustomExerciseSheet } from "./custom-exercise-sheet";
import { adoptCreatedExercise } from "./custom-exercise";
import { changeUnit, chooseExercise, type ExerciseDraft, type ExerciseProblems } from "./draft";
import { ExerciseCombobox, exerciseDisplayName } from "./exercise-combobox";
import { lastTimeExerciseId } from "./saved-draft";
import { SetsTable } from "./sets-table";

type Props = {
  draft: ExerciseDraft;
  number: number;
  exercises: EntryExercise[];
  locationId: string;
  /** Shown only after a Save attempt. */
  problems: ExerciseProblems | null;
  /** null = this is the only card, so it cannot be removed. */
  onRemove: (() => void) | null;
  onChange: (draft: ExerciseDraft) => void;
  /** The server saved a new exercise: the form takes the merged list suggestions come from. */
  onExercisesChange: (exercises: EntryExercise[]) => void;
  /** True for a card added with "Add exercise": its name field takes focus once, when it first appears. */
  focusOnMount: boolean;
  /** True while the workout is saving: the set controls that edit the draft are switched off. */
  disabled: boolean;
  /** True in the saved-workout editor: no "last time" line (decision 0008) and the sheet says "Save changes". */
  editing?: boolean;
};

export function ExerciseCard({ draft, number, exercises, locationId, problems, onRemove, onChange, onExercisesChange, focusOnMount, disabled, editing = false }: Props) {
  const t = useTranslations("Entry");
  const locale = useLocale();
  const noteId = useId();
  const exercise = exercises.find((e) => e.id === draft.exerciseId);
  const loadMode = exercise?.loadMode ?? "total";
  const perSide = loadMode === "per_side";
  const weightLabel = perSide ? t("plateLabel") : loadMode === "bodyweight" ? t("addedLabel") : t("weightLabel");

  // The setup sheet: the name carried into it, or null when closed.
  const [setupName, setSetupName] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const fieldRef = useRef<HTMLInputElement>(null);
  const pendingAnnouncement = useRef("");

  // Runs once on mount. A card that exists on page load must not steal focus, so only added cards ask for it.
  useEffect(() => {
    const field = fieldRef.current;
    if (!focusOnMount || !field) return;
    // preventScroll: on a phone the browser's own focus-scroll runs before the keyboard exists and then leaves the
    // field behind it (iOS Safari ignores `interactive-widget`). We scroll ourselves instead, once now and once
    // more when the keyboard has finished opening and the visual viewport has shrunk.
    field.focus({ preventScroll: true });
    const reveal = () => {
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      field.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" });
    };
    reveal();
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", reveal, { once: true });
    // The keyboard may never open (hardware keyboard, desktop): do not keep the listener around forever.
    const giveUp = window.setTimeout(() => viewport?.removeEventListener("resize", reveal), 1500);
    return () => {
      window.clearTimeout(giveUp);
      viewport?.removeEventListener("resize", reveal);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function handleCreated(result: Extract<CreateExerciseResult, { ok: true }>) {
    const adopted = adoptCreatedExercise(draft, exercises, result, exerciseDisplayName(result.exercise, locale));
    onExercisesChange(adopted.exercises);
    onChange(adopted.draft);
    // Announced after the sheet has closed (see onCloseAutoFocus below), when the page is no longer hidden.
    pendingAnnouncement.current = t(adopted.announcement === "saved" ? "newExercise.savedAnnouncement" : "newExercise.existingAnnouncement");
    setSetupName(null);
  }

  const lastTime = useLastTime(lastTimeExerciseId(editing, draft.exerciseId), locationId);

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <ExerciseCombobox
            exercises={exercises}
            text={draft.text}
            selectedId={draft.exerciseId}
            problem={problems?.name ? t(`problems.${problems.name}`) : undefined}
            // Editing the text forgets the chosen exercise: the id must never outlive the name it was picked for.
            onTextChange={(text) => {
              setAnnouncement("");
              onChange({ ...draft, text, exerciseId: null });
            }}
            inputRef={fieldRef}
            onUseName={setSetupName}
            onSelect={(picked) => onChange(chooseExercise(draft, picked, exerciseDisplayName(picked, locale)))}
          />
        </div>
        {onRemove && (
          <IconButton label={t("removeExercise", { number })} onClick={onRemove} className="mt-0.5">
            <Trash2 aria-hidden />
          </IconButton>
        )}
      </div>

      {/* Polite, visually hidden: the result of "Save exercise and use", gone as soon as the name is edited. */}
      <p role="status" className="sr-only">
        {announcement}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="text-meta font-medium">{weightLabel}</span>
        <SegmentedControl<Unit>
          label={weightLabel}
          value={draft.unit}
          onValueChange={(unit) => onChange(changeUnit(draft, unit))}
          options={[
            { value: "kg", text: "kg", label: t("unitKg") },
            { value: "lb", text: "lb", label: t("unitLb") },
          ]}
        />
      </div>

      {/* The reference stays on its own line, never inside the inputs (no pre-fill in M3). */}
      {lastTime?.failed && <p className="rounded-xl bg-page px-3 py-1.5 text-meta text-muted">{t("errors.server_error")}</p>}
      {lastTime?.lastTime && exercise && <LastTimeLine lastTime={lastTime.lastTime} exercise={exercise} />}

      <SetsTable
        draft={draft}
        exerciseName={draft.text.trim() || t("unnamedExercise", { number })}
        loadMode={loadMode}
        editing={editing}
        disabled={disabled}
        problems={Object.fromEntries(
          Object.entries(problems?.sets ?? {}).map(([index, problem]) => [
            index,
            t(
              problem === "invalid" ? "problems.setInvalid" : loadMode === "bodyweight" ? "problems.setIncompleteBodyweight" : "problems.setIncomplete",
              { number: Number(index) + 1 },
            ),
          ]),
        )}
        onChange={onChange}
      />
      {problems?.noSets && (
        // tabIndex -1 and data-problem: when Save is blocked and nothing above it is wrong, this message is where
        // focus goes (see focusFirstProblem in workout-form.tsx).
        <FieldError data-problem tabIndex={-1} className="outline-offset-4">
          {t("problems.noSets")}
        </FieldError>
      )}

      {draft.note === null ? (
        <Button variant="text" className="self-start px-0" onClick={() => onChange({ ...draft, note: "" })}>
          <Plus aria-hidden className="size-5" />
          {t("addNote")}
        </Button>
      ) : (
        <div className="flex flex-col gap-1">
          <Label htmlFor={noteId}>{t("note")}</Label>
          <textarea
            id={noteId}
            rows={2}
            maxLength={2000}
            value={draft.note}
            onChange={(event) => onChange({ ...draft, note: event.target.value })}
            className="w-full rounded-xl border border-field bg-surface px-3 py-2 text-base text-ink"
          />
        </div>
      )}
      {setupName !== null && (
        <CustomExerciseSheet
          initialName={setupName}
          onCreated={handleCreated}
          onCancel={() => setSetupName(null)}
          onCloseAutoFocus={(event) => {
            // Back to the exercise field (the sheet's opener), with the typed name and the draft as they were.
            event.preventDefault();
            fieldRef.current?.focus();
            setAnnouncement(pendingAnnouncement.current);
            pendingAnnouncement.current = "";
          }}
        />
      )}
    </section>
  );
}

/**
 * Asks the server for the last time this exercise was done (at this gym first). The answer is stored together
 * with the question it answers, so a late reply for a previous exercise or gym is never shown.
 */
function useLastTime(exerciseId: string | null, locationId: string): { lastTime: LastTime | null; failed: boolean } | null {
  const question = exerciseId && locationId ? `${exerciseId}|${locationId}` : null;
  const [answer, setAnswer] = useState<{ question: string; lastTime: LastTime | null; failed: boolean } | null>(null);

  useEffect(() => {
    if (!exerciseId || !question) return;
    let stale = false;
    getLastTime({ exerciseId, locationId })
      .then((result) => {
        // A failure only costs the reference line, so it is shown as a small note, not an interruption.
        if (!stale) setAnswer({ question, lastTime: result.ok ? result.lastTime : null, failed: !result.ok && (result.error === "server_error" || result.error === "signed_out") });
      })
      .catch(() => {
        if (!stale) setAnswer({ question, lastTime: null, failed: true });
      });
    return () => {
      stale = true;
    };
  }, [exerciseId, locationId, question]);

  return answer && answer.question === question ? answer : null;
}

function LastTimeLine({ lastTime, exercise }: { lastTime: LastTime; exercise: EntryExercise }) {
  const t = useTranslations("Entry");
  const format = useFormatter();

  const describe = (weight: { value: number; unit: Unit }) =>
    formatSetWeight(t, exercise.loadMode, format.number(weight.value, { maximumFractionDigits: 2 }), weight.unit);

  let text: string;
  if (lastTime.source === "workout") {
    if (lastTime.sets.length === 0) return null;
    // The set to beat is chosen by core on total load (bar included for per-side exercises), never by
    // comparing per-side numbers. The 0 kg bar is only a fallback for an exercise without one; it is unused
    // for total-load exercises.
    const top = representativeSet(lastTime.sets, exercise.loadMode, exercise.barWeight ?? { value: 0, unit: "kg" });
    if (!top) return null;
    const values = { weight: describe(top.weight), reps: top.reps };
    text = lastTime.locationMatched
      ? t("lastWorkoutHere", values)
      : t("lastWorkoutElsewhere", { ...values, gym: lastTime.locationName });
  } else {
    text =
      lastTime.locationName && !lastTime.locationMatched
        ? t("referenceNoteElsewhere", { weight: describe(lastTime.weight), gym: lastTime.locationName })
        : t("referenceNote", { weight: describe(lastTime.weight) });
  }
  return <p className="rounded-xl bg-page px-3 py-1.5 text-meta text-muted">{text}</p>;
}
