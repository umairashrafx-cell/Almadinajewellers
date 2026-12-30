import { Fragment } from "react";
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

const STEPS = ["Cart", "Details", "WhatsApp"];

/**
 * Where the customer is between the cart and the shop's WhatsApp.
 *
 * It stands in for a breadcrumb on these pages, so the cart stays a link
 * while there is still a cart to go back to.
 */
export function OrderSteps({ at }: { at: 1 | 2 | 3 }) {
  return (
    <ol aria-label="Order steps" className="flex items-center gap-2.5 text-sm sm:gap-4">
      {STEPS.map((label, i) => {
        const step = i + 1;
        const done = step < at;
        const current = step === at;
        return (
          <Fragment key={label}>
            {i > 0 ? (
              <li
                role="presentation"
                className={cn("h-px w-6 sm:w-14", step <= at ? "bg-primary" : "bg-gold/50")}
              />
            ) : null}
            <li
              aria-current={current ? "step" : undefined}
              className={cn(
                "flex items-center gap-2",
                current ? "font-semibold text-primary" : "text-warmgrey",
              )}
            >
              <span
                className={cn(
                  "nums grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                  done || current
                    ? "border-primary bg-primary text-ivory"
                    : "border-gold/60 text-warmgrey",
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden /> : step}
              </span>
              {step === 1 && at === 2 ? (
                <Link to="/cart" className="underline-offset-4 hover:text-primary hover:underline">
                  {label}
                </Link>
              ) : (
                label
              )}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
