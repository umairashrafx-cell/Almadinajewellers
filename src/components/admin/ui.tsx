import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { Check, Loader2, Phone, Trash2 } from "lucide-react";

import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { cn } from "@/lib/utils";

/**
 * Shared furniture for the admin screens.
 *
 * Optional props are written `?: T | undefined` rather than `?: T` because the
 * project sets exactOptionalPropertyTypes and every caller here passes a value
 * that may legitimately be undefined.
 */

/* ------------------------------------------------------------------ *
 * Accents
 * ------------------------------------------------------------------ */

/**
 * The enquiry kinds, each with its own colour.
 *
 * Staff read this list under counter pressure, and a bridal booking is worth a
 * hundred times a rate question. Colour lets that difference register before
 * the label is read.
 */
export type Tone =
  "bridal" | "product" | "contact" | "callback" | "settled" | "gold" | "silver" | "neutral";

/**
 * Four ways to wear one colour.
 *
 *   chip    the tinted pill, and the square an icon sits in
 *   solid   the same colour filled, for an icon that has to be found first
 *   bar     a plain block of it: the edge of a tile, a dot
 *   wash    a pale sheet of it across a card, which is the tone the owner
 *           asked for -- a back office of white rectangles says nothing
 *           about what is on them until every label has been read
 */
const TONES: Record<Tone, { chip: string; solid: string; bar: string; dot: string; wash: string }> =
  {
    bridal: {
      chip: "bg-bridal-tint text-bridal",
      solid: "bg-bridal text-ivory",
      bar: "bg-bridal",
      dot: "bg-bridal",
      wash: "from-bridal-tint",
    },
    product: {
      chip: "bg-piece-tint text-piece",
      solid: "bg-piece text-ivory",
      bar: "bg-piece",
      dot: "bg-piece",
      wash: "from-piece-tint",
    },
    contact: {
      chip: "bg-enquiry-tint text-enquiry",
      solid: "bg-enquiry text-ivory",
      bar: "bg-enquiry",
      dot: "bg-enquiry",
      wash: "from-enquiry-tint",
    },
    callback: {
      chip: "bg-callback-tint text-callback",
      solid: "bg-callback text-ivory",
      bar: "bg-callback",
      dot: "bg-callback",
      wash: "from-callback-tint",
    },
    settled: {
      chip: "bg-settled-tint text-settled",
      solid: "bg-settled text-ivory",
      bar: "bg-settled",
      dot: "bg-settled",
      wash: "from-settled-tint",
    },
    /* Sona and chandi, for the weights the shop is holding. Gold is the
       brand's own; silver had no colour at all until this. */
    gold: {
      chip: "bg-gold/18 text-gold-deep",
      solid: "bg-gold-deep text-ivory",
      bar: "bg-gold",
      dot: "bg-gold",
      wash: "from-gold/15",
    },
    silver: {
      chip: "bg-silver-tint text-silver",
      solid: "bg-silver text-ivory",
      bar: "bg-silver",
      dot: "bg-silver",
      wash: "from-silver-tint",
    },
    neutral: {
      chip: "bg-muted text-warmgrey",
      solid: "bg-warmgrey text-ivory",
      bar: "bg-warmgrey/40",
      dot: "bg-warmgrey",
      wash: "from-champagne/40",
    },
  };

const ENQUIRY_TONES: readonly string[] = ["bridal", "product", "contact", "callback"];

/** Maps an enquiry's stored type onto its colour, defaulting to neutral. */
export function toneFor(type: string): Tone {
  return ENQUIRY_TONES.includes(type) ? (type as Tone) : "neutral";
}

export function Chip({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone | undefined;
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider",
        TONES[tone].chip,
        className,
      )}
    >
      {children}
    </span>
  );
}

export const toneBar = (tone: Tone) => TONES[tone].bar;
export const toneDot = (tone: Tone) => TONES[tone].dot;

/* ------------------------------------------------------------------ *
 * Surfaces
 * ------------------------------------------------------------------ */

/**
 * A card in the back office.
 *
 * The look lives in `admin-card` in styles.css, with the reasoning for why
 * these corners are soft when the storefront's are square.
 */
export function Card({
  className,
  children,
}: {
  className?: string | undefined;
  children: ReactNode;
}) {
  return <div className={cn("admin-card", className)}>{children}</div>;
}

/**
 * A headline number with its own colour, for the top of a screen.
 *
 * `valueClassName` exists because not every headline is a count. Most of these
 * cards hold one — "12 enquiries" — and 4xl is right for those. A rupee total
 * is four or five times as wide and wraps mid-figure in a three-up grid, which
 * on the Customers tab put "Rs." on one line and "78,000" on the next. Money
 * cards pass a smaller size rather than every card shrinking to suit them.
 */
export function StatCard({
  label,
  value,
  hint,
  tone = "neutral",
  icon: Icon,
  valueClassName,
}: {
  label: string;
  value: string | number;
  hint?: string | undefined;
  tone?: Tone | undefined;
  icon?: ComponentType<{ className?: string }> | undefined;
  valueClassName?: string | undefined;
}) {
  return (
    /*
      The wash runs from the tone at the top left into nothing before the
      middle of the card, so the figure itself is always on white and keeps
      every bit of its contrast. The edge along the top is the same colour at
      full strength -- that is the part that is read across a room.
    */
    <div
      className={cn(
        "admin-tile relative overflow-hidden bg-gradient-to-br to-55% p-5",
        TONES[tone].wash,
      )}
    >
      <span aria-hidden="true" className={cn("admin-tile-edge", TONES[tone].bar)} />
      {/*
        Label first, with the kind's colour beside it rather than painted in a
        bar across the top of the card.

        The bar was there so a bridal booking could be told from a rate
        question before either word was read, and that job still has to be
        done -- it is done by the tinted square the icon sits in. A card with
        no icon keeps a dot, which is the same signal at the same place in the
        reading order and costs the layout nothing.
      */}
      <div className="flex items-center gap-2.5">
        {Icon ? (
          <span
            className={cn(
              "grid h-8 w-8 shrink-0 place-items-center rounded-[10px] shadow-sm",
              /* Filled rather than tinted: on a card that now carries a wash
                 of the same colour, a tinted square disappears into it. */
              TONES[tone].solid,
            )}
          >
            <Icon className="h-4 w-4" />
          </span>
        ) : (
          /*
            No icon, but the same eight pixels of height.

            Four cards across a row have to put their numbers on one line, and
            they will not if three of them are pushed down by an icon square
            the fourth does not have. The dot inside is the tone, and a
            neutral tone has nothing to say, so it draws nothing at all --
            still inside a box of the same height.
          */
          <span className="grid h-8 w-8 shrink-0 place-items-center" aria-hidden="true">
            {tone === "neutral" ? null : (
              <span className={cn("h-2 w-2 rounded-full", TONES[tone].bar)} />
            )}
          </span>
        )}
        <p className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">{label}</p>
      </div>

      <p className={cn("nums mt-4 font-display text-4xl font-light text-primary", valueClassName)}>
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-xs leading-relaxed text-warmgrey">{hint}</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Feedback
 * ------------------------------------------------------------------ */

export function FieldError({ message }: { message?: string | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 text-xs font-medium text-destructive">
      {message}
    </p>
  );
}

const BANNER_TONES = {
  ok: "border-settled/30 bg-settled-tint text-settled",
  // Nothing has gone wrong; something needs deciding before saving.
  caution: "border-caution/35 bg-caution-tint text-caution",
  info: "border-gold/30 bg-champagne/25 text-ink",
  error: "border-destructive/30 bg-destructive/5 text-destructive",
} as const;

export function Banner({
  tone,
  className,
  children,
}: {
  tone: keyof typeof BANNER_TONES;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <p
      // Only an error interrupts; the rest are read when the eye reaches them.
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-[12px] border px-4 py-3 text-sm font-medium leading-relaxed",
        BANNER_TONES[tone],
        className,
      )}
    >
      {children}
    </p>
  );
}

export function PageHeading({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string | undefined;
  children?: ReactNode | undefined;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[1.75rem] leading-tight font-light tracking-wide text-primary sm:text-3xl">
          {title}
        </h1>
        {/* A short gold rule under the title, fading out: the house ornament
            the storefront uses on its section headings, which the back office
            had no version of. */}
        <span
          aria-hidden="true"
          className="mt-2 block h-px w-24 bg-gradient-to-r from-gold to-transparent"
        />
        {hint ? (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-warmgrey">{hint}</p>
        ) : null}
      </div>
      {/*
        The screen's action, where it has one. The wrapper takes the width on
        a phone — it wrapped onto its own line anyway — but what fills it is
        the caller's business: "Add product" should take the line, "Back"
        should not.
      */}
      {children ? <div className="w-full sm:w-auto">{children}</div> : null}
    </div>
  );
}

/**
 * The native select, styled to match Input.
 *
 * Same two heights Input and Button carry: a thumb-sized 44px on a phone,
 * dropping to the denser 36px from md up where there is a mouse. It used to be
 * 36px everywhere, which is the one size a thumb misses.
 */
export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <select
    {...props}
    className={cn(
      "h-11 w-full rounded-[10px] border border-input bg-card px-3 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:h-9 md:text-sm",
      className,
    )}
  />
);

/* ------------------------------------------------------------------ *
 * Actions on a row
 * ------------------------------------------------------------------ *
 *
 * The four list screens — enquiries, orders, custom orders and visits — each
 * carry the same three controls on every card: ring them, WhatsApp them, move
 * them along a status. They were written out four times, which is how three of
 * them ended up at 36px while the buttons beside them were 44. One definition
 * each, so the next change lands on all four.
 */

/** The size every tappable thing on these screens is at least. */
const TAP = "min-h-11 md:min-h-9";

export function PhoneLink({ phone }: { phone: string }) {
  return (
    <a
      href={`tel:${phone.replace(/\s/g, "")}`}
      className={cn(
        "nums inline-flex items-center gap-2 rounded-lg border border-gold/30 px-3 py-2 text-sm text-ink transition-colors hover:border-gold hover:text-primary",
        TAP,
      )}
    >
      <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
      {phone}
    </a>
  );
}

/** Renders nothing when the number is not one WhatsApp can be reached on. */
export function WhatsAppLink({ digits }: { digits: string | null }) {
  if (!digits) return null;
  return (
    <a
      href={`https://wa.me/${digits}`}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-2 rounded-lg bg-settled px-3 py-2 text-sm font-medium text-ivory transition-opacity hover:opacity-90",
        TAP,
      )}
    >
      <WhatsAppIcon className="h-4 w-4 shrink-0" />
      WhatsApp
    </a>
  );
}

/**
 * The status dropdown on a card, with its label shown rather than hidden.
 *
 * It used to be a bare select with an `sr-only` label, which reads as a box of
 * unexplained words to anyone who has not used the screen before. The word in
 * front of it costs one line and answers the question.
 */
export function StatusSelect<T extends string>({
  id,
  label = "Status",
  value,
  options,
  busy,
  onChange,
}: {
  id: string;
  label?: string | undefined;
  value: T;
  options: readonly { key: T; label: string }[];
  busy: boolean;
  onChange: (next: T) => void;
}) {
  return (
    <span className="ml-auto inline-flex items-center gap-2">
      {busy ? <Loader2 className="h-4 w-4 animate-spin text-warmgrey" aria-hidden="true" /> : null}
      <label className="text-xs font-medium text-warmgrey" htmlFor={id}>
        {label}
      </label>
      <Select
        id={id}
        value={value}
        disabled={busy}
        onChange={(e) => onChange(e.target.value as T)}
        className="w-auto"
      >
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </Select>
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Filters
 * ------------------------------------------------------------------ */

export type FilterOption<K extends string> = {
  key: K;
  label: string;
  count: number;
  /** A colour dot, where the filter stands for a kind rather than a state. */
  tone?: Tone | undefined;
};

/**
 * The pill row every list screen opens with.
 *
 * Wrapping rather than scrolling sideways: a pill that has scrolled off the
 * edge is a pill nobody knows is there, and the count on each one is half the
 * reason to look. Big enough to hit with a thumb, which the 36px version was
 * not.
 */
export function FilterPills<K extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly FilterOption<K>[];
  value: K;
  onChange: (next: K) => void;
  label: string;
}) {
  return (
    <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((option) => {
        const active = value === option.key;
        return (
          <button
            key={option.key}
            type="button"
            onClick={() => onChange(option.key)}
            aria-pressed={active}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
              TAP,
              active
                ? "border-primary bg-primary text-ivory"
                : "border-gold/30 bg-card text-warmgrey hover:border-gold hover:text-primary",
            )}
          >
            {option.tone ? (
              <span
                className={cn("h-2 w-2 rounded-full", active ? "bg-gold" : TONES[option.tone].bar)}
                aria-hidden="true"
              />
            ) : null}
            {option.label}
            <span className={cn("nums text-xs", active ? "text-champagne" : "text-warmgrey/70")}>
              {option.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Empty states
 * ------------------------------------------------------------------ */

/**
 * What an empty list says.
 *
 * Always two things: that it is empty, and what would put something in it.
 * "Nothing here" on its own leaves somebody wondering whether the screen is
 * broken or the shop has simply had a quiet morning.
 */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon?: ComponentType<{ className?: string; strokeWidth?: number }> | undefined;
  title: string;
  children: ReactNode;
  action?: ReactNode | undefined;
}) {
  return (
    <Card className="px-6 py-14 text-center">
      {Icon ? (
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-champagne/40 text-gold-deep">
          <Icon className="h-6 w-6" strokeWidth={1.5} />
        </span>
      ) : null}
      <p className={cn("font-display text-2xl font-light text-primary", Icon && "mt-6")}>{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-warmgrey">{children}</p>
      {action ? <div className="mt-6 flex justify-center">{action}</div> : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * Destructive actions
 * ------------------------------------------------------------------ */

/**
 * Delete, asked twice, in the page rather than in a browser dialog.
 *
 * The panel had both: the product form asked inline, everything else used
 * window.confirm. A native dialog on a phone is a grey box that interrupts,
 * and on an installed admin app it does not always look like it belongs to the
 * page it is about. Asking in place keeps the row the question is about on
 * screen while it is answered, and it is one behaviour instead of two.
 *
 * The confirming state unwinds itself after a few seconds, so a shop phone put
 * down mid-thought does not come back to a primed delete button.
 */
export function ConfirmButton({
  label = "Delete",
  question = "Delete for good?",
  confirmLabel = "Yes, delete",
  busy,
  disabled,
  title,
  onConfirm,
  className,
}: {
  label?: string | undefined;
  question?: string | undefined;
  confirmLabel?: string | undefined;
  busy?: boolean | undefined;
  disabled?: boolean | undefined;
  title?: string | undefined;
  onConfirm: () => void;
  className?: string | undefined;
}) {
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!asking) return;
    const timer = window.setTimeout(() => setAsking(false), 6000);
    return () => window.clearTimeout(timer);
  }, [asking]);

  if (!asking) {
    return (
      <button
        type="button"
        disabled={busy || disabled}
        title={title}
        onClick={() => setAsking(true)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border border-destructive/30 px-3 text-sm text-destructive transition-colors hover:bg-destructive/5 disabled:cursor-not-allowed disabled:opacity-40",
          TAP,
          className,
        )}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        )}
        {label}
      </button>
    );
  }

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      <span className="text-sm font-medium text-destructive">{question}</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg bg-destructive px-3 text-sm font-medium text-destructive-foreground transition-opacity hover:opacity-90 disabled:opacity-50",
          TAP,
        )}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {confirmLabel}
      </button>
      <button
        type="button"
        onClick={() => setAsking(false)}
        className={cn(
          "inline-flex items-center rounded-lg border border-gold/40 px-3 text-sm text-ink transition-colors hover:border-gold hover:text-primary",
          TAP,
        )}
      >
        Keep
      </button>
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Saying that it worked
 * ------------------------------------------------------------------ */

/**
 * A short-lived "that saved" message.
 *
 * Every write in the panel used to end in silence: the spinner stopped and the
 * row looked the same as before, which is indistinguishable from a tap that
 * did not land. The Gold rate screen already answered in words and is the one
 * nobody asks about, so the rest now do the same.
 */
export function useFlash(ms = 4000) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const flash = useCallback(
    (text: string) => {
      window.clearTimeout(timer.current);
      setMessage(text);
      timer.current = window.setTimeout(() => setMessage(null), ms);
    },
    [ms],
  );

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { message, flash };
}

/** Renders what useFlash is holding, and nothing at all when it is empty. */
export function Flash({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Banner tone="ok" className="mb-4 flex items-center gap-2">
      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
      {message}
    </Banner>
  );
}

/* ------------------------------------------------------------------ *
 * Long forms
 * ------------------------------------------------------------------ */

/**
 * The save bar that follows a long form down the screen.
 *
 * The product form is five or six phone-screens tall. Its Save button was at
 * the bottom of all of it, so changing one weight meant scrolling past every
 * other field to commit it. The bar sticks to the foot of the viewport and
 * carries the same buttons, so the primary action is never more than a thumb
 * away — and it sits in the normal flow at the end of the form too, which is
 * where a keyboard walks to.
 */
export function SaveBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-8 border-t border-gold/25 bg-ivory/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-ivory/80 sm:-mx-6 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
