import { BadgeCheck, RefreshCcw, Scale } from "lucide-react";

const ITEMS = [
  { Icon: BadgeCheck, label: "Hallmarked" },
  { Icon: Scale, label: "Weighed on video before dispatch" },
  { Icon: RefreshCcw, label: "Lifetime buy-back" },
];

/** Three promises the shop already makes, beside the place they matter most. */
export function Assurances({ className }: { className?: string }) {
  return (
    <ul className={className}>
      {ITEMS.map(({ Icon, label }) => (
        <li key={label} className="flex items-center gap-2 text-xs text-warmgrey">
          <Icon className="h-4 w-4 shrink-0 text-gold-deep" strokeWidth={1.5} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}
