import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// Exported so a <Link> can share the look and the 44 px size. iOS: a quiet round control with a tinted fill, no edge.
export const iconButtonClasses =
  "inline-flex size-11 items-center justify-center rounded-full bg-fill text-ink hover:opacity-80 [&_svg]:size-5";

type IconButtonProps = Omit<ComponentProps<"button">, "aria-label"> & {
  // Required: an icon has no text, so screen readers need this (already translated by the caller).
  label: string;
};

// 44 x 44 px hit area whatever the icon size. Put an aria-hidden icon in children.
export function IconButton({ label, className, type = "button", children, ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(iconButtonClasses, className)}
      {...props}
    >
      {children}
    </button>
  );
}
