import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { Check, Loader2, Phone, Trash2 } from "lucide-react";

import { ButtonIcon, buttonVariants } from "@/components/ui/button";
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
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs leading-none font-medium whitespace-nowrap",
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

/** The heading over a block inside a screen. The screen's own title is the only
 *  serif on it; everything under that is something to be worked with. */
export const blockTitle = "font-sans text-base font-semibold text-ink";

/**
 * The counts across the top of a screen, as one strip rather than a row of
 * cards.
 *
 * They were cards, stacked one to a line on a phone, and three of them took
 * the whole of the first screen: the enquiry somebody opened the panel to
 * answer began below the fold. The figures are glanced at and the list is
 * worked, so the strip takes one line on a phone and gives the rest away.
 *
 * `money` is for a strip holding rupee totals, which are four times as wide as
 * a count. Those go two across on a phone, with an odd one out taking the
 * first line to itself, instead of three across and broken mid-figure.
 */
export function StatRow({
  money = false,
  children,
}: {
  money?: boolean | undefined;
  children: ReactNode;
}) {
  const cells = Children.toArray(children).length;

  return (
    <div
      className={cn(
        // The hairlines between cells are this background showing through.
        "admin-card mb-5 grid gap-px overflow-hidden sm:mb-7",
        money
          ? cn("grid-cols-2", cells % 2 === 1 && "[&>:first-child]:col-span-2")
          : cells === 2
            ? "grid-cols-2"
            : "grid-cols-3",
        cells === 4
          ? "lg:grid-cols-4"
          : "sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none sm:[&>:first-child]:col-span-1",
      )}
      style={{ background: "oklch(0.22 0.006 80 / 0.08)" }}
    >
      {children}
    </div>
  );
}

/** One figure in a StatRow, with its own colour. */
export function StatCard({
  label,
  value,
  hint,
  tone = "neutral",
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint?: string | undefined;
  tone?: Tone | undefined;
  icon?: ComponentType<{ className?: string }> | undefined;
}) {
  return (
    /*
      The wash runs from the tone at the top left into nothing before the
      middle of the cell, so the figure itself is always on white and keeps
      every bit of its contrast.
    */
    <div className="bg-card">
      <div className={cn("h-full bg-gradient-to-br to-55% p-3 sm:p-5", TONES[tone].wash)}>
        <p className="flex items-center gap-2 text-[13px] leading-tight text-ink/75">
          {Icon ? (
            <span
              className={cn(
                "hidden h-7 w-7 shrink-0 place-items-center rounded-[9px] sm:grid",
                /* Filled rather than tinted: on a cell that carries a wash of
                   the same colour, a tinted square disappears into it. */
                TONES[tone].solid,
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
          ) : null}
          {label}
        </p>
        <p className="nums mt-1.5 text-xl leading-tight font-semibold tracking-tight text-primary sm:mt-3 sm:text-2xl">
          {value}
        </p>
        {hint ? <p className="mt-1 hidden text-[13px] text-warmgrey sm:block">{hint}</p> : null}
      </div>
    </div>
  );
}

/**
 * For a form that takes the place of its list on the same address.
 *
 * It opens at its own top, and closing it puts the list back where it was
 * left. Neither happened: the fiftieth piece opened halfway down its form,
 * with its name somewhere above, and closing it lost the place.
 */
export function useFormInPlaceOfList(open: boolean) {
  const left = useRef(0);
  const was = useRef(open);

  /* Followed while the list is up, and not read when the form opens: by then
     the page is only as long as the form, and has already lost the place. */
  useEffect(() => {
    if (open) return;
    const note = () => {
      left.current = window.scrollY;
    };
    window.addEventListener("scroll", note, { passive: true });
    return () => window.removeEventListener("scroll", note);
  }, [open]);

  useLayoutEffect(() => {
    if (was.current === open) return;
    was.current = open;
    // "instant" because the site scrolls smoothly, and this is not a journey.
    window.scrollTo({ top: open ? 0 : left.current, behavior: "instant" });
  }, [open]);
}

/** The one line under a field, where the field needs one. */
export const fieldHint = "mt-1.5 text-[13px] leading-snug text-warmgrey";

/** One group of fields in a long form, on its own card with its name on top. */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="admin-card min-w-0 p-4 sm:p-6">
      {/* A legend cannot be laid out like other elements, so the one that is
          read out and the one that is seen are two. */}
      <legend className="sr-only">{title}</legend>
      <p className={cn(blockTitle, "mb-4")} aria-hidden="true">
        {title}
      </p>
      {children}
    </fieldset>
  );
}

/** "bridal-sets" as somebody would say it: "Bridal sets". */
export function readable(slug: string): string {
  const words = slug.replace(/[-_]+/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** What the customer wrote, in their own words and line breaks. */
export function Words({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[10px] bg-champagne/25 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-ink">
      {children}
    </p>
  );
}

/** The small facts under a name: reference, town, day. Only the ones there are. */
export function Meta({
  items,
  className,
}: {
  items: ReadonlyArray<ReactNode>;
  className?: string | undefined;
}) {
  return (
    <p
      className={cn(
        "nums mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-warmgrey",
        className,
      )}
    >
      {items.map((item, i) => (item ? <span key={i}>{item}</span> : null))}
    </p>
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

/**
 * What the screen is, and its one action beside it.
 *
 * The hint is one line or nothing. These used to carry a paragraph each,
 * read once in the first week and scrolled past every morning after it.
 */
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
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:mb-6">
      <h1 className="min-w-0 flex-[1_1_9rem] font-display text-[1.75rem] leading-tight font-medium text-primary sm:text-[2.125rem]">
        {title}
      </h1>
      {children}
      {hint ? <p className="basis-full text-sm leading-relaxed text-warmgrey">{hint}</p> : null}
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
      "h-11 w-full rounded-field border border-input bg-card px-3 text-base text-ellipsis shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:text-sm",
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

/**
 * The size every tappable thing on these screens is.
 *
 * It used to shrink to 36px on a desktop, which left the panel with two button
 * heights on every screen wide enough to show both. One size: the counter is
 * where this is used, and a mouse never minded the larger target.
 */
const TAP = "min-h-11";

function PhoneLink({ phone }: { phone: string }) {
  return (
    <a
      href={`tel:${phone.replace(/\s/g, "")}`}
      aria-label={`Call ${phone}`}
      className={cn("nums", buttonVariants({ variant: "outline" }))}
    >
      <ButtonIcon>
        <Phone aria-hidden="true" />
      </ButtonIcon>
      <span className="sm:hidden">Call</span>
      <span className="hidden sm:inline">{phone}</span>
    </a>
  );
}

function WhatsAppLink({ digits }: { digits: string }) {
  return (
    <a
      href={`https://wa.me/${digits}`}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonVariants({ variant: "outline" })}
    >
      <ButtonIcon tone="whatsapp">
        <WhatsAppIcon className="h-4 w-4" />
      </ButtonIcon>
      WhatsApp
    </a>
  );
}

/**
 * Ring them or WhatsApp them, side by side. `digits` is null when the number
 * is not one WhatsApp can be reached on, and then there is only the one.
 *
 * A number inside the button makes it too wide for two across on a phone, so
 * there the button says Call and the number belongs in the card's Meta line.
 * On a desktop, which cannot dial, the number is the useful half and stays.
 *
 * Both outlined: every card these sit on has one thing it is waiting for, and
 * that is the only button on it that is filled in.
 */
export function ContactLinks({ phone, digits }: { phone: string; digits: string | null }) {
  return (
    <div className={cn("grid w-full gap-2 sm:flex sm:w-auto", digits && "grid-cols-2")}>
      <PhoneLink phone={phone} />
      {digits ? <WhatsAppLink digits={digits} /> : null}
    </div>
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
    <span className="flex w-full items-center gap-3 sm:ml-auto sm:w-auto">
      {busy ? <Loader2 className="h-4 w-4 animate-spin text-warmgrey" aria-hidden="true" /> : null}
      <label className="w-14 shrink-0 text-sm text-warmgrey sm:w-auto" htmlFor={id}>
        {label}
      </label>
      <Select
        id={id}
        value={value}
        disabled={busy}
        onChange={(e) => onChange(e.target.value as T)}
        className="flex-1 sm:w-auto"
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
    <div className="mb-5 flex flex-wrap gap-1.5 sm:gap-2" role="group" aria-label={label}>
      {options.map((option) => {
        const active = value === option.key;
        return (
          <button
            key={option.key}
            type="button"
            onClick={() => onChange(option.key)}
            aria-pressed={active}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors sm:px-4",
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
            <span
              className={cn(
                "nums text-xs",
                active ? "text-champagne" : option.count > 0 ? "font-semibold text-ink" : null,
              )}
            >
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
    <Card className="px-6 py-10 text-center">
      {Icon ? (
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-champagne/40 text-gold-deep">
          <Icon className="h-5 w-5" strokeWidth={1.5} />
        </span>
      ) : null}
      <p className={cn("text-lg font-semibold text-primary", Icon && "mt-4")}>{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-warmgrey">{children}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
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
  iconOnly = false,
  onConfirm,
  className,
}: {
  label?: string | undefined;
  question?: string | undefined;
  confirmLabel?: string | undefined;
  busy?: boolean | undefined;
  disabled?: boolean | undefined;
  title?: string | undefined;
  /** Just the bin, for the end of a row. The label is still read out. */
  iconOnly?: boolean | undefined;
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
        aria-label={iconOnly ? label : undefined}
        onClick={() => setAsking(true)}
        className={cn(
          iconOnly
            ? "grid h-11 w-11 shrink-0 place-items-center rounded-full text-warmgrey transition-colors hover:bg-destructive/10 hover:text-destructive"
            : buttonVariants({ variant: "danger" }),
          className,
        )}
      >
        {iconOnly ? (
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        ) : (
          <>
            <ButtonIcon tone="danger">
              {busy ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 aria-hidden="true" />
              )}
            </ButtonIcon>
            {label}
          </>
        )}
      </button>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex flex-wrap items-center gap-2",
        iconOnly ? "w-full justify-end" : className,
      )}
    >
      <span className="text-sm font-medium text-destructive">{question}</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
        className={buttonVariants({ variant: "destructive" })}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {confirmLabel}
      </button>
      <button
        type="button"
        onClick={() => setAsking(false)}
        className={buttonVariants({ variant: "outline" })}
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

/**
 * What useFlash is holding, over the foot of the screen.
 *
 * It used to sit at the top of the list, which is off the screen by the third
 * card: marking the tenth enquiry handled made it vanish and said nothing. Now
 * it is wherever the thumb is. The live region is always in the page, because
 * one that arrives with its words already in it is not read out.
 */
export function Flash({ message }: { message: string | null }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--admin-nav)+1rem)] z-50 flex justify-center md:left-[6.5rem] lg:left-64"
    >
      {message ? (
        <p className="flex max-w-md items-center gap-2.5 rounded-[12px] bg-primary px-4 py-3 text-sm font-medium text-ivory shadow-[var(--shadow-lift)]">
          <Check className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
          {message}
        </p>
      ) : null}
    </div>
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
 *
 * What went wrong is said here as well, over the button that was pressed. At
 * the top of the form it was off the screen, and Save looked as if it had done
 * nothing.
 *
 * On a phone it covers the bar of sections rather than standing on it. Two
 * bars would take a fifth of the screen, and halfway through a form is not
 * when anybody is choosing another one.
 */
export function SaveBar({
  failure,
  children,
}: {
  failure?: string | null | undefined;
  children: ReactNode;
}) {
  return (
    <div className="sticky bottom-0 z-40 -mx-4 mt-6 border-t border-gold/25 bg-ivory px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:-mx-6 sm:px-6">
      {failure ? (
        <Banner tone="error" className="mb-3">
          {failure}
        </Banner>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
