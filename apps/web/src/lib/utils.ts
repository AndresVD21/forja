import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// shadcn/ui's helper: join class names, letting later Tailwind classes win over earlier ones.
// tailwind-merge does not know our font-size tokens (globals.css) and would take `text-meta` for a text colour,
// dropping it next to `text-muted`. Listing them makes it treat them as sizes.
const twMerge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: ["meta", "item-title", "section-title", "page-title", "large-title", "footnote"] }] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
