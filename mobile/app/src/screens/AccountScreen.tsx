import { FileText, ImageDown, KeyRound, Loader2, LogOut, Share2, Wallet } from "lucide-react";
import { useEffect, useState } from "react";

import { useCustomerSession } from "@/hooks/use-customer-session";
import {
  LEDGER_KIND_INFO,
  PIN_LENGTH,
  balanceOf,
  changePin,
  directionOf,
  fetchMyLedger,
  formatGoldWeight,
  formatLedgerPKR,
  formatTola,
  balanceOfMetal,
  isMetalKind,
  isValidPin,
  METAL_WORDS,
  metalStandingOf,
  ledgerTotals,
  signInCustomer,
  signOutCustomer,
  standingOf,
  type CustomerRecord,
  type LedgerEntry,
} from "@/lib/customers";
import { dayName } from "@/lib/pkt";
import { statementFileName, statementShareMessage } from "@/lib/share";
import { renderStatementCard, renderStatementPdf } from "@/lib/share-card";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

import { AppButton } from "../components/AppButton";
import { shareImage, shareText } from "../lib/share";
import type { Lang } from "@/lib/i18n";
import {
  dayNameUrdu,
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

/** The piece on an entry, short enough for a phone's second line. */
function pieceOf(entry: LedgerEntry, lang: Lang): string | null {
  const weight = entry.weight_g === null ? null : Number(entry.weight_g);
  const parts = [
    entry.gold_category ? pieceWord(entry.gold_category, lang) : null,
    entry.purity ? pieceWord(entry.purity, lang) : null,
    weight !== null && Number.isFinite(weight) && weight > 0
      ? weightWords(formatTola(weight), lang)
      : null,
  ].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" \u00b7 ") : null;
}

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

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate font-display text-xl font-light tracking-wide text-primary">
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
          on it and the largest. */}
      <div className="card-lift-sm mt-5 overflow-hidden rounded-2xl bg-white">
        <div
          className="h-1 bg-gradient-to-r from-gold via-champagne to-gold rtl:bg-gradient-to-l"
          aria-hidden="true"
        />
        <div className="p-5">
          <p className="text-[10px] font-semibold tracking-widest text-warmgrey uppercase">
            {standing === "credit" ? t("acct.yourCredit") : t("acct.balance")}
          </p>
          <p
            className={cn(
              "nums mt-1.5 font-display text-4xl font-light",
              standing === "credit" ? "text-settled" : null,
              standing === "clear" ? "text-warmgrey" : "text-primary",
            )}
          >
            {formatLedgerPKR(balance)}
          </p>
          <p className="mt-1.5 text-sm font-medium text-ink/70">
            {standing === "owes"
              ? t("acct.owes")
              : standing === "credit"
                ? t("acct.credit")
                : standing === "clear"
                  ? t("acct.clear")
                  : t("acct.ask")}
          </p>

          {entries.length > 0 ? (
            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-gold/20 pt-4">
              <div>
                <dt className="text-[10px] font-semibold tracking-widest text-warmgrey uppercase">
                  {t("acct.totalTaken")}
                </dt>
                <dd className="nums mt-0.5 font-display text-xl font-light text-primary">
                  {formatLedgerPKR(totals.owedAdded)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold tracking-widest text-warmgrey uppercase">
                  {t("acct.totalGiven")}
                </dt>
                <dd className="nums mt-0.5 font-display text-xl font-light text-settled">
                  {formatLedgerPKR(totals.owedCleared)}
                </dd>
              </div>
            </dl>
          ) : null}
        </div>
      </div>

      <SendStatement name={customer.name} entries={entries} />

      {/* The metal the shop holds -- a second thing owed, not a conversion of
          the balance above. Only when there is some, and stacked rather than
          side by side: this is a phone, and two figures in one row at 375px
          are two figures nobody reads. */}
      {metals.map(({ metal, grams, standing }) =>
        standing === "none" ? null : (
          <div
            key={metal}
            className={cn(
              "mt-4 rounded-2xl border px-4 py-3",
              metal === "gold"
                ? "border-gold/30 bg-champagne/30"
                : "border-warmgrey/25 bg-muted/40",
            )}
          >
            <p className="text-[10px] font-semibold tracking-widest text-warmgrey uppercase">
              {t(standing === "held" ? "acct.metalHeld" : "acct.metalOver", {
                metal: metalWord(metal, t.lang),
              })}
            </p>
            <p
              className={cn(
                "nums mt-1 font-display text-xl font-light",
                metal === "gold" ? "text-gold-deep" : "text-ink",
              )}
            >
              {weightWords(formatGoldWeight(grams), t.lang)}
            </p>
          </div>
        ),
      )}

      <h2 className="mt-7 mb-2.5 text-[10px] font-semibold tracking-widest text-warmgrey uppercase">
        {t("acct.hisaab")}
      </h2>

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-gold/25 bg-white p-6 text-center">
          <Wallet className="mx-auto h-5 w-5 text-warmgrey" aria-hidden="true" />
          <p className="mt-2.5 text-sm text-warmgrey">{t("acct.empty")}</p>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-gold/25 bg-white">
          {entries.map((entry) => {
            const up = directionOf(entry.kind) === 1;
            return (
              <li
                key={entry.id}
                className="flex items-center gap-3 border-b border-gold/15 px-4 py-3 last:border-b-0"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">
                    {entry.description ?? kindWord(entry.kind, t.lang)}
                  </span>
                  {/* The kind is named once: under the description, or in
                      place of it when the shop filed none. */}
                  <span className="nums block truncate text-[11px] text-warmgrey">
                    {[
                      t.lang === "ur" ? dayNameUrdu(entry.happened_on) : dayName(entry.happened_on),
                      entry.description ? kindWord(entry.kind, t.lang) : null,
                      pieceOf(entry, t.lang),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span
                  dir="ltr"
                  className={cn(
                    "nums shrink-0 text-sm font-semibold",
                    up ? "text-primary" : "text-settled",
                  )}
                >
                  {/* Metal, not money, on a metal kind: "Rs. 0" would say
                      nothing true about it. */}
                  {isMetalKind(entry.kind)
                    ? `${up ? "−" : "+"} ${weightWords(formatTola(Number(entry.weight_g ?? 0)), t.lang)}`
                    : `${up ? "+" : "−"} ${formatLedgerPKR(Number(entry.amount_pkr))}`}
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
