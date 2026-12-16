"use client";
// Client Component: it owns the open/closed state of the sheet (and BottomSheet, LocaleSwitch and SignOutButton
// are themselves client-side).

import { UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { IconButton } from "@/components/icon-button";
import { LocaleSwitch } from "@/components/locale-switch";
import { SignOutButton } from "@/components/sign-out-button";
import { Button } from "@/components/ui/button";

// Apple: keep the bar quiet. Language and Sign out are rarely used, so they sit behind one icon instead of
// crowding the header; the sheet below holds exactly what used to sit in the header, behaving as before.
export function AccountMenu() {
  const t = useTranslations("Header");
  const tLocale = useTranslations("Locale");
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);

  return (
    <>
      <IconButton ref={opener} label={t("account")} onClick={() => setOpen(true)}>
        <UserRound aria-hidden />
      </IconButton>
      {/* Apple: a sheet always has a visible way out besides swiping; Done matches the set-details sheet. */}
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title={t("accountTitle")}
        // The opener is a plain button, not a Dialog.Trigger, so Radix does not know where to return focus.
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener.current?.focus();
        }}
        headerAction={
          <Button variant="text" onClick={() => setOpen(false)} className="px-2">
            {t("done")}
          </Button>
        }
      >
        <div className="flex flex-col gap-4 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {/* aria-hidden: the switch below already announces "Language" as its group name. */}
            <span aria-hidden className="text-item-title">{tLocale("groupLabel")}</span>
            <LocaleSwitch />
          </div>
          <SignOutButton />
        </div>
      </BottomSheet>
    </>
  );
}
