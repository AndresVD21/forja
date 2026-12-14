import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { LocaleSwitch } from "@/components/locale-switch";
import { SignOutButton } from "@/components/sign-out-button";

// Logo + "Forja" is one link home (its text names the destination, so the logo itself is
// decorative). The language switch and Sign out live here because Settings is not designed yet (decision 0005).
//
// The header is a container so it can wrap by its width in rem. At 200% text a rem is 32 px, so the 14rem
// threshold is crossed on a 360 px phone (about 10 rem of room) and the controls drop below the link instead of
// widening the page; at 100% text the narrowest phone has 18 rem and the layout is exactly as before. A viewport
// media query cannot see text zoom.
export function AppHeader() {
  return (
    <header className="@container py-4">
      <div className="flex items-center justify-between gap-x-2 gap-y-1 @max-[14rem]:flex-wrap">
        <Link href="/" className="flex min-h-11 items-center gap-3 rounded-xl">
          <BrandLogo size="sm" />
          <span className="text-xl font-semibold text-ink">Forja</span>
        </Link>
        <div className="flex items-center gap-1 @max-[14rem]:flex-wrap">
          <SignOutButton />
          <LocaleSwitch />
        </div>
      </div>
    </header>
  );
}
