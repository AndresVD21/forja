"use client";
// Client Component because it is interactive: Radix ToggleGroup tracks the selection and gives arrow-key
// navigation. The parent owns the value: this component only reports changes.
// Look (decision 0016): a tinted track with a lighter thumb under the selected segment, like iOS. The thumb alone is
// only ~1.2:1 against the track in light mode, so the selected segment also gets a 2 px accent ring and a
// heavier label: two cues that do not depend on telling two greys apart.

import { ToggleGroup } from "radix-ui";
import { cn } from "@/lib/utils";

type Option<T extends string> = {
  value: T;
  // What is drawn ("kg", "EN").
  text: string;
  // What a screen reader says when the visible text is not enough ("English").
  label?: string;
};

type SegmentedControlProps<T extends string> = {
  // Accessible name of the whole group ("Language").
  label: string;
  options: readonly Option<T>[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
  /** Greys out and blocks every segment (e.g. while a save is pending). */
  disabled?: boolean;
};

export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onValueChange,
  className,
  disabled,
}: SegmentedControlProps<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      disabled={disabled}
      value={value}
      // Radix sends "" when the selected item is tapped again; a segmented control must always
      // have one choice, so we ignore that.
      onValueChange={(next) => next && onValueChange(next as T)}
      className={cn("inline-flex rounded-xl bg-fill p-0.5", className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          aria-label={option.label}
          className="min-h-11 min-w-11 rounded-[10px] px-3 text-base font-medium text-ink disabled:opacity-60 data-[state=on]:bg-thumb data-[state=on]:font-semibold data-[state=on]:shadow-sm data-[state=on]:ring-2 data-[state=on]:ring-inset data-[state=on]:ring-accent"
        >
          {option.text}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
