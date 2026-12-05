import { FileText, ImageDown, KeyRound, Loader2, LogOut, Share2, Wallet } from "lucide-react";
import { useEffect, useState } from "react";

import { LedgerIcon } from "@/components/account/LedgerIcon";
import { useCustomerSession } from "@/hooks/use-customer-session";
import {
  PIN_LENGTH,
  accountHeadline,
  balanceOf,
  balanceOfMetal,
  bookRowText,
  changePin,
  directionOf,
  fetchMyLedger,
  formatLedgerGrams,
  formatLedgerPKR,
  gramsToTola,
  isGoldKind,
  isMetalKind,
  isValidPin,
  ledgerSubjectOf,
  ledgerTotals,
  metalStandingOf,
  signInCustomer,
  signOutCustomer,
  standingOf,
  type CustomerRecord,
  type LedgerEntry,
  type LedgerSubject,
} from "@/lib/customers";
import { ledgerDay } from "@/lib/pkt";
import { statementFileName, statementShareMessage } from "@/lib/share";
import { renderStatementCard, renderStatementPdf } from "@/lib/share-card";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

import { AppButton } from "../components/AppButton";
import { shareImage, shareText } from "../lib/share";
import {
  ledgerDayUrdu,
  kindWord,
  ledgerProblem,
  metalWord,
  pieceWord,
  weightWords,
} from "@/lib/strings/ledger";

import { useT } from "../lib/strings";

/**
 * The customer's own page of the shop's book, on their phone.
 *
 * The same module the website's /account route uses — src/lib/customers.ts,
 * reached through the `@` alias — so the balance here and the balance there are
 * worked out by the same function from the same entries. Nothing on this screen
 * re-implements the arithmetic, and nothing on it can write anything: the
 * database refuses this session every write independently of what the screen
 * offers.
 *
 * Not kept on the phone, unlike the rate board and the saved pieces. Those are
 * public figures and a stale one is still worth having; a balance is the
 * opposite — a figure from last week shown without comment is how an argument
 * at the counter starts, and it is money somebody else's phone must never find
 * cached either. So this screen asks the database or says it cannot.
 */
export function AccountScreen() {
  const { status, customer, error, refresh } = useCustomerSession();
  const t = useT();

  return (
    <div className="px-4 pt-6 pb-10">
      {status === "loading" ? (
        <p className="py-16 text-center text-sm tracking-widest text-warmgrey uppercase">
          {t("acct.checking")}
        </p>
      ) : status === "signed-out" ? (
        <SignIn onSignedIn={refresh} />
      ) : status === "no-ledger" ? (
        <NoLedger message={error} />
      ) : customer ? (
        <Ledger customer={customer} />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Signing in
// ---------------------------------------------------------------------------

function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState<string | null>(null);
  const t = useT();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFault(null);
    try {
      await signInCustomer(phone, pin);
      onSignedIn();
    } catch (e) {
      setFault(e instanceof Error ? ledgerProblem(e.message, t.lang) : t("acct.signInFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="font-display text-2xl font-light tracking-wide text-primary">
        {t("acct.title")}
      </h1>
      <p className="mt-1.5 text-sm text-warmgrey">{t("acct.lead")}</p>

      <form onSubmit={submit} noValidate className="mt-7 space-y-4">
        <div>
          <label htmlFor="app-phone" className="block text-sm font-medium text-ink">
            {t("acct.mobile")}
          </label>
          <input
            id="app-phone"
            type="tel"
            inputMode="tel"
            autoComplete="username"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0321 1234567"
            className="nums mt-1.5 h-12 w-full rounded-xl border border-gold/30 bg-white px-4 text-base text-ink focus-visible:border-gold focus-visible:outline-none"
          />
        </div>

        <div>
          <label htmlFor="app-pin" className="block text-sm font-medium text-ink">
            PIN
          </label>
          <input
            id="app-pin"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            maxLength={PIN_LENGTH}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className="nums mt-1.5 h-12 w-full rounded-xl border border-gold/30 bg-white px-4 text-base tracking-[0.3em] text-ink focus-visible:border-gold focus-visible:outline-none"
          />
        </div>

        {fault ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {fault}
          </p>
        ) : null}

        <AppButton type="submit" disabled={busy}>
          {busy ? t("acct.signingIn") : t("acct.signIn")}
        </AppButton>
      </form>

      {/* Where an account comes from. No sign-up and no PIN reset here on
          purpose: the shop confirms who somebody is in person.

          The WhatsApp number, not the landline pair: it is the one the shop
          actually answers, and somebody locked out of their PIN will message
          rather than ring. */}
      <p className="mt-7 text-sm leading-relaxed text-warmgrey">
        {t("acct.opensAtShop")}{" "}
        <span className="nums" dir="ltr">
          {SITE.whatsappDisplay}
        </span>
        {t.lang === "ur" ? "۔" : "."}
      </p>
    </div>
  );
}

function NoLedger({ message }: { message: string | null }) {
  const t = useT();
  return (
    <div className="mx-auto max-w-sm py-10 text-center">
      <p className="text-sm leading-relaxed text-warmgrey">
        {message ? ledgerProblem(message, t.lang) : t("acct.noLedger")}
      </p>
      <AppButton variant="quiet" className="mt-6" onClick={() => void signOutCustomer()}>
        {t("acct.signOut")}
      </AppButton>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The book
// ---------------------------------------------------------------------------

/** The colour a row's figure and mark carry: what it did, at a glance. */
type RowTone = "owed" | "cleared" | "gold" | "silver";

function toneOf(entry: LedgerEntry): RowTone {
  if (isMetalKind(entry.kind)) return isGoldKind(entry.kind) ? "gold" : "silver";
  return directionOf(entry.kind) === 1 ? "owed" : "cleared";
}

const TONE: Record<RowTone, { chip: string; figure: string }> = {
  owed: { chip: "bg-rose/10 text-rose", figure: "text-rose" },
  cleared: { chip: "bg-settled-tint text-settled", figure: "text-settled" },
  gold: { chip: "bg-gold/15 text-gold-deep", figure: "text-gold-deep" },
  silver: { chip: "bg-warmgrey/10 text-warmgrey", figure: "text-ink" },
};

/** A row's picture (jewellery, cash, gold or silver) on a disc tinted by
 *  which way it moved the balance. */
function ToneMark({ tone, subject }: { tone: RowTone; subject: LedgerSubject }) {
  return (
    <span
      className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full", TONE[tone].chip)}
      aria-hidden="true"
    >
      <LedgerIcon subject={subject} className="h-7 w-7" />
    </span>
  );
}

/*
 * The light the balance is set in on the green card. Fixed values rather than
 * theme tokens: the card is the rate board's emerald in both themes, and the
 * dark theme re-points champagne and the greens for cards that are not.
 */
const ON_GREEN = {
  owes: "text-rate-ivory",
  credit: "text-[oklch(0.84_0.11_160)]",
  clear: "text-champagne/70",
  unknown: "text-champagne/70",
} as const;

const DOT = {
  owes: "bg-[oklch(0.74_0.13_15)]",
  credit: "bg-[oklch(0.78_0.12_160)]",
  clear: "bg-gold-light",
  unknown: "bg-gold-light",
} as const;

/**
 * A weight, with its unit after it in the reader's own direction: "121.660 g"
 * in English, and in Urdu the figure on the right and گرام to its left, which is
 * where an Urdu reader comes to it. The figure itself is held left to right so
 * its decimals and its sign stay in order.
 */
function Weight({
  grams,
  unit = "g",
  sign,
  unitClassName,
}: {
  grams: number;
  unit?: "g" | "tola";
  sign?: string;
  unitClassName?: string;
}) {
  const t = useT();
  const value = unit === "g" ? Math.abs(grams) : gramsToTola(Math.abs(grams));
  const word = t.lang === "ur" ? (unit === "g" ? "گرام" : "تولہ") : unit === "g" ? "g" : "tola";
  return (
    <span className="inline-flex items-baseline gap-1">
      <span dir="ltr" className="nums">
        {sign ? `${sign} ` : ""}
        {Number.isFinite(value) ? value.toFixed(3) : "—"}
      </span>
      <span className={unitClassName}>{word}</span>
    </span>
  );
}

/** Urdu with figures in it, held as one run so a weight or a purity is not
 *  split from its unit by the line's direction. Nothing in English. */
function isolate(text: string, lang: string): string {
  // First-strong isolate: the run takes the direction of its first letter.
  return lang === "ur" ? `${FSI}${text}${PDI}` : text;
}

const FSI = String.fromCharCode(0x2068);
const PDI = String.fromCharCode(0x2069);

function Ledger({ customer }: { customer: CustomerRecord }) {
  const [entries, setEntries] = useState<LedgerEntry[] | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const t = useT();

  useEffect(() => {
    let cancelled = false;

    fetchMyLedger()
      .then((rows) => {
        if (!cancelled) setEntries(rows);
      })
      .catch((e: unknown) => {
        if (!cancelled) setFault(e instanceof Error ? e.message : t("acct.ledgerFailed"));
      });

    return () => {
      cancelled = true;
    };
  }, [customer.id]);

  if (fault) {
    return (
      <div className="mx-auto max-w-sm py-10 text-center">
        <p className="text-sm font-medium text-destructive">{fault}</p>
        <AppButton variant="quiet" className="mt-6" onClick={() => void signOutCustomer()}>
          {t("acct.signOut")}
        </AppButton>
      </div>
    );
  }

  if (!entries) {
    return (
      <p className="py-16 text-center text-sm tracking-widest text-warmgrey uppercase">
        {t("acct.loading")}
      </p>
    );
  }

  const balance = balanceOf(entries);
  const standing = standingOf(balance);
  const totals = ledgerTotals(entries);
  /* Sona and chandi, each its own total. Never added together. */
  const metals = (["gold", "silver"] as const).map((metal) => {
    const grams = balanceOfMetal(entries, metal);
    return { metal, grams, standing: metalStandingOf(grams, metal) };
  });
  const headline = accountHeadline(balance, metals);
  const grams = (value: number) => weightWords(formatLedgerGrams(value), t.lang);

  const standingWords =
    standing === "owes"
      ? t("acct.owes")
      : standing === "credit"
        ? t("acct.credit")
        : standing === "clear"
          ? t("acct.clear")
          : t("acct.ask");

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.25em] text-gold-deep uppercase">
            {t("acct.title")}
          </p>
          <h1 className="mt-0.5 truncate font-display text-2xl font-light tracking-wide text-primary">
            {customer.name}
          </h1>
          <p className="nums text-xs text-warmgrey" dir="ltr">
            +{customer.phone}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOutCustomer()}
          aria-label={t("acct.signOut")}
          className="inline-grid h-11 w-11 shrink-0 place-items-center rounded-full text-warmgrey active:bg-champagne/50"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* The balance. The reason the screen exists, so it is the first thing
          on it and the largest, on the rate board's own emerald. Money leads
          whenever any is owed either way; when the rupees are square and
          metal is held, the metal does. */}
      <section className="relative mt-5 overflow-hidden rounded-3xl bg-gradient-to-br from-rate-emerald via-rate-forest to-primary-deep p-5 text-rate-ivory shadow-[0_14px_30px_-18px_oklch(0.16_0.035_160/0.7)] rtl:bg-gradient-to-bl">
        <div
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-light to-transparent"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -top-24 -right-16 h-56 w-56 rounded-full bg-[radial-gradient(circle,oklch(0.72_0.1_85/0.28),transparent_70%)] rtl:-left-16 rtl:right-auto"
          aria-hidden="true"
        />
        {/* What the big figure is counting, on the rate board's cream disc:
            cash when money leads, the metal's bars when metal does. */}
        <span
          className="absolute top-5 right-5 grid h-12 w-12 place-items-center rounded-full bg-rate-ivory shadow-[0_6px_20px_-8px_oklch(0_0_0/0.5)] ring-1 ring-gold-light/60 rtl:right-auto rtl:left-5"
          aria-hidden="true"
        >
          <LedgerIcon
            subject={headline.lead === "metal" ? headline.metals[0]!.metal : "cash"}
            className="h-8 w-8"
          />
        </span>

        {headline.lead === "metal" ? (
          <div className="relative space-y-5">
            {headline.metals.map(({ metal, grams: held, standing: way }, i) => (
              <div key={metal}>
                <p
                  className={cn(
                    "text-[10px] font-semibold tracking-[0.25em] text-champagne/70 uppercase",
                    i === 0 && "flex min-h-12 items-center pe-16",
                  )}
                >
                  {t(way === "held" ? "acct.metalHeld" : "acct.metalOver", {
                    metal: metalWord(metal, t.lang),
                  })}
                </p>
                <p
                  className={cn(
                    "mt-1.5 font-display font-light",
                    i === 0 ? "text-[2.75rem] leading-tight" : "text-3xl",
                    metal === "gold" ? "text-gold-light" : "text-rate-ivory",
                  )}
                >
                  <Weight grams={held} unitClassName="text-base text-champagne/70" />
                </p>
                <p className="mt-0.5 text-sm text-champagne/70">
                  <Weight grams={held} unit="tola" />
                </p>
              </div>
            ))}
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-champagne/85">
              <span className={cn("h-1.5 w-1.5 rounded-full", DOT[standing])} aria-hidden="true" />
              <span className="nums" dir="ltr">
                {formatLedgerPKR(balance)}
              </span>
              <span aria-hidden="true">·</span>
              {standingWords}
            </p>
          </div>
        ) : (
          <div className="relative">
            <p className="flex min-h-12 items-center pe-16 text-[10px] font-semibold tracking-[0.25em] text-champagne/70 uppercase">
              {standing === "credit" ? t("acct.yourCredit") : t("acct.balance")}
            </p>
            <p
              dir="ltr"
              className={cn(
                "nums mt-1.5 font-display text-[2.75rem] leading-tight font-light rtl:text-right",
                ON_GREEN[standing],
              )}
            >
              {formatLedgerPKR(balance)}
            </p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-champagne/85">
              <span className={cn("h-1.5 w-1.5 rounded-full", DOT[standing])} aria-hidden="true" />
              {standingWords}
            </p>
          </div>
        )}

        {entries.length > 0 ? (
          <dl className="relative mt-6 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
            <div>
              <dt className="text-[10px] font-semibold tracking-[0.2em] text-champagne/70 uppercase">
                {t("acct.totalTaken")}
              </dt>
              <dd className="nums mt-1 flex items-center gap-2 font-display text-lg font-light text-rate-ivory">
                <span
                  className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT.owes)}
                  aria-hidden="true"
                />
                <span dir="ltr">{formatLedgerPKR(totals.owedAdded)}</span>
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold tracking-[0.2em] text-champagne/70 uppercase">
                {t("acct.totalGiven")}
              </dt>
              <dd className="nums mt-1 flex items-center gap-2 font-display text-lg font-light text-rate-ivory">
                <span
                  className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT.credit)}
                  aria-hidden="true"
                />
                <span dir="ltr">{formatLedgerPKR(totals.owedCleared)}</span>
              </dd>
            </div>
          </dl>
        ) : null}
      </section>

      {/* The metal the shop holds, when the money leads -- a second thing
          owed, not a conversion of the balance above. Only when there is
          some, and stacked: this is a phone. */}
      {headline.lead === "money"
        ? metals.map(({ metal, grams: held, standing: way }) =>
            way === "none" ? null : (
              <div
                key={metal}
                className={cn(
                  "mt-3 flex items-center gap-3 rounded-2xl border px-4 py-3",
                  metal === "gold"
                    ? "border-gold/35 bg-gradient-to-br from-champagne/50 to-card rtl:bg-gradient-to-bl"
                    : "border-warmgrey/20 bg-muted/50",
                )}
              >
                <ToneMark tone={metal} subject={metal} />
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold tracking-widest text-warmgrey uppercase">
                    {t(way === "held" ? "acct.metalHeld" : "acct.metalOver", {
                      metal: metalWord(metal, t.lang),
                    })}
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 flex flex-wrap items-baseline gap-x-2 font-display text-xl font-light",
                      metal === "gold" ? "text-gold-deep" : "text-ink",
                    )}
                  >
                    <Weight grams={held} unitClassName="text-sm" />
                    <span className="text-sm text-warmgrey">
                      <Weight grams={held} unit="tola" />
                    </span>
                  </p>
                </div>
              </div>
            ),
          )
        : null}

      <SendStatement name={customer.name} entries={entries} />

      <div className="mt-7 mb-2.5 flex items-center gap-3">
        <h2 className="text-[10px] font-semibold tracking-[0.25em] text-gold-deep uppercase">
          {t("acct.hisaab")}
        </h2>
        <span
          className="h-px flex-1 bg-gradient-to-r from-gold/40 to-transparent rtl:bg-gradient-to-l"
          aria-hidden="true"
        />
        {entries.length > 0 ? (
          <span className="nums text-[11px] text-warmgrey">{entries.length}</span>
        ) : null}
      </div>

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-gold/25 bg-white p-6 text-center">
          <Wallet className="mx-auto h-5 w-5 text-warmgrey" aria-hidden="true" />
          <p className="mt-2.5 text-sm text-warmgrey">{t("acct.empty")}</p>
        </div>
      ) : (
        <ul className="card-lift-sm overflow-hidden rounded-2xl border border-gold/20 bg-white">
          {entries.map((entry) => {
            const tone = toneOf(entry);
            const up = directionOf(entry.kind) === 1;
            const row = bookRowText(entry, {
              kind: kindWord(entry.kind, t.lang),
              day: isolate(
                t.lang === "ur" ? ledgerDayUrdu(entry.happened_on) : ledgerDay(entry.happened_on),
                t.lang,
              ),
              piece: (value) => isolate(pieceWord(value, t.lang), t.lang),
              weight: (value) => isolate(grams(value), t.lang),
            });
            return (
              <li
                key={entry.id}
                className="flex items-center gap-3 border-b border-gold/10 px-4 py-3 last:border-b-0"
              >
                <ToneMark tone={tone} subject={ledgerSubjectOf(entry.kind)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{row.title}</span>
                  <span className="nums block text-[11px] leading-snug text-warmgrey">
                    {row.detail}
                  </span>
                  {row.note ? (
                    <span
                      className="nums mt-0.5 block text-[11px] leading-snug text-gold-deep/80 rtl:text-right"
                      dir="ltr"
                    >
                      {row.note}
                    </span>
                  ) : null}
                </span>
                <span className={cn("shrink-0 text-sm font-semibold", TONE[tone].figure)}>
                  {/* Metal, not money, on a metal kind: "Rs. 0" would say
                      nothing true about it. */}
                  {isMetalKind(entry.kind) ? (
                    <Weight grams={Number(entry.weight_g ?? 0)} sign={up ? "−" : "+"} />
                  ) : (
                    <span dir="ltr" className="nums">
                      {`${up ? "+" : "−"} ${formatLedgerPKR(Number(entry.amount_pkr))}`}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <ChangePin />
    </div>
  );
}

/**
 * Sending the statement on.
 *
 * Through the system share sheet rather than straight to WhatsApp, because the
 * sheet is where the phone already knows which apps the customer has and lets
 * them pick the chat. On a phone that is WhatsApp nine times out of ten; on the
 * dev server in a browser it falls back to wa.me. See lib/share.ts for why this
 * is not the Web Share API.
 *
 * Nothing is offered on an empty ledger: a statement with no entries is not
 * something anyone needs to forward.
 */
function SendStatement({ name, entries }: { name: string; entries: LedgerEntry[] }) {
  const [busy, setBusy] = useState<"text" | "jpg" | "pdf" | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const t = useT();

  if (entries.length === 0) return null;

  async function send(kind: "text" | "jpg" | "pdf") {
    setBusy(kind);
    setFault(null);

    // Stamped once, so the message or the file says when it was made.
    const at = new Date();

    try {
      if (kind === "text") {
        await shareText({
          title: t("acct.hisaab"),
          text: statementShareMessage({ name, entries, at }, t.lang),
        });
        return;
      }

      /*
       * The picture and the document are the same drawing; the PDF is that
       * JPEG inside one A4 page. shareImage writes either to the app's cache
       * and opens the system sheet - it hands the file over by its own type,
       * so a PDF arrives as a PDF.
       */
      const card = { name, entries, at };
      const blob =
        kind === "jpg" ? await renderStatementCard(card) : await renderStatementPdf(card);

      await shareImage({
        blob,
        filename: statementFileName(name, at, kind),
        title: t("acct.hisaab"),
        // No figures in the caption: they are all in the file.
        text: SITE.name,
      });
    } catch (e) {
      setFault(e instanceof Error ? e.message : t("acct.sendFailed"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-4 space-y-2">
      <AppButton variant="quiet" disabled={busy !== null} onClick={() => void send("text")}>
        <Share2 className="h-4 w-4" aria-hidden="true" />
        {busy === "text" ? t("acct.sending") : t("acct.sendStatement")}
      </AppButton>

      {/* The same statement to keep rather than to read in a chat. */}
      <div className="grid grid-cols-2 gap-2">
        <AppButton
          variant="quiet"
          disabled={busy !== null}
          onClick={() => void send("jpg")}
          className="px-3"
        >
          {busy === "jpg" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <ImageDown className="h-4 w-4" aria-hidden="true" />
          )}
          {busy === "jpg" ? t("acct.making") : t("acct.picture")}
        </AppButton>
        <AppButton
          variant="quiet"
          disabled={busy !== null}
          onClick={() => void send("pdf")}
          className="px-3"
        >
          {busy === "pdf" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <FileText className="h-4 w-4" aria-hidden="true" />
          )}
          {busy === "pdf" ? t("acct.making") : "PDF"}
        </AppButton>
      </div>

      {fault ? (
        <p role="alert" className="mt-2 text-xs font-medium text-destructive">
          {fault}
        </p>
      ) : null}
    </div>
  );
}

function ChangePin() {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const t = useT();

  if (!open) {
    return (
      <AppButton variant="quiet" className="mt-6" onClick={() => setOpen(true)}>
        <KeyRound className="h-4 w-4" aria-hidden="true" />
        {t("acct.changePin")}
      </AppButton>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFault(null);

    if (!isValidPin(pin)) {
      setFault(t("acct.pinLength", { n: PIN_LENGTH }));
      return;
    }
    if (pin !== again) {
      setFault(t("acct.pinMismatch"));
      return;
    }

    setBusy(true);
    try {
      await changePin(pin);
      setDone(true);
      setPin("");
      setAgain("");
    } catch (e) {
      setFault(e instanceof Error ? e.message : t("acct.pinFailed"));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p role="status" className="mt-6 text-center text-sm font-medium text-settled">
        {t("acct.pinChanged")}
      </p>
    );
  }

  const field =
    "nums mt-1.5 h-12 w-full rounded-xl border border-gold/30 bg-white px-4 text-base tracking-[0.3em] text-ink focus-visible:border-gold focus-visible:outline-none";

  return (
    <form onSubmit={submit} className="mt-6 rounded-2xl border border-gold/25 bg-white p-4">
      <label htmlFor="app-new-pin" className="block text-sm font-medium text-ink">
        {t("acct.newPin")}
      </label>
      <input
        id="app-new-pin"
        type="password"
        inputMode="numeric"
        maxLength={PIN_LENGTH}
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
        className={field}
      />

      <label htmlFor="app-new-pin-again" className="mt-3 block text-sm font-medium text-ink">
        {t("acct.again")}
      </label>
      <input
        id="app-new-pin-again"
        type="password"
        inputMode="numeric"
        maxLength={PIN_LENGTH}
        value={again}
        onChange={(e) => setAgain(e.target.value.replace(/\D/g, ""))}
        className={field}
      />

      {fault ? (
        <p role="alert" className="mt-2 text-xs font-medium text-destructive">
          {fault}
        </p>
      ) : null}

      <div className="mt-4 flex gap-2">
        <AppButton type="submit" disabled={busy}>
          {busy ? "…" : t("acct.save")}
        </AppButton>
        <AppButton type="button" variant="quiet" onClick={() => setOpen(false)}>
          {t("acct.close")}
        </AppButton>
      </div>
    </form>
  );
}
