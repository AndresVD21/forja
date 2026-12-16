"use client";
// Client Component: it owns the open/closed state of the sheet (and BottomSheet, LocaleSwitch and SignOutButton
// are themselves client-side).

import { UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { BottomSheet } from "@/components/bottom-sheet";
import { IconButton } from "@/components/icon-button";
import { LocaleSwitch } from "@/components/locale-switch";
import { SignOutButton } from "@/components/sign-out-button";

// Apple: keep the bar quiet. Language and Sign out are rarely used, so they sit behind one icon instead of
// crowding the header; the sheet below holds exactly what used to sit in the header, behaving as before.
export function AccountMenu() {
  const t = useTranslations("Header");
  const tLocale = useTranslations("Locale");
  const [open, setOpen] = useState(false);

  return (
    <>
      <IconButton label={t("account")} onClick={() => setOpen(true)}>
        <UserRound aria-hidden />
      </IconButton>
      <BottomSheet open={open} onOpenChange={setOpen} title={t("accountTitle")}>
        <div className="flex flex-col gap-4 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <span className="text-item-title">{tLocale("groupLabel")}</span>
            <LocaleSwitch />
          </div>
          <SignOutButton />
        </div>
      </BottomSheet>
    </>
  );
}
