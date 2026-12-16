import { expect, test, type Page } from "@playwright/test";
import { BASE_URL } from "../support/env";
import { openAccountSheet } from "../support/account";
import { openEntry } from "../support/entry";
import { pickExercise } from "../support/helpers";
import { logWorkout } from "../support/saved";

// People who raise their browser's text size make every rem bigger while the viewport stays the same. Tailwind v4
// sizes are in rem, so setting the root font size to 200% is the same situation. The style tag lives in the
// current document, so it is added again after each full navigation.
const TEXT_200 = "html{font-size:200%}";
const MIN_TARGET = 44;

type Lang = "en" | "es";
const WORDS = {
  en: { radios: ["English", "Español"], signOut: "Sign out", account: "Account and language", days: "Days of the week", exercise: ["incline barbell", "Incline Barbell Press"] },
  es: { radios: ["English", "Español"], signOut: "Cerrar sesión", account: "Cuenta e idioma", days: "Días de la semana", exercise: ["press inclinado", "Press inclinado con barra"] },
} as const;

async function zoom(page: Page) {
  await page.addStyleTag({ content: TEXT_200 });
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe("32px");
}

async function setLanguage(page: Page, lang: Lang) {
  await page.context().addCookies([{ name: "NEXT_LOCALE", value: lang, url: BASE_URL }]);
}

/** Page width must equal the viewport width: nothing pushes the document sideways. */
async function expectNoHorizontalOverflow(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, `scrollWidth ${scroll} vs clientWidth ${client}`).toBeLessThanOrEqual(client);
}

/** Fully inside the viewport horizontally, and at least 44 px both ways. */
async function expectReachable(page: Page, target: ReturnType<Page["locator"]>, what: string) {
  await expect(target, what).toBeVisible();
  const box = (await target.boundingBox())!;
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  expect(box.x, `${what} left edge`).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `${what} right edge (${box.x + box.width}) within ${width}`).toBeLessThanOrEqual(width);
  expect(box.width, `${what} width`).toBeGreaterThanOrEqual(MIN_TARGET);
  expect(box.height, `${what} height`).toBeGreaterThanOrEqual(MIN_TARGET);
}

/** Header at 200%: the logo link and the account button are reachable; the sheet it opens holds the language
 * radios and Sign out, also reachable, with nothing pushing the page sideways. Closed again with Escape. */
async function expectHeaderControls(page: Page, lang: Lang) {
  const header = page.getByRole("banner");
  await expectReachable(page, header.getByRole("link", { name: "Forja" }), "logo link");
  await expectReachable(page, header.getByRole("button", { name: WORDS[lang].account, exact: true }), "account button");

  const sheet = await openAccountSheet(page, lang);
  await expectNoHorizontalOverflow(page);
  for (const name of WORDS[lang].radios) {
    await expectReachable(page, sheet.getByRole("radio", { name, exact: true }), `language radio ${name}`);
  }
  await expectReachable(page, sheet.getByRole("button", { name: WORDS[lang].signOut, exact: true }), "Sign out");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
}

/** The seven days of the strip. Future days are not buttons (nothing can be logged yet), so each list item's
 * single child is measured: a button for past days and today, a plain box for the rest. */
function dayTargets(page: Page, lang: Lang) {
  return page.getByRole("list", { name: WORDS[lang].days }).locator("> li > *");
}

async function expectSevenDaysReachable(page: Page, lang: Lang) {
  const days = dayTargets(page, lang);
  await expect(days).toHaveCount(7);
  for (let i = 0; i < 7; i++) await expectReachable(page, days.nth(i), `day ${i + 1}`);
}

for (const lang of ["en", "es"] as const) {
  test.describe(`200% text, ${lang}`, () => {
    test.use({ viewport: { width: 360, height: 800 } });

    test(`home: no horizontal overflow, header and seven days reachable (${lang})`, async ({ page }) => {
      await openEntry(page, "SmartFit Valle del Lili", lang);
      await setLanguage(page, lang);
      await page.goto("/");
      await zoom(page);
      await expectNoHorizontalOverflow(page);
      await expectHeaderControls(page, lang);
      await expectSevenDaysReachable(page, lang);
    });

    test(`entry with an exercise: no horizontal overflow (${lang})`, async ({ page }) => {
      await openEntry(page, "SmartFit Valle del Lili", lang);
      await setLanguage(page, lang);
      await page.goto("/workouts/new");
      const [typed, name] = WORDS[lang].exercise;
      await pickExercise(page, typed, name);
      // The exercise card (with its kg/lb choice) is on screen before the text grows.
      await expect(page.getByRole("button", { name: new RegExp(`^(Set|Serie) 1, ${name}`) })).toBeVisible();
      await zoom(page);
      await expectNoHorizontalOverflow(page);
      await expectHeaderControls(page, lang);
    });

    test(`saved workout detail: no horizontal overflow (${lang})`, async ({ page }) => {
      const w = await logWorkout(page, { label: "zoom" }); // English form; the language is switched afterwards
      await setLanguage(page, lang);
      await page.goto(`/workouts/${w.id}?week=${w.week}`);
      await expect(page.getByRole("heading", { level: 2, name: w.name })).toBeVisible();
      await zoom(page);
      await expectNoHorizontalOverflow(page);
      await expectHeaderControls(page, lang);
    });

    // Review fix: at 200% the fixed 3-column table left Weight ~0 px wide and overlapping Reps.
    test(`saved workout detail: exercise tables keep Weight readable and inside the card (${lang})`, async ({ page }) => {
      const w = await logWorkout(page, { label: "zoom-table" });
      await setLanguage(page, lang);
      await page.goto(`/workouts/${w.id}?week=${w.week}`);
      await expect(page.getByRole("heading", { level: 2, name: w.name })).toBeVisible();
      await zoom(page);
      const cards = page.locator("section[aria-labelledby^='exercise-']");
      const count = await cards.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        const card = cards.nth(i);
        const row = card.locator("tbody tr").first();
        const cardBox = (await card.boundingBox())!;
        const tableBox = (await card.locator("table").boundingBox())!;
        const weight = (await row.locator("td").nth(1).boundingBox())!;
        const reps = (await row.locator("td").nth(2).boundingBox())!;
        const what = `card ${i + 1}`;
        expect(weight.width, `${what} weight width`).toBeGreaterThan(48); // 3rem at 16px
        expect(weight.x + weight.width, `${what} weight right ${weight.x + weight.width} vs reps left ${reps.x}`).toBeLessThanOrEqual(reps.x + 0.5);
        expect(tableBox.x + tableBox.width, `${what} table right edge`).toBeLessThanOrEqual(cardBox.x + cardBox.width + 0.5);
      }
    });
  });
}

test.describe("control: 100% text on the narrowest phone", () => {
  test.use({ viewport: { width: 320, height: 700 } });

  test("Spanish, 320 px: no overflow and the week stays one row of seven", async ({ page }) => {
    await openEntry(page, "SmartFit Valle del Lili", "es");
    await setLanguage(page, "es");
    await page.goto("/");
    await expect(page.getByRole("list", { name: WORDS.es.days })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    const days = dayTargets(page, "es");
    await expect(days).toHaveCount(7);
    const tops: number[] = [];
    for (let i = 0; i < 7; i++) tops.push((await days.nth(i).boundingBox())!.y);
    expect(Math.max(...tops) - Math.min(...tops), `tops ${tops.join(", ")}`).toBeLessThanOrEqual(2);

    await page.goto("/workouts/new");
    await expect(page.getByRole("combobox", { name: /^Nombre del ejercicio$/ })).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
