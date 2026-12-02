import type { SetType } from "@forja/core";
import { cn } from "@/lib/utils";

const tone: Record<SetType, string> = {
  normal: "border-field bg-surface text-ink",
  warm_up: "border-warmup-line bg-warmup text-warmup-ink",
  failure: "border-failure-line bg-failure text-failure-ink",
};

type Props = {
  number: number;
  setType: SetType;
  /** The letter for the type ("W", "C", "F"); null for Normal. Already translated by the caller. */
  marker: string | null;
  className?: string;
};

/**
 * The set number with its type marker (decision 0013). The number never goes away; Warm-up and Failure add a
 * letter and a colour. Colour is only reinforcement: the letter is text, and the full type is given to screen
 * readers by the parent (the button's name, or the table cell's hidden text), so the marker itself is hidden.
 * No hooks, so it works in Server and Client Components alike.
 */
export function SetNumberMark({ number, setType, marker, className }: Props) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-xl border px-2 text-base font-semibold tabular-nums",
        tone[setType],
        className,
      )}
    >
      {number}
      {marker && <span className="text-meta font-bold">{marker}</span>}
    </span>
  );
}
