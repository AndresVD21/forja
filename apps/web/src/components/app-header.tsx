import Link from "next/link";
import { AccountMenu } from "@/components/account-menu";
import { BrandLogo } from "@/components/brand-logo";

// Logo + "Forja" is one link home (its text names the destination, so the logo itself is
// decorative). Language and Sign out live behind the account icon because Settings is not designed yet (decision 0005).
// The wordmark is the one place Geist is used: the brand moment (the rest of the UI is the system font).
//
// The header is a container so it can wrap by its width in rem. At 200% text a rem is 32 px, so the 14rem
// threshold is crossed on a 360 px phone and the icon drops below the link instead of widening the page.
// A viewport media query cannot see text zoom.
export function AppHeader() {
  return (
    <header className="@container py-4">
      <div className="flex items-center justify-between gap-x-2 gap-y-1 @max-[14rem]:flex-wrap">
        <Link href="/" className="flex min-h-11 items-center gap-3 rounded-xl">
          <BrandLogo size="sm" />
          <span className="font-[family-name:var(--font-geist-sans)] text-xl font-semibold text-ink">Forja</span>
        </Link>
        <AccountMenu />
      </div>
    </header>
  );
}
