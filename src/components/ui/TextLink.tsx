import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * A link that stands on its own: the end of a section heading, the foot of a
 * paragraph. The line under it draws in from the reading edge, which is the
 * whole of its response. Forty-four pixels tall, because most of the people
 * using it are pointing with a thumb.
 */
const base =
  "group/link inline-flex min-h-11 items-center text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold";

const line =
  "bg-[linear-gradient(currentColor,currentColor)] bg-[length:100%_1px] bg-[position:0_100%] bg-no-repeat pb-0.5 transition-[background-size] duration-300 ease-out group-hover/link:bg-[length:0%_1px] rtl:bg-[position:100%_100%] motion-reduce:transition-none";

const tones = {
  dark: "text-primary hover:text-gold-deep",
  light: "text-gold hover:text-champagne",
};

export function TextLink({
  to,
  href,
  tone = "dark",
  className,
  children,
}: {
  /** A page of this site. */
  to?: string;
  /** Anywhere else: opens in a new tab. */
  href?: string;
  tone?: keyof typeof tones;
  className?: string;
  children: ReactNode;
}) {
  const classes = cn(base, tones[tone], className);
  if (to) {
    return (
      <Link to={to} className={classes}>
        <span className={line}>{children}</span>
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
      <span className={line}>{children}</span>
    </a>
  );
}
