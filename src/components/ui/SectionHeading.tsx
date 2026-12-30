import type { ReactNode } from "react";

import { useReveal } from "@/hooks/use-reveal";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  description?: ReactNode;
  align?: "left" | "center";
  tone?: "dark" | "light"; // light = for use on dark green backgrounds
  /** What sits at the row's end on a wide screen: a link, a figure, arrows. */
  aside?: ReactNode;
  className?: string;
};

/**
 * A section's heading: the title, a sentence under it, and room at the end of
 * the row for the one thing that goes with it.
 *
 * On the reading edge by default. Every section used to open with a tracked
 * label, an ornament and a centred title, so the eye went to the middle of the
 * page for the words and back to the edge for what they were about.
 *
 * The scroll reveal lives here rather than at the call sites, so a section
 * leads with its heading without twenty callers having to wrap it.
 */
export function SectionHeading({
  title,
  description,
  align = "left",
  tone = "dark",
  aside,
  className,
}: Props) {
  const { ref, shown } = useReveal<HTMLDivElement>();
  const light = tone === "light";

  return (
    <div
      ref={ref}
      className={cn(
        "reveal",
        shown && "reveal-in",
        align === "center" && "mx-auto max-w-2xl text-center",
        aside && "flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between sm:gap-10",
        className,
      )}
    >
      <div className="max-w-2xl">
        <h2 className={cn("type-heading", light ? "text-ivory" : "text-primary")}>{title}</h2>
        {description && (
          <p
            className={cn(
              "mt-4 text-base leading-relaxed",
              align === "center" ? "mx-auto max-w-xl" : "max-w-[60ch]",
              light ? "text-champagne/85" : "text-ink/75",
            )}
          >
            {description}
          </p>
        )}
      </div>
      {aside ? <div className="shrink-0">{aside}</div> : null}
    </div>
  );
}
