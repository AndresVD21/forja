import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// shadcn/ui pattern: one function that maps "variant" props to a string of classes.
// Three looks, iOS style: filled with the accent (primary, the one place brand colour goes), accent-tinted fill
// (outline: the name is kept so callers do not change, but it has no edge and no grey: grey vanishes on grey cards) and plain accent text.
// min-h-11 = 44 px, the minimum touch target (CLAUDE.md rule 7).
// Exported so a <Link> can look like a button (navigation is a link, not a button).
export const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-base font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-ink min-h-12 py-2 hover:opacity-90",
        outline: "bg-tint text-accent min-h-12 py-2 hover:opacity-80",
        text: "text-accent hover:opacity-70",
      },
      fullWidth: { true: "w-full", false: "" },
    },
    defaultVariants: { variant: "primary", fullWidth: false },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({ variant, fullWidth, className, type = "button", ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, fullWidth }), className)} {...props} />
  );
}
