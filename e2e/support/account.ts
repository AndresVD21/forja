// Helpers for the account sheet in the header: the one icon button that holds the in-app language switch and
// Sign out. The sign-in and sign-up pages keep their own language radios and do not use these.
import { expect, type Page } from "@playwright/test";

const WORDS = {
  en: { button: "Account and language", title: "Account", signOut: "Sign out" },
  es: { button: "Cuenta e idioma", title: "Cuenta", signOut: "Cerrar sesión" },
} as const;

/** Taps the header's account button and returns the sheet (dialog) once it is open. */
export async function openAccountSheet(page: Page, lang: "en" | "es" = "en") {
  await page.getByRole("banner").getByRole("button", { name: WORDS[lang].button, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: WORDS[lang].title, exact: true });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** Opens the account sheet and taps Sign out. */
export async function signOut(page: Page, lang: "en" | "es" = "en") {
  const sheet = await openAccountSheet(page, lang);
  await sheet.getByRole("button", { name: WORDS[lang].signOut, exact: true }).click();
}
