import { expect, test, type Locator, type Page } from "@playwright/test";
import { BASE_URL } from "../support/env";
import { createExerciseThroughSheet, fillNewExercise, openEntry, openNewExerciseSheet, uniqueName } from "../support/entry";
import { EXERCISE_FIELD, fillSets, pickExercise, setButton } from "../support/helpers";
import { detailRow, logWorkout, openDetail, openEdit } from "../support/saved";

// Decision 0012 (compact workout layout). Every test uses its own exercise and, when it saves, its own past date
// (logWorkout), and asserts on measurements of that data only: heights, widths and differences between rows,
// never on counts or text another spec could have changed. Text sizes are checked only where 0012 states them
// (inputs stay at 16 px); nothing here pins a heading to an exact pixel size.

const SIX_SETS: Array<[string, string]> = [
  ["40", "10"],
  ["42,5", "10"],
  ["45", "8"],
  ["45", "8"],
  ["47,5", "6"],
  ["47,5", "6"],
];

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(locator: Locator): Promise<Box> {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) throw new Error("element has no box");
  return box;
}

/** Scrolls so the element's top edge touches the top of the viewport (as far as the page can scroll). */
async function scrollToTop(locator: Locator) {
  await locator.evaluate((el) => el.scrollIntoView({ block: "start" }));
}

function viewportHeight(page: Page): number {
  return page.viewportSize()!.height;
}

/** The first exercise card on the entry screen: the <section> that holds the exercise name field. */
const entryCard = (page: Page) => page.locator("section").filter({ has: page.getByRole("combobox", { name: EXERCISE_FIELD }) }).first();

/** The sticky bar that holds Save: the Save button's parent, whatever the language. */
const stickyBar = (page: Page, saveName: string) => page.getByRole("button", { name: saveName, exact: true }).locator("..");

/**
 * Interactive elements inside the visible element(s) matching `scope` that are smaller than 44 x 44 px.
 * Next keeps visited pages hidden in the DOM, so only what a person can see is measured. Radios and checkboxes
 * are measured through their label when the native control itself is drawn small (the label is what is tapped).
 */
async function undersizedTargets(page: Page, scope: string): Promise<string[]> {
  return page.evaluate((scopeSelector) => {
    const small: string[] = [];
    const roots = [...document.querySelectorAll<HTMLElement>(scopeSelector)].filter((root) => root.checkVisibility());
    for (const root of roots) {
      for (const el of root.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [role='button']")) {
        if (!el.checkVisibility()) continue;
        if (el instanceof HTMLInputElement && el.type === "hidden") continue;
        let rect = el.getBoundingClientRect();
        if (rect.width <= 1 || rect.height <= 1) {
          // Visually hidden native control (sr-only radio): the visible, tappable thing is its label.
          const label = el.closest("label");
          if (!label) continue; // not drawn at all, so not a target
          rect = label.getBoundingClientRect();
        } else if (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox")) {
          const label = el.closest("label");
          if (label) {
            rect = label.getBoundingClientRect();
          }
        }
        if (rect.width < 43.5 || rect.height < 43.5) {
          const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? el.tagName;
          small.push(`${el.tagName.toLowerCase()} "${name}" ${rect.width.toFixed(1)}x${rect.height.toFixed(1)}`);
        }
      }
    }
    return small;
  }, scope);
}

/** Computed font sizes (px) of every visible editable field inside the visible element(s) matching `scope`. */
async function fieldFontSizes(page: Page, scope: string): Promise<Array<{ field: string; size: number }>> {
  return page.evaluate((scopeSelector) => {
    const out: Array<{ field: string; size: number }> = [];
    const roots = [...document.querySelectorAll<HTMLElement>(scopeSelector)].filter((root) => root.checkVisibility());
    for (const root of roots) {
      for (const el of root.querySelectorAll<HTMLElement>("input, select, textarea")) {
        if (!el.checkVisibility()) continue;
        if (el instanceof HTMLInputElement && ["hidden", "radio", "checkbox"].includes(el.type)) continue;
        out.push({ field: el.getAttribute("aria-label") ?? el.id ?? el.tagName, size: parseFloat(getComputedStyle(el).fontSize) });
      }
    }
    return out;
  }, scope);
}

async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `page scrolls sideways: scrollWidth ${scrollWidth} > clientWidth ${clientWidth}`).toBeLessThanOrEqual(clientWidth);
}

/** Text that either fits its box or wraps onto more lines, and never sticks out of the screen sideways. */
async function expectNotClipped(page: Page, locator: Locator) {
  await expect(locator).toBeVisible();
  const fits = await locator.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(fits, "element content is wider than its box").toBe(true);
  const box = await boxOf(locator);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width + 0.5);
}

// ---------------------------------------------------------------------------------------------------------
// 1 + 5. Density, in both colour schemes
// ---------------------------------------------------------------------------------------------------------
for (const scheme of ["light", "dark"] as const) {
  test.describe(`density, ${scheme} theme`, () => {
    test.use({ colorScheme: scheme });

    test("entry: six set rows and Add set fit above the sticky Save bar, rows are at most 52 px apart", async ({ page }) => {
      await openEntry(page);
      const name = uniqueName("dense");
      await createExerciseThroughSheet(page, name, "per_side");
      await fillSets(page, SIX_SETS);

      await scrollToTop(entryCard(page));
      const barTop = (await boxOf(stickyBar(page, "Save workout"))).y;

      const weightInputs: Box[] = [];
      for (let n = 1; n <= 6; n++) weightInputs.push(await boxOf(page.getByLabel(`Set ${n} weight`, { exact: true })));
      const numberButtons: Box[] = [];
      for (let n = 1; n <= 6; n++) numberButtons.push(await boxOf(setButton(page, n, name)));
      const add = await boxOf(page.getByRole("button", { name: "Add set" }));

      // Fully visible: below the top edge and above the sticky bar, so nothing needs a scroll or is covered.
      for (const [index, box] of weightInputs.entries()) {
        expect(box.y, `row ${index + 1} top`).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, `row ${index + 1} bottom is above the sticky bar`).toBeLessThanOrEqual(barTop);
      }
      expect(add.y + add.height, "Add set is above the sticky bar").toBeLessThanOrEqual(barTop);
      expect(add.y, "Add set comes after row 6").toBeGreaterThan(weightInputs[5]!.y + weightInputs[5]!.height - 1);

      // Pitch between consecutive rows (decision 0012: was 61 px, now 48 px).
      const pitches = weightInputs.slice(1).map((box, i) => box.y - weightInputs[i]!.y);
      const buttonPitches = numberButtons.slice(1).map((box, i) => box.y - numberButtons[i]!.y);
      test.info().annotations.push({ type: "pitch", description: `inputs ${pitches.join(",")} buttons ${buttonPitches.join(",")}; bar top ${barTop}; add bottom ${add.y + add.height}` });
      for (const pitch of [...pitches, ...buttonPitches]) {
        expect(pitch).toBeGreaterThanOrEqual(44); // a touch target high, so rows are not overlapping
        expect(pitch).toBeLessThanOrEqual(52);
      }
    });

    test("saved detail: all six rows are visible once the first exercise card is at the top", async ({ page }) => {
      const w = await logWorkout(page, { sets: SIX_SETS, label: `density ${scheme}` });
      await openDetail(page, w);

      const card = page.locator("section").filter({ has: page.getByRole("heading", { level: 2, name: w.name }) });
      await scrollToTop(card);
      const height = viewportHeight(page);
      const rows: Box[] = [];
      for (let n = 1; n <= 6; n++) rows.push(await boxOf(detailRow(page, w.name, n)));
      for (const [index, box] of rows.entries()) {
        expect(box.y, `row ${index + 1} top`).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, `row ${index + 1} bottom`).toBeLessThanOrEqual(height);
      }
      const cardBox = await boxOf(card);
      test.info().annotations.push({ type: "detail", description: `card height ${cardBox.height}, last row bottom ${rows[5]!.y + rows[5]!.height} of ${height}` });
    });
  });
}

// ---------------------------------------------------------------------------------------------------------
// 2 + 3. Touch targets and 16 px inputs
// ---------------------------------------------------------------------------------------------------------
test("English 412 px: every target on entry, detail and editor, and in their sheets, is at least 44 x 44", async ({ page }) => {
  // A saved workout first (logWorkout signs in), with its own date and exercise.
  const w = await logWorkout(page, { label: "targets" });

  // Entry (nothing saved), including the New exercise sheet and a set-details sheet.
  await page.goto("/workouts/new");
  await page.getByLabel("Gym", { exact: true }).selectOption({ label: "SmartFit Valle del Lili" });
  const name = uniqueName("targets");
  const newSheet = await openNewExerciseSheet(page, name);
  expect(await undersizedTargets(page, "[role='dialog']"), "New exercise sheet").toEqual([]);
  expect((await fieldFontSizes(page, "[role='dialog']")).filter((f) => f.size < 16), "New exercise sheet fields under 16 px").toEqual([]);
  await fillNewExercise(page, "per_side");
  expect(await undersizedTargets(page, "[role='dialog']"), "New exercise sheet, plates per side").toEqual([]);
  expect((await fieldFontSizes(page, "[role='dialog']")).filter((f) => f.size < 16)).toEqual([]);
  await newSheet.getByRole("button", { name: "Save exercise and use" }).click();
  await expect(newSheet).toBeHidden();
  await fillSets(page, SIX_SETS);

  expect(await undersizedTargets(page, "main"), "entry page").toEqual([]);
  const entryFonts = await fieldFontSizes(page, "main");
  expect(entryFonts.length).toBeGreaterThan(12); // date, gym, day, name and 6 x 2 set inputs were really measured
  expect(entryFonts.filter((f) => f.size < 16), "entry fields under 16 px").toEqual([]);

  await setButton(page, 2, name).click();
  const sheet = page.getByRole("dialog", { name: "Set 2", exact: true });
  await expect(sheet).toBeVisible();
  expect(await undersizedTargets(page, "[role='dialog']"), "set details sheet").toEqual([]);
  expect((await fieldFontSizes(page, "[role='dialog']")).filter((f) => f.size < 16)).toEqual([]);
  // Open the unit-change preview, which adds Cancel / Apply to the footer.
  await sheet.getByRole("radio", { name: "Pounds" }).click();
  expect(await undersizedTargets(page, "[role='dialog']"), "set details sheet with unit preview").toEqual([]);
  await sheet.getByRole("button", { name: "Cancel unit change" }).click();
  await sheet.getByRole("button", { name: "Done", exact: true }).click();
  await expect(sheet).toBeHidden();

  // Detail and editor of a saved workout (its own date and exercise).
  await openDetail(page, w);
  expect(await undersizedTargets(page, "main"), "detail page").toEqual([]);
  await openEdit(page);
  expect(await undersizedTargets(page, "main"), "editor").toEqual([]);
  const editorFonts = await fieldFontSizes(page, "main");
  expect(editorFonts.length).toBeGreaterThan(6);
  expect(editorFonts.filter((f) => f.size < 16), "editor fields under 16 px").toEqual([]);
  await setButton(page, 1, w.name).click();
  await expect(page.getByRole("dialog", { name: "Set 1", exact: true })).toBeVisible();
  expect(await undersizedTargets(page, "[role='dialog']"), "editor set sheet").toEqual([]);
  expect((await fieldFontSizes(page, "[role='dialog']")).filter((f) => f.size < 16)).toEqual([]);
});

test.describe("Spanish at 320 px", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("every target on entry, detail and editor, and in their sheets, is at least 44 x 44; inputs stay 16 px", async ({ page }) => {
    // A saved workout made in English (the log helpers are English), then read in Spanish through the language cookie.
    const w = await logWorkout(page, { label: "objetivos" });
    const editHref = (await page.goto(`/workouts/${w.id}?week=${w.week}`).then(() => page.getByRole("link", { name: "Edit workout" }).getAttribute("href")))!;
    await page.context().addCookies([{ name: "NEXT_LOCALE", value: "es", url: BASE_URL }]);

    await page.goto(`/workouts/${w.id}?week=${w.week}`);
    await expect(page.getByRole("link", { name: "Editar entrenamiento" })).toBeVisible();
    expect(await undersizedTargets(page, "main"), "detalle").toEqual([]);
    await expectNoHorizontalOverflow(page);

    await page.goto(editHref);
    await expect(page.getByRole("heading", { level: 1, name: "Editar entrenamiento" })).toBeVisible();
    expect(await undersizedTargets(page, "main"), "editor").toEqual([]);
    expect((await fieldFontSizes(page, "main")).filter((f) => f.size < 16), "editor fields under 16 px").toEqual([]);
    await setButton(page, 1, w.name, undefined, "es").click();
    await expect(page.getByRole("dialog", { name: "Serie 1", exact: true })).toBeVisible();
    expect(await undersizedTargets(page, "[role='dialog']"), "hoja de la serie en el editor").toEqual([]);
    await expectNoHorizontalOverflow(page);

    // Entry, same browser: the cookie keeps the language.
    await page.goto("/workouts/new");
    await expect(page.getByRole("heading", { level: 1, name: "Registrar entrenamiento" })).toBeVisible();
    await page.getByLabel("Gimnasio", { exact: true }).selectOption({ label: "SmartFit Hacienda" });
    await pickExercise(page, "press inclinado", "Press inclinado con barra");
    await fillSets(page, [["20", "10"], ["25", "8"], ["25", "8"]], "es");
    expect(await undersizedTargets(page, "main"), "registro").toEqual([]);
    expect((await fieldFontSizes(page, "main")).filter((f) => f.size < 16), "entry fields under 16 px").toEqual([]);
    await expectNoHorizontalOverflow(page);

    await setButton(page, 1, "Press inclinado con barra", undefined, "es").click();
    const sheet = page.getByRole("dialog", { name: "Serie 1", exact: true });
    await expect(sheet).toBeVisible();
    expect(await undersizedTargets(page, "[role='dialog']"), "hoja de la serie").toEqual([]);
    await sheet.getByRole("radiogroup", { name: "Unidad de esta serie" }).getByRole("radio", { name: "Libras" }).click();
    expect(await undersizedTargets(page, "[role='dialog']"), "hoja con cambio de unidad").toEqual([]);
    await expectNoHorizontalOverflow(page);
    await sheet.getByRole("button", { name: "Cancelar cambio de unidad" }).click();
    await sheet.getByRole("button", { name: "Listo", exact: true }).click();

    // The Spanish New exercise sheet, with the barbell fields shown.
    const custom = uniqueName("es");
    await page.getByRole("button", { name: "Añadir ejercicio" }).click();
    await page.getByRole("combobox", { name: "Nombre del ejercicio" }).last().fill(custom);
    await page.getByRole("option", { name: `Usar “${custom}”` }).click();
    const newSheet = page.getByRole("dialog", { name: "Nuevo ejercicio" });
    await expect(newSheet).toBeVisible();
    await newSheet.getByLabel("Grupo muscular", { exact: true }).selectOption({ label: "Pecho" });
    await newSheet.getByLabel("Equipo", { exact: true }).selectOption({ label: "Barra" });
    await newSheet.getByRole("radio", { name: /^Discos por lado/ }).check();
    expect(await undersizedTargets(page, "[role='dialog']"), "hoja Nuevo ejercicio").toEqual([]);
    expect((await fieldFontSizes(page, "[role='dialog']")).filter((f) => f.size < 16), "new exercise sheet fields").toEqual([]);
    await expectNoHorizontalOverflow(page);
  });

  test("a 50+ character exercise name, in Spanish, causes no horizontal overflow and no clipped name or sheet title", async ({ page }) => {
    // Names are limited to 80 characters; this is 50+ and under the limit.
    const base = "Press inclinado con mancuernas agarre neutro";
    const longName = uniqueName(base);
    expect(longName.length).toBeGreaterThan(50);
    expect(longName.length).toBeLessThan(79);

    // Save it in English first (the saved-workout helpers are English), so detail and editor exist.
    const w = await logWorkout(page, { label: base });
    await page.goto(`/workouts/${w.id}?week=${w.week}`);
    const editHref = (await page.getByRole("link", { name: "Edit workout" }).getAttribute("href"))!;
    expect(w.name.length).toBeGreaterThan(50);

    await page.context().addCookies([{ name: "NEXT_LOCALE", value: "es", url: BASE_URL }]);

    // Detail: the name is a heading and must wrap.
    await page.goto(`/workouts/${w.id}?week=${w.week}`);
    const heading = page.getByRole("heading", { level: 2, name: w.name });
    await expectNotClipped(page, heading);
    await expectNoHorizontalOverflow(page);
    await expectNotClipped(page, page.getByRole("heading", { level: 1 }));

    // Editor: the name field, the rows and the set sheet.
    await page.goto(editHref);
    await expect(page.getByRole("combobox", { name: "Nombre del ejercicio" })).toHaveValue(w.name);
    await expectNoHorizontalOverflow(page);
    await setButton(page, 1, w.name, undefined, "es").click();
    const sheet = page.getByRole("dialog", { name: "Serie 1", exact: true });
    await expect(sheet).toBeVisible();
    await expectNotClipped(page, sheet.locator("h2, [data-slot='title'], [id^='radix-']").first());
    await expectNotClipped(page, sheet.getByText("Serie 1", { exact: true }).first());
    // Wherever the sheet repeats the exercise name as text, it wraps instead of clipping.
    const nameInSheet = sheet.getByText(w.name);
    for (let i = 0; i < (await nameInSheet.count()); i++) await expectNotClipped(page, nameInSheet.nth(i));
    await expectNoHorizontalOverflow(page);
    await sheet.getByRole("radiogroup", { name: "Unidad de esta serie" }).getByRole("radio", { name: "Libras" }).click();
    await expectNoHorizontalOverflow(page);
    await sheet.getByRole("button", { name: "Cancelar cambio de unidad" }).click();
    await sheet.getByRole("button", { name: "Listo", exact: true }).click();
    await expect(sheet).toBeHidden();

    // Entry: a new custom exercise with the same long name, through the Spanish sheet.
    await page.goto("/workouts/new");
    await expect(page.getByRole("heading", { level: 1, name: "Registrar entrenamiento" })).toBeVisible();
    await page.getByLabel("Gimnasio", { exact: true }).selectOption({ label: "SmartFit Hacienda" });
    const entryName = `${longName} b`;
    await page.getByRole("combobox", { name: "Nombre del ejercicio" }).fill(entryName);
    await page.getByRole("option", { name: `Usar “${entryName}”` }).click();
    const newSheet = page.getByRole("dialog", { name: "Nuevo ejercicio" });
    await expect(newSheet).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNotClipped(page, newSheet.getByRole("heading", { name: "Nuevo ejercicio" }));
    await newSheet.getByLabel("Grupo muscular", { exact: true }).selectOption({ label: "Pecho" });
    await newSheet.getByLabel("Equipo", { exact: true }).selectOption({ label: "Barra" });
    await newSheet.getByRole("radio", { name: /^Discos por lado/ }).check();
    await newSheet.getByRole("button", { name: "Guardar ejercicio y usarlo" }).click();
    await expect(newSheet).toBeHidden();
    await fillSets(page, [["20", "10"], ["25", "8"]], "es");
    await expectNoHorizontalOverflow(page);

    await setButton(page, 1, entryName, undefined, "es").click();
    const entrySheet = page.getByRole("dialog", { name: "Serie 1", exact: true });
    await expect(entrySheet).toBeVisible();
    await expectNotClipped(page, entrySheet.getByText("Serie 1", { exact: true }).first());
    const nameInEntrySheet = entrySheet.getByText(entryName);
    for (let i = 0; i < (await nameInEntrySheet.count()); i++) await expectNotClipped(page, nameInEntrySheet.nth(i));
    await expectNoHorizontalOverflow(page);
  });
});
