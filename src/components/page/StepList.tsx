import type { LucideIcon } from "lucide-react";

import { Reveal } from "@/components/ui/Reveal";
import { cn } from "@/lib/utils";

export type StepItem = { title: string; body: string; icon: LucideIcon };

/**
 * What happens, in order.
 *
 * A figure, a title and a sentence under a rule. The number is there because
 * the order is the information: it is said once, not in a medallion and again
 * in a "Step 01". Down the page on a phone with the figures in a column of
 * their own, across it from `lg`.
 *
 * An ordered list, so a screen reader announces "1 of 4" without being told.
 */
export function StepList({
  steps,
  tone = "dark",
}: {
  steps: StepItem[];
  /** light = for use on dark green backgrounds */
  tone?: "dark" | "light";
}) {
  const light = tone === "light";
  const columns =
    steps.length >= 5 ? "lg:grid-cols-5" : steps.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3";

  return (
    <Reveal>
      <ol className={cn("grid gap-x-8 gap-y-8", columns)}>
        {steps.map((step, i) => (
          <li
            key={step.title}
            className={cn(
              "grid grid-cols-[2.5rem_1fr] border-t pt-5 lg:block lg:pt-6",
              light ? "border-gold/35" : "border-gold/50",
            )}
          >
            <div className="lg:flex lg:items-start lg:justify-between">
              <span
                className={cn(
                  "nums block font-display text-[2rem] font-medium leading-none",
                  light ? "text-gold" : "text-gold-deep",
                )}
              >
                {i + 1}
              </span>
              <step.icon
                className={cn("hidden h-6 w-6 lg:block", light ? "text-gold/80" : "text-gold-deep")}
                strokeWidth={1.3}
                aria-hidden="true"
              />
            </div>
            <div className="lg:mt-6">
              <h3 className={cn("type-sub", light ? "text-ivory" : "text-primary")}>
                {step.title}
              </h3>
              <p
                className={cn(
                  "mt-2 text-[15px] leading-relaxed",
                  light ? "text-champagne/85" : "text-ink/80",
                )}
              >
                {step.body}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </Reveal>
  );
}
