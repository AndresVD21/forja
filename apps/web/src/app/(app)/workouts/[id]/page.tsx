import { ChevronLeft, Pencil } from "lucide-react";
import { getFormatter, getLocale, getMessages, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SetNumberMark } from "@/components/set-number-mark";
import { buttonVariants } from "@/components/ui/button";
import { translatedOrTyped } from "@/i18n/labels";
import { formatSetWeight } from "@/lib/set-weight";
import { getWorkoutDetail } from "@/server/queries";
import { DeleteWorkout } from "./delete-workout";
import { editHref, historyHref, readWeek } from "./links";

// Static shell; the workout is request-time data (session + database), so it streams in behind Suspense.
// params and searchParams are promises: handed down unopened.
export default function WorkoutDetailPage({ params, searchParams }: PageProps<"/workouts/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted">…</p>}>
      <Detail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Detail({ params, searchParams }: PageProps<"/workouts/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const workout = await getWorkoutDetail(id);
  // Missing, malformed and another user's id all end here, so none can be told from the others.
  if (!workout) notFound();

  const [t, format, locale, messages] = await Promise.all([
    getTranslations("Detail"),
    getFormatter(),
    getLocale(),
    getMessages(),
  ]);
  const week = readWeek(query.week);
  const backHref = historyHref(week, workout.performedOn);
  // Calendar dates have no time zone: format as UTC midnight so no machine zone can shift the day.
  const date = new Date(`${workout.performedOn}T00:00:00Z`);
  const longDate = format.dateTime(date, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const shortDate = format.dateTime(date, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const title = workout.trainingDay
    ? translatedOrTyped(messages.TrainingDays, workout.trainingDay.catalogKey, workout.trainingDay.name)
    : t("workoutFallback");
  const number = (value: number) => format.number(value, { maximumFractionDigits: 2 });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        {/* iOS back link: accent chevron + the previous screen's name, no box. The visible word is inside the
            accessible name ("Back to history"), as label-in-name requires. */}
        <Link href={backHref} aria-label={t("backToHistory")} className="-ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-xl pr-3 text-accent">
          <ChevronLeft aria-hidden className="size-6" />
          {t("history")}
        </Link>
        {/* Keyed by version: Next keeps visited pages in memory with their state, so after an edit the old
            dialog state must not survive into the refreshed workout. */}
        <DeleteWorkout
          key={workout.version}
          id={workout.id}
          version={workout.version}
          workoutName={workout.trainingDay ? title : ""}
          dateText={shortDate}
          historyHref={backHref}
        />
      </div>

      <div className="flex flex-col">
        <h1 id="workout-title" tabIndex={-1} className="text-balance outline-none text-page-title">{title}</h1>
        <p className="text-meta">{longDate}</p>
        <p className="text-meta text-muted">{workout.location.name}</p>
      </div>

      <Link href={editHref(workout.id, week)} className={buttonVariants({ variant: "primary", fullWidth: true })}>
        <Pencil aria-hidden className="size-5" />
        {t("edit")}
      </Link>

      {workout.exercises.map((exercise, index) => {
        const bodyweight = exercise.loadMode === "bodyweight";
        const name = locale === "es" ? exercise.nameEs : exercise.nameEn;
        return (
          <section key={index} aria-labelledby={`exercise-${index}`} className="@container flex flex-col gap-2 rounded-2xl bg-surface p-4">
            <h2 id={`exercise-${index}`} className="text-item-title break-words">
              {name}
            </h2>
            {/* Fixed layout with the same three widths (3.25rem / rest / 4.5rem) in every card, so the Reps column lines
                up from card to card. A real table, not display:grid rows, keeps the table semantics for screen readers.
                The card is a container: when it is narrower than 16rem (200% text on a phone, where the fixed
                columns alone would use the whole card) the table lays itself out automatically, so Weight keeps
                room and wraps by words. Container queries count rem, so text zoom triggers them; viewport queries
                do not. */}
            <table className="w-full table-fixed border-separate border-spacing-y-1 text-left @max-[16rem]:table-auto">
              <colgroup>
                <col className="w-[3.25rem] @max-[16rem]:w-auto" />
                <col />
                <col className="w-[4.5rem] @max-[16rem]:w-auto" />
              </colgroup>
              <caption className="sr-only">{t("setsFor", { exercise: name })}</caption>
              <thead>
                <tr className="text-footnote font-semibold text-muted">
                  <th scope="col" className="pb-1 font-semibold">{t("colSet")}</th>
                  <th scope="col" className="pb-1 font-semibold">{t(bodyweight ? "colAdded" : "colWeight")}</th>
                  <th scope="col" className="pb-1 text-right font-semibold">{t("colReps")}</th>
                </tr>
              </thead>
              <tbody>
                {exercise.sets.map((set) => (
                  <tr key={set.setNumber}>
                    <td>
                      <SetNumberMark className="h-8 min-w-9" number={set.setNumber} setType={set.setType} marker={set.setType === "normal" ? null : t(`setTypeMarker.${set.setType}`)} />
                      {/* The marker is drawn text; this is the set number and full type for screen readers. */}
                      <span className="sr-only">{t("setNumberLabel", { number: set.setNumber, type: t(`setTypeName.${set.setType}`) })}</span>
                    </td>
                    {/* Each set shows its OWN unit: a workout can mix kg and lb (rule 4). */}
                    <td className="break-words tabular-nums">
                      {formatSetWeight(t, exercise.loadMode, number(set.weight.value), set.weight.unit)}
                    </td>
                    <td className="text-right">
                      <span className="tabular-nums">{set.reps}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {exercise.note && <p className="whitespace-pre-wrap break-words text-meta text-muted">{t("note", { note: exercise.note })}</p>}
          </section>
        );
      })}

      {workout.notes && (
        <section aria-labelledby="workout-notes" className="flex flex-col gap-1">
          <h2 id="workout-notes" className="text-item-title">
            {t("notes")}
          </h2>
          <p className="whitespace-pre-wrap break-words text-meta text-muted">{workout.notes}</p>
        </section>
      )}
    </div>
  );
}
