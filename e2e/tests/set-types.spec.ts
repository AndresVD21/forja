import { expect, test, type Page } from "@playwright/test";
import { createExerciseThroughSheet, openEntry, readLastTimeSets, uniqueName } from "../support/entry";
import { countOfType, fillSets, pickExercise, setButton } from "../support/helpers";
import { chooseSetType, daysBefore, detailRow, logWorkout, openDetail, openEdit, uniquePastDate } from "../support/saved";

// Decision 0013: warm-up / normal / to failure on each set. Every test uses its own exercise (and, when it
// saves, its own past date), so nothing depends on the weekday, on order, or on data left by other specs.
// Types are read through the set-number button's accessible name, the sheet's radios and the saved detail's
// hidden text; the drawn letters (W/C, F) are checked as visible text of the button.

const rowCount = (page: Page) => page.getByLabel(/^Set \d+ weight$/).count();
const status = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

test.describe("set types on the entry form", () => {
  test.beforeEach(async ({ page }) => {
    await openEntry(page);
  });

  test("each type can be chosen in the sheet; the number button and marker follow; Done returns focus to it", async ({ page }) => {
    const name = uniqueName("types");
    await createExerciseThroughSheet(page, name);
    await fillSets(page, [["20", "10"], ["30", "8"], ["40", "6"]]);

    // A new row starts Normal: just the number, no letter.
    await expect(setButton(page, 1, name, "normal")).toHaveText("1");

    // Warm-up on set 1.
    await setButton(page, 1, name).click();
    const sheet = page.getByRole("dialog", { name: "Set 1", exact: true });
    const group = sheet.getByRole("group", { name: "Set type" });
    await expect(group.getByRole("radio")).toHaveCount(3);
    await expect(group.getByRole("radio", { name: /^Normal/ })).toBeChecked();
    await group.getByRole("radio", { name: /^Warm-up/ }).check();
    // Exactly one radio is selected at a time.
    await expect(group.getByRole("radio", { name: /^Warm-up/ })).toBeChecked();
    await expect(group.getByRole("radio", { name: /^Normal/ })).not.toBeChecked();
    await expect(group.getByRole("radio", { name: /^To failure/ })).not.toBeChecked();
    await sheet.getByRole("button", { name: "Done", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(setButton(page, 1, name, "warm-up")).toHaveText(/^1\s*W$/);
    await expect(setButton(page, 1, name)).toBeFocused();

    // To failure on set 3.
    await chooseSetType(page, 3, name, "To failure");
    await expect(setButton(page, 3, name, "to failure")).toHaveText(/^3\s*F$/);
    await expect(setButton(page, 3, name)).toBeFocused();

    // Set 2 was never touched; the values are untouched everywhere.
    await expect(setButton(page, 2, name, "normal")).toHaveText("2");
    await expect(page.getByLabel("Set 1 weight", { exact: true })).toHaveValue("20");
    await expect(page.getByLabel("Set 3 reps", { exact: true })).toHaveValue("6");

    // Changing a type again replaces the previous one (warm-up -> failure, failure -> normal).
    await chooseSetType(page, 1, name, "To failure");
    await expect(setButton(page, 1, name, "to failure")).toHaveText(/^1\s*F$/);
    await chooseSetType(page, 3, name, "Normal");
    await expect(setButton(page, 3, name, "normal")).toHaveText("3");
    await expect(countOfType(page, "warm-up")).toHaveCount(0);
  });

  test("the set number is a touch target of at least 44 x 44 px for every type", async ({ page }) => {
    const name = uniqueName("target");
    await createExerciseThroughSheet(page, name);
    await fillSets(page, [["20", "10"], ["20", "10"], ["20", "10"]]);
    await chooseSetType(page, 2, name, "Warm-up");
    await chooseSetType(page, 3, name, "To failure");
    for (const number of [1, 2, 3]) {
      const box = await setButton(page, number, name).boundingBox();
      expect(box, `set ${number} button is on screen`).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
  });

  test("Mark working sets to failure leaves warm-ups alone; Clear failure marks leaves warm-ups alone; counts are announced", async ({ page }) => {
    const name = uniqueName("bulk");
    await createExerciseThroughSheet(page, name);
    await fillSets(page, [["20", "10"], ["30", "8"], ["40", "6"], ["40", "5"]]);
    const rows = await rowCount(page); // a new exercise also has blank rows; they count as Normal rows
    expect(rows).toBeGreaterThanOrEqual(4);
    await chooseSetType(page, 1, name, "Warm-up");
    await chooseSetType(page, 2, name, "To failure"); // already failure: not counted as changed

    await page.getByRole("button", { name: `Mark working sets to failure for ${name}` }).click();
    const changed = rows - 2;
    await expect(status(page, changed === 1 ? "1 set marked to failure." : `${changed} sets marked to failure.`)).toBeAttached();
    await expect(setButton(page, 1, name, "warm-up")).toBeVisible();
    await expect(countOfType(page, "to failure")).toHaveCount(rows - 1);
    await expect(page.getByLabel("Set 1 weight", { exact: true })).toHaveValue("20"); // values untouched

    // Nothing left to mark.
    await page.getByRole("button", { name: `Mark working sets to failure for ${name}` }).click();
    await expect(status(page, "No sets changed.")).toBeAttached();

    await page.getByRole("button", { name: `Clear failure marks for ${name}` }).click();
    await expect(status(page, `Failure marks cleared on ${rows - 1} sets.`)).toBeAttached();
    await expect(countOfType(page, "to failure")).toHaveCount(0);
    await expect(setButton(page, 1, name, "warm-up")).toBeVisible(); // Clear leaves the warm-up alone
    await expect(countOfType(page, "normal")).toHaveCount(rows - 1);

    // Nothing left to clear, then the singular wording for exactly one row.
    await page.getByRole("button", { name: `Clear failure marks for ${name}` }).click();
    await expect(status(page, "No sets changed.")).toBeAttached();
    await chooseSetType(page, 3, name, "To failure");
    await page.getByRole("button", { name: `Clear failure marks for ${name}` }).click();
    await expect(status(page, "Failure mark cleared on 1 set.")).toBeAttached();
    await expect(setButton(page, 3, name, "normal")).toBeVisible();
  });

  test("the working-set bulk action only touches its own exercise", async ({ page }) => {
    const first = uniqueName("bulka");
    await createExerciseThroughSheet(page, first);
    await fillSets(page, [["20", "10"]]);
    await page.getByRole("button", { name: "Add exercise" }).click();
    await page.getByRole("combobox", { name: /^Exercise name$/ }).nth(1).fill("Exercise two");
    await page.getByRole("button", { name: `Mark working sets to failure for ${first}` }).click();
    await expect(setButton(page, 1, first, "to failure")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Set 1, Exercise two, normal$/ })).toBeVisible();
  });

  test("delete then Undo restores the set type and position, repeatedly", async ({ page }) => {
    const name = uniqueName("undo");
    await createExerciseThroughSheet(page, name);
    await fillSets(page, [["20", "10"], ["30", "8"], ["40", "6"]]);
    await chooseSetType(page, 1, name, "Warm-up");
    await chooseSetType(page, 2, name, "To failure");
    const before = await rowCount(page);

    // Delete the failure row (set 2), take it back.
    await setButton(page, 2, name).click();
    await page.getByRole("dialog", { name: "Set 2", exact: true }).getByRole("button", { name: "Delete set" }).click();
    await expect(page.getByLabel(/^Set \d+ weight$/)).toHaveCount(before - 1);
    await page.getByRole("button", { name: `Undo set removal for ${name}` }).click();
    await expect(page.getByLabel(/^Set \d+ weight$/)).toHaveCount(before);
    await expect(setButton(page, 2, name, "to failure")).toBeFocused();
    await expect(page.getByLabel("Set 2 weight", { exact: true })).toHaveValue("30");

    // Delete the warm-up row (set 1); the failure row becomes set 1. Undo puts both back in place.
    await setButton(page, 1, name).click();
    await page.getByRole("dialog", { name: "Set 1", exact: true }).getByRole("button", { name: "Delete set" }).click();
    await expect(setButton(page, 1, name, "to failure")).toBeVisible();
    await page.getByRole("button", { name: `Undo set removal for ${name}` }).click();
    await expect(setButton(page, 1, name, "warm-up")).toBeVisible();
    await expect(setButton(page, 2, name, "to failure")).toBeVisible();
    await expect(setButton(page, 3, name, "normal")).toBeVisible();
    await expect(page.getByLabel("Set 1 weight", { exact: true })).toHaveValue("20");
  });

  test("a blank row with only a type is not a set: it does not make a workout saveable and is not stored", async ({ page }) => {
    const name = uniqueName("blanktype");
    await createExerciseThroughSheet(page, name);
    await chooseSetType(page, 1, name, "Warm-up");
    await page.getByRole("button", { name: "Save workout" }).click();
    await expect(page.locator("p").filter({ hasText: "Enter the weight and reps of at least one set." })).toBeVisible();
    await expect(page).toHaveURL(/\/workouts\/new$/);

    // With one real set next to it, the typed blank row is skipped and only the real set is stored.
    await fillSets(page, [["", ""], ["35", "9"]]);
    await chooseSetType(page, 2, name, "To failure");
    await page.getByRole("button", { name: "Save workout" }).click();
    await expect(page).toHaveURL(/\/\?week=\d{4}-\d{2}-\d{2}$/);

    await page.goto("/workouts/new");
    await page.getByLabel("Gym", { exact: true }).selectOption({ label: "SmartFit Valle del Lili" });
    const sets = await readLastTimeSets(page, () => pickExercise(page, name, name));
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({ reps: 9, setType: "failure" });
  });
});

test.describe("set types in saved workouts", () => {
  test("a saved workout shows W / F markers and the full type in text; editing a type enables Save and persists", async ({ page }) => {
    const w = await logWorkout(page, {
      sets: [["20", "10"], ["40", "8"], ["40", "6"]],
      types: ["Warm-up", undefined, "To failure"],
    });
    await openDetail(page, w);

    // The drawn letter is visible text; the full type is hidden text for screen readers.
    const row1 = detailRow(page, w.name, 1);
    const row2 = detailRow(page, w.name, 2);
    const row3 = detailRow(page, w.name, 3);
    await expect(row1).toContainText("W");
    await expect(row1.getByText("Set 1, Warm-up", { exact: true })).toHaveCount(1);
    await expect(row2.getByText("Set 2, Normal", { exact: true })).toHaveCount(1);
    await expect(row2).not.toContainText(/[WF]/);
    await expect(row3).toContainText("F");
    await expect(row3.getByText("Set 3, To failure", { exact: true })).toHaveCount(1);
    // The old "Failure" badge is gone.
    await expect(page.getByText("Failure", { exact: true })).toHaveCount(0);

    // The editor shows the same types through the set-number buttons and starts with nothing to save.
    await openEdit(page);
    await expect(setButton(page, 1, w.name, "warm-up")).toBeVisible();
    await expect(setButton(page, 2, w.name, "normal")).toBeVisible();
    await expect(setButton(page, 3, w.name, "to failure")).toBeVisible();
    const save = page.getByRole("button", { name: "Save changes" });
    await expect(save).toBeDisabled();

    // Changing only a type makes the draft different; changing it back disables Save again.
    await chooseSetType(page, 2, w.name, "To failure");
    await expect(save).toBeEnabled();
    await chooseSetType(page, 2, w.name, "Normal");
    await expect(save).toBeDisabled();
    await chooseSetType(page, 2, w.name, "To failure");
    await chooseSetType(page, 1, w.name, "Normal");
    await expect(save).toBeEnabled();
    await save.click();

    await expect(page).toHaveURL(new RegExp(`/workouts/${w.id}\\?week=${w.week}$`));
    await expect(detailRow(page, w.name, 1).getByText("Set 1, Normal", { exact: true })).toHaveCount(1);
    await expect(detailRow(page, w.name, 2).getByText("Set 2, To failure", { exact: true })).toHaveCount(1);
    await expect(detailRow(page, w.name, 3).getByText("Set 3, To failure", { exact: true })).toHaveCount(1);

    // Persisted, not just shown: a fresh editor still has the new types.
    await openEdit(page);
    await expect(setButton(page, 1, w.name, "normal")).toBeVisible();
    await expect(setButton(page, 2, w.name, "to failure")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  test("Last time uses the heaviest working set: a warm-up is ignored, and a later warm-up-only workout does not replace it", async ({ page }) => {
    const later = uniquePastDate();
    const earlier = daysBefore(later, 3);
    // The warm-up (100 kg per side) is the heaviest set of the first workout, but it is not working weight.
    const first = await logWorkout(page, {
      date: earlier,
      sets: [["100", "3"], ["60", "5"], ["50", "8"]],
      types: ["Warm-up"],
    });

    const lastTimeLine = async () => {
      // Already signed in (logWorkout did it), so open a fresh entry directly.
      await page.goto("/workouts/new");
      await page.getByLabel("Gym", { exact: true }).selectOption({ label: first.gym });
      await pickExercise(page, first.name, first.name);
    };
    await lastTimeLine();
    await expect(page.getByText("Last at this gym: 60 kg/side × 5")).toBeVisible();
    await expect(page.getByText(/Last at this gym: 100 kg/)).toHaveCount(0);

    // logWorkout signs in itself, so start from a signed-out browser.
    await page.context().clearCookies();
    // A later workout of the same exercise at the same gym with only a warm-up in it.
    await logWorkout(page, { date: later, reuse: first.name, sets: [["30", "10"]], types: ["Warm-up"] });
    await lastTimeLine();
    await expect(page.getByText("Last at this gym: 60 kg/side × 5")).toBeVisible();
    await expect(page.getByText(/Last at this gym: 30 kg/)).toHaveCount(0);
  });
});

test.describe("set types in Spanish", () => {
  test("markers C and F, radio labels and the number button's name", async ({ page }) => {
    await openEntry(page, "SmartFit Hacienda", "es");
    const exercise = "Press inclinado con barra";
    await pickExercise(page, "press inclinado", exercise);
    await fillSets(page, [["20", "10"], ["25", "8"], ["30", "6"]], "es");

    await setButton(page, 1, exercise, undefined, "es").click();
    const sheet = page.getByRole("dialog", { name: "Serie 1", exact: true });
    const group = sheet.getByRole("group", { name: "Tipo de serie" });
    await expect(group.getByRole("radio", { name: /^Calentamiento/ })).toBeVisible();
    await expect(group.getByRole("radio", { name: /^Normal/ })).toBeChecked();
    await expect(group.getByRole("radio", { name: /^Al fallo/ })).toBeVisible();
    await group.getByRole("radio", { name: /^Calentamiento/ }).check();
    await sheet.getByRole("button", { name: "Listo", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(setButton(page, 1, exercise, "calentamiento", "es")).toHaveText(/^1\s*C$/);
    await expect(setButton(page, 1, exercise, undefined, "es")).toBeFocused();

    await setButton(page, 2, exercise, undefined, "es").click();
    const sheet2 = page.getByRole("dialog", { name: "Serie 2", exact: true });
    await sheet2.getByRole("radio", { name: /^Al fallo/ }).check();
    await sheet2.getByRole("button", { name: "Listo", exact: true }).click();
    await expect(setButton(page, 2, exercise, "al fallo", "es")).toHaveText(/^2\s*F$/);
    await expect(setButton(page, 3, exercise, "normal", "es")).toHaveText("3");

    // The warm-up stays when working sets are marked; the count is announced in Spanish.
    await page.getByRole("button", { name: `Marcar series de trabajo al fallo en ${exercise}` }).click();
    await expect(setButton(page, 1, exercise, "calentamiento", "es")).toBeVisible();
    await expect(setButton(page, 3, exercise, "al fallo", "es")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: /series? marcadas? al fallo\./ }).first()).toBeAttached();
  });
});
