import { cn } from "@/lib/utils";

/**
 * On or off, for a setting that is not a choice between several. Settings
 * uses it inside its cards, and Mera hisaab's sign-in form for the
 * fingerprint lock.
 */
export function Switch({
  label,
  detail,
  on,
  disabled,
  onChange,
}: {
  label: string;
  detail: string;
  on: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="px-2.5 py-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={disabled}
        onClick={() => onChange(!on)}
        className="flex min-h-14 w-full items-center gap-3.5 rounded-xl px-2.5 py-3 text-start transition-colors active:bg-champagne/40 disabled:opacity-60"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-ink">{label}</span>
          <span className="mt-0.5 block text-xs leading-relaxed text-warmgrey">{detail}</span>
        </span>

        <span
          aria-hidden
          className={cn(
            "relative h-7 w-12 shrink-0 rounded-full border transition-colors",
            on ? "border-gold bg-gold" : "border-warmgrey/40 bg-warmgrey/15",
          )}
        >
          <span
            className={cn(
              "switch-thumb absolute top-0.5 start-0.5 h-[22px] w-[22px] rounded-full transition-transform",
              on && "translate-x-5 rtl:-translate-x-5",
            )}
          />
        </span>
      </button>
    </div>
  );
}
