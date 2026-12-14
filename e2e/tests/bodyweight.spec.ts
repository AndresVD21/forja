import { expect, test, type Locator, type Page } from "@playwright/test";
import { BASE_URL } from "../support/env";
import { openEntry, openNewExerciseSheet, uniqueName } from "../support/entry";
import { EXERCISE_FIELD, fillSets, pickExercise } from "../support/helpers";
import { detailRow, historyCard, mondayOf, openDetail, openEdit, uniquePastDate, type LoggedWorkout } from "../support/saved";

// Decision 0015: a third load mode, Body weight. The weight box holds the ADDED load only; blank is stored as 0
// and shown as "Body weight", a positive value as "+10 kg". Every test makes its own exercise (uniqueName) and,
// when it saves, its own past date, so nothing depends on the weekday, on order or on other specs' data. The
// catalogue exercises (Pull-up) are only looked at, never logged against in English, so their history is not
// something an assertion relies on.

const EN = { save: "Save exercise and use", sheet: "New exercise" };

/** Opens the New exercise sheet for a fresh name and fills group and equipment, leaving the weight mode alone. */
async function openBodyweightSheet(page: Page, name: string) {
  const sheet = await openNewExerciseSheet(page, name);
  await sheet.getByLabel("Muscle group", { exact: true }).selectOption({ label: "Back" });
  await sheet.getByLabel("Equipment", { exact: true }).selectOption({ label: "Body weight" });
  return sheet;
}

async function createBodyweightExercise(page: Page, name: string) {
  const sheet = await openBodyweightSheet(page, name);
  await sheet.getByRole("radio", { name: /^Body weight/ }).check();
  await sheet.getByRole("button", { name: EN.save }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("combobox", { name: EXERCISE_FIELD })).toHaveValue(name);
}

/** Logs a workout of one new bodyweight exercise on its own past date; returns what openDetail needs. */
async function logBodyweightWorkout(page: Page, sets: Array<[string, string]>, opts: { date?: string; reuse?: string } = {}): Promise<LoggedWorkout> {
  const date = opts.date ?? uniquePastDate();
  const gym = "SmartFit Valle del Lili";
  const name = opts.reuse ?? uniqueName("bw");
  await openEntry(page, gym);
  await page.getByLabel("Workout date", { exact: true }).fill(date);
  await page.getByLabel("Training day", { exact: true }).selectOption({ label: "Back" });
  if (opts.reuse) await pickExercise(page, name, name);
  else await createBodyweightExercise(page, name);
  await fillSets(page, sets);
  await page.getByRole("button", { name: "Save workout" }).click();
  await expect(page).toHaveURL(new RegExp(`/\\?week=${date}$`));
  const link = historyCard(page, date, gym);
  await expect(link).toHaveCount(1);
  const id = (await link.getAttribute("href"))!.match(/\/workouts\/([^?]+)/)![1]!;
  return { name, date, gym, day: "Back", id, week: mondayOf(date) };
}

async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `page scrolls sideways: ${scrollWidth} > ${clientWidth}`).toBeLessThanOrEqual(clientWidth);
}

/**
 * Nothing inside the element sticks out past the right edge of the screen. Used at 200% text instead of the
 * page-wide check: the header's language switcher already overflows a 360 px screen there for every exercise
 * type (reported separately), and that is not something the bodyweight card can fix.
 */
async function expectContentInsideScreen(section: Locator) {
  const { overflow, width } = await section.evaluate((el) => {
    const limit = document.documentElement.clientWidth;
    const out = [...el.querySelectorAll<HTMLElement>("*")]
      .filter((e) => e.checkVisibility() && e.getBoundingClientRect().right > limit + 1)
      .map((e) => `${e.tagName.toLowerCase()} "${e.getAttribute("aria-label") ?? e.textContent?.trim().slice(0, 20)}" right ${Math.round(e.getBoundingClientRect().right)}`);
    return { overflow: out, width: limit };
  });
  expect(overflow, `elements past ${width} px`).toEqual([]);
}

test.describe("custom bodyweight exercise", () => {
  test("the sheet offers three weight modes, none chosen; Body weight shows no bar fields; saving creates the exercise", async ({ page }) => {
    await openEntry(page);
    const name = uniqueName("sheet");
    const sheet = await openBodyweightSheet(page, name);

    const modes = sheet.getByRole("radio", { name: /^(Entered weight|Plates per side|Body weight)/ });
    await expect(modes).toHaveCount(3);
    for (const mode of [/^Entered weight/, /^Plates per side/, /^Body weight/]) {
      await expect(sheet.getByRole("radio", { name: mode })).not.toBeChecked();
    }
    // Choosing Body weight as the equipment did not choose the mode either (0004/0010: no assumptions).
    await sheet.getByRole("button", { name: EN.save }).click();
    await expect(sheet.getByText("Choose how you enter weight.")).toBeVisible();
    await expect(sheet).toBeVisible();

    await sheet.getByRole("radio", { name: /^Body weight/ }).check();
    await expect(sheet.getByRole("radio", { name: /^Body weight/ })).toBeChecked();
    await expect(sheet.getByText(/Leave the weight blank, or enter any extra load/)).toBeVisible();
    await expect(sheet.getByLabel("Bar weight", { exact: true })).toHaveCount(0);
    // The bar fields do appear for Plates per side and go away again.
    await sheet.getByRole("radio", { name: /^Plates per side/ }).check();
    await expect(sheet.getByLabel("Bar weight", { exact: true })).toBeVisible();
    await sheet.getByRole("radio", { name: /^Body weight/ }).check();
    await expect(sheet.getByLabel("Bar weight", { exact: true })).toHaveCount(0);

    await sheet.getByRole("button", { name: EN.save }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("combobox", { name: EXERCISE_FIELD })).toHaveValue(name);
    // The card now labels the weight column as added load.
    await expect(page.getByText("Added · kg / lb")).toBeVisible();

    // The exercise exists for real: a fresh page offers it as a normal match, not as "Use “…”".
    await page.goto("/workouts/new");
    await page.getByLabel("Gym", { exact: true }).selectOption({ label: "SmartFit Valle del Lili" });
    await page.getByRole("combobox", { name: EXERCISE_FIELD }).fill(name);
    await expect(page.getByRole("option", { name })).toBeVisible();
    await expect(page.getByRole("option", { name: `Use “${name}”` })).toHaveCount(0);
  });

  test("the Spanish sheet has Peso corporal as a third choice and no bar fields", async ({ page }) => {
    await openEntry(page, "SmartFit Hacienda", "es");
    const name = uniqueName("hoja");
    await page.getByRole("combobox", { name: EXERCISE_FIELD }).fill(name);
    await page.getByRole("option", { name: `Usar “${name}”` }).click();
    const sheet = page.getByRole("dialog", { name: "Nuevo ejercicio" });
    await expect(sheet).toBeVisible();
    await sheet.getByLabel("Grupo muscular", { exact: true }).selectOption({ label: "Espalda" });
    await sheet.getByLabel("Equipo", { exact: true }).selectOption({ label: "Peso corporal" });
    await expect(sheet.getByRole("radio", { name: /^(Peso ingresado|Discos por lado|Peso corporal)/ })).toHaveCount(3);
    await expect(sheet.getByRole("radio", { name: /^Peso corporal/ })).not.toBeChecked();
    await sheet.getByRole("radio", { name: /^Peso corporal/ }).check();
    await expect(sheet.getByText(/Deja el peso vacío o ingresa la carga extra/)).toBeVisible();
    await expect(sheet.getByLabel("Peso de la barra", { exact: true })).toHaveCount(0);
    await sheet.getByRole("button", { name: "Guardar ejercicio y usarlo" }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByText("Extra · kg / lb")).toBeVisible();
  });
});

test.describe("catalogue bodyweight exercise", () => {
  test("typing the alias 'dominadas' offers Pull-up, and its weight column is labelled as added load", async ({ page }) => {
    await openEntry(page);
    await pickExercise(page, "dominadas", "Pull-up");
    await expect(page.getByRole("combobox", { name: EXERCISE_FIELD })).toHaveValue("Pull-up");
    await expect(page.getByText("Added · kg / lb")).toBeVisible();
    await expect(page.getByText("Weight · kg / lb")).toHaveCount(0);
    await expect(page.getByText("Added kg", { exact: true })).toBeVisible(); // the table header, with the shared unit
  });

  test("in Spanish the same exercise is Dominadas and the column says Extra", async ({ page }) => {
    await openEntry(page, "SmartFit Hacienda", "es");
    await pickExercise(page, "pull up", /^Dominadas/);
    await expect(page.getByText("Extra · kg / lb")).toBeVisible();
    await expect(page.getByText("Extra kg", { exact: true })).toBeVisible();
  });
});

test.describe("logging bodyweight sets", () => {
  test("a weight without reps is flagged; reps alone and +10 kg are saved", async ({ page }) => {
    await openEntry(page);
    const name = uniqueName("log");
    await createBodyweightExercise(page, name);

    // Weight but no reps: incomplete, nothing is saved.
    await fillSets(page, [["10", ""]]);
    await page.getByRole("button", { name: "Save workout" }).click();
    await expect(page.locator("p").filter({ hasText: "Set 1: enter the reps (leave weight blank for body weight only)." })).toBeVisible();
    await expect(page).toHaveURL(/\/workouts\/new$/);

    // Reps with a blank weight is a complete set. A fully blank row (a third one) is skipped.
    await fillSets(page, [["", "12"], ["10", "5"], ["", ""]]);
    await page.getByRole("button", { name: "Save workout" }).click();
    await expect(page).toHaveURL(/\/\?week=\d{4}-\d{2}-\d{2}$/);
  });
});

test.describe("saved bodyweight workout", () => {
  test("the detail page reads Body weight and +10 kg; Last time prefers the added load; the editor keeps the 0 set blank", async ({ page }) => {
    const earlier = uniquePastDate();
    const w = await logBodyweightWorkout(page, [["", "12"], ["10", "5"]], { date: earlier });

    // 4. Detail page.
    await openDetail(page, w);
    await expect(page.getByRole("columnheader", { name: "Added" })).toBeVisible();
    await expect(detailRow(page, w.name, 1)).toContainText("Body weight");
    await expect(detailRow(page, w.name, 1)).toContainText("12");
    await expect(detailRow(page, w.name, 2)).toContainText("+10 kg");
    await expect(detailRow(page, w.name, 2)).not.toContainText("Body weight");
    await expect(detailRow(page, w.name, 1)).not.toContainText("0 kg");

    // 5. A new workout with the same exercise: the +10 kg x 5 set wins over 12 reps at body weight.
    await page.goto("/workouts/new");
    await page.getByLabel("Gym", { exact: true }).selectOption({ label: w.gym });
    await pickExercise(page, w.name, w.name);
    await expect(page.getByText("Last at this gym: +10 kg × 5")).toBeVisible();
    await expect(page.getByText(/Last at this gym: .*Body weight/)).toHaveCount(0);

    // 6. The editor: the stored 0 is a blank box, the 10 stays 10.
    await openDetail(page, w);
    await openEdit(page);
    const first = page.getByLabel("Set 1 weight", { exact: true });
    await expect(first).toHaveValue("");
    await expect(page.getByLabel("Set 1 reps", { exact: true })).toHaveValue("12");
    await expect(page.getByLabel("Set 2 weight", { exact: true })).toHaveValue("10");
    const save = page.getByRole("button", { name: "Save changes" });
    await expect(save).toBeDisabled();
    // Change only the reps of the blank-weight set and save: it must come back as a body-weight set, not vanish.
    await page.getByLabel("Set 1 reps", { exact: true }).fill("13");
    await expect(save).toBeEnabled();
    await save.click();
    await expect(page).toHaveURL(new RegExp(`/workouts/${w.id}\\?week=${w.week}$`));
    await expect(detailRow(page, w.name, 1)).toContainText("Body weight");
    await expect(detailRow(page, w.name, 1)).toContainText("13");
    await expect(detailRow(page, w.name, 2)).toContainText("+10 kg");
    await openEdit(page);
    await expect(page.getByLabel("Set 1 weight", { exact: true })).toHaveValue("");
  });

  test("with only body-weight sets, Last time is the set with the most reps", async ({ page }) => {
    const w = await logBodyweightWorkout(page, [["", "8"], ["", "11"], ["", "9"]]);
    await page.goto("/workouts/new");
    await page.getByLabel("Gym", { exact: true }).selectOption({ label: w.gym });
    await pickExercise(page, w.name, w.name);
    await expect(page.getByText("Last at this gym: Body weight × 11")).toBeVisible();
  });

  test("in Spanish the detail reads Peso corporal and +10 kg", async ({ page }) => {
    // Logged in Spanish through the catalogue exercise Dominadas, on its own date; only its own detail is read.
    const date = uniquePastDate();
    await openEntry(page, "SmartFit Hacienda", "es");
    await page.getByLabel("Fecha del entrenamiento", { exact: true }).fill(date);
    await page.getByLabel("Día de entrenamiento", { exact: true }).selectOption({ label: "Espalda" });
    await pickExercise(page, "dominadas", /^Dominadas$/);
    await fillSets(page, [["", "9"], ["10", "6"]], "es");
    await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
    await expect(page).toHaveURL(new RegExp(`/\\?week=${date}$`));
    const card = page.getByRole("link").filter({ hasText: "SmartFit Hacienda" });
    await card.first().click();
    await expect(page).toHaveURL(/\/workouts\//);
    const table = page.getByRole("table", { name: "Series de Dominadas" });
    await expect(table.getByRole("row").nth(1)).toContainText("Peso corporal");
    await expect(table.getByRole("row").nth(2)).toContainText("+10 kg");
    await expect(page.getByRole("columnheader", { name: "Extra" })).toBeVisible();
  });
});

test.describe("layout of the bodyweight card", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("no horizontal overflow at 360 x 800, nor at a 200% root font size", async ({ page }) => {
    await openEntry(page);
    const name = uniqueName("layout");
    await createBodyweightExercise(page, name);
    await fillSets(page, [["", "12"], ["10", "5"], ["22,5", "3"]]);
    const card = page.locator("section").filter({ has: page.getByRole("combobox", { name: EXERCISE_FIELD }) }).first();
    await expectNoHorizontalOverflow(page);
    expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "card content wider than the card").toBe(true);

    // 200% text, the way the text-size setting scales it: the root font size doubles and rem-based sizes follow.
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await expect(page.getByLabel("Set 1 weight", { exact: true })).toBeVisible();
    expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "card content wider than the card at 200%").toBe(true);
    await expectContentInsideScreen(card);

    // The same card in Spanish, whose labels are longer.
    await page.context().addCookies([{ name: "NEXT_LOCALE", value: "es", url: BASE_URL }]);
    await page.goto("/workouts/new");
    await page.getByLabel("Gimnasio", { exact: true }).selectOption({ label: "SmartFit Hacienda" });
    await pickExercise(page, "dominadas", /^Dominadas$/);
    await fillSets(page, [["", "12"], ["10", "5"]], "es");
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await expect(page.getByLabel("Peso de la serie 1", { exact: true })).toBeVisible();
    await expectContentInsideScreen(card);
  });

  test("the saved detail has no horizontal overflow at 200% either", async ({ page }) => {
    const w = await logBodyweightWorkout(page, [["", "12"], ["12,5", "5"]], );
    await openDetail(page, w);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await expect(detailRow(page, w.name, 2)).toContainText("+12.5 kg");
    await expectContentInsideScreen(page.locator("main"));
  });
});
