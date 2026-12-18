import { ChartLine, ListOrdered, LogOut, Minus, Plus, RefreshCcw, Trash2 } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";

import { useCustomerSession } from "@/hooks/use-customer-session";
import { formatLedgerPKR, isValidPin, PIN_LENGTH, signOutCustomer } from "@/lib/customers";
import { ledgerDay } from "@/lib/pkt";
import {
  type PortfolioEntry,
  type PortfolioKind,
  type PortfolioSummary,
  sortEntries,
  summarise,
} from "@/lib/portfolio";
import {
  type DeletedScope,
  deletePortfolioAccount,
  fetchMyPortfolio,
  type MyPortfolio,
  signInPortfolio,
  signUpPortfolio,
} from "@/lib/portfolio-account";
import { formatRateStamp, rateAgeNote, type RateSnapshot, TOLA_IN_GRAMS } from "@/lib/rates";
import { ledgerDayUrdu, ledgerProblem } from "@/lib/strings/ledger";
import { heldByPurity } from "@/lib/portfolio-entry";
import { cn } from "@/lib/utils";

import { AppButton } from "../components/AppButton";
import { Locked } from "../components/Locked";
import { Kept } from "../components/Kept";
import { RollingFigure } from "../components/RollingFigure";
import type { Cached } from "../lib/cache";
import { openBook, useLedgerLock } from "../lib/fingerprint-lock";
import { useT } from "../lib/strings";

/*
 * The portfolio's inner screens are the app's only Astryx screens, and
 * Astryx's components and stylesheet are most of their weight; loaded on the
 * first tap that opens one, they cost the app's start nothing. The chunks are
 * in the APK, so this needs no connection.
 */
const PortfolioEntryScreen = lazy(() =>
  import("./PortfolioEntryScreen").then((m) => ({ default: m.PortfolioEntryScreen })),
);
const PortfolioBookScreen = lazy(() =>
  import("./PortfolioBookScreen").then((m) => ({ default: m.PortfolioBookScreen })),
);
const PortfolioEntryDetail = lazy(() =>
  import("./PortfolioBookScreen").then((m) => ({ default: m.PortfolioEntryDetail })),
);
const PortfolioChangesScreen = lazy(() =>
  import("./PortfolioBookScreen").then((m) => ({ default: m.PortfolioChangesScreen })),
);
const PortfolioAnalyticsScreen = lazy(() =>
  import("./PortfolioAnalyticsScreen").then((m) => ({ default: m.PortfolioAnalyticsScreen })),
);

/**
 * My Gold Portfolio: what somebody holds, what it cost, and what it is worth at
 * today's board.
 *
 * The dashboard, the door into it, the two actions that add to it -- a
 * purchase, and a sale of gold already held (PortfolioEntryScreen) -- the
 * whole book with each entry's correction and removal, and the changes made
 * to it (PortfolioBookScreen), its value over time (PortfolioAnalyticsScreen),
 * and the way out of it: deleting the account, which Google Play requires of
 * any app that lets people make one.
 *
 * Every figure comes from src/lib/portfolio.ts and nothing here does
 * arithmetic of its own. The rules that file keeps are kept here by showing
 * what it returns: a total it could not price is "—" and says which purity is
 * missing, a derived rate is labelled an estimate, and the board's stamp
 * travels with the value.
 *
 * Not kept on the phone, for the ledger's reason: a holding from last week
 * shown without comment is a figure somebody acts on. When the database cannot
 * be reached the screen says so and shows no value at all.
 */
export function PortfolioScreen({ rates }: { rates: Cached<RateSnapshot> }) {
  const { status, refresh } = useCustomerSession();
  const lock = useLedgerLock();
  const [notice, setNotice] = useState<string | null>(null);
  const t = useT();

  function deleted(scope: DeletedScope) {
    setNotice(t(scope === "account" ? "pf.deletedAccount" : "pf.deletedPortfolio"));
    // Signing out already tells the session hook; a ledger customer stays in.
    if (scope === "account") refresh();
  }

  return (
    <div className="px-4 pt-6 pb-10">
      {status === "loading" ? (
        <p className="py-16 text-center text-sm tracking-widest text-warmgrey uppercase">
          {t("acct.checking")}
        </p>
      ) : status === "signed-out" ? (
        <Door
          notice={notice}
          onSignedIn={(viaLedger) => {
            setNotice(viaLedger ? t("pf.ledgerUsed") : null);
            // The PIN was just given, so whatever is behind the lock opens.
            openBook();
            refresh();
          }}
        />
      ) : lock.wanted && !lock.open ? (
        <Locked screen="portfolio" />
      ) : (
        <Dashboard
          rates={rates}
          hasLedger={status === "ready"}
          notice={notice}
          onDeleted={deleted}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Signing in, or up
// ---------------------------------------------------------------------------

const FIELD =
  "nums mt-1.5 h-12 w-full rounded-xl border border-gold/30 bg-white px-4 text-base text-ink focus-visible:border-gold focus-visible:outline-none";

function Door({
  notice,
  onSignedIn,
}: {
  notice: string | null;
  /** viaLedger: "create an account" found Mera hisaab's sign-in and used it. */
  onSignedIn: (viaLedger: boolean) => void;
}) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState<string | null>(null);
  const t = useT();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFault(null);

    if (mode === "up") {
      if (!isValidPin(pin)) {
        setFault(t("acct.pinLength", { n: PIN_LENGTH }));
        return;
      }
      if (pin !== again) {
        setFault(t("acct.pinMismatch"));
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === "up") {
        onSignedIn((await signUpPortfolio(phone, pin)) === "ledger");
      } else {
        await signInPortfolio(phone, pin);
        onSignedIn(false);
      }
    } catch (e) {
      setFault(e instanceof Error ? ledgerProblem(e.message, t.lang) : t("acct.signInFailed"));
    } finally {
      setBusy(false);
    }
  }

  function switchTo(next: "in" | "up") {
    setMode(next);
    setFault(null);
    setAgain("");
  }

  return (
    <div className="mx-auto max-w-sm">
      <h1 className="font-display text-2xl font-light tracking-wide text-primary">
        {t("pf.title")}
      </h1>
      <p className="mt-1.5 text-sm text-warmgrey">{t("pf.lead")}</p>
      {/* A shop customer needs no second account: the same number and PIN. */}
      {mode === "in" ? (
        <p className="mt-1 text-sm font-medium text-ink">{t("pf.ledgerWorks")}</p>
      ) : null}

      {notice ? (
        <p role="status" className="mt-5 text-sm font-medium text-settled">
          {notice}
        </p>
      ) : null}

      <form onSubmit={submit} noValidate className="mt-7 space-y-4">
        <div>
          <label htmlFor="pf-phone" className="block text-sm font-medium text-ink">
            {t("acct.mobile")}
          </label>
          <input
            id="pf-phone"
            type="tel"
            inputMode="tel"
            autoComplete="username"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0321 1234567"
            className={FIELD}
          />
        </div>

        <div>
          <label htmlFor="pf-pin" className="block text-sm font-medium text-ink">
            {mode === "up" ? t("pf.choosePin", { n: PIN_LENGTH }) : "PIN"}
          </label>
          <input
            id="pf-pin"
            type="password"
            inputMode="numeric"
            autoComplete={mode === "up" ? "new-password" : "current-password"}
            maxLength={PIN_LENGTH}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className={cn(FIELD, "tracking-[0.3em]")}
          />
        </div>

        {mode === "up" ? (
          <div>
            <label htmlFor="pf-pin-again" className="block text-sm font-medium text-ink">
              {t("pf.pinAgain")}
            </label>
            <input
              id="pf-pin-again"
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={PIN_LENGTH}
              value={again}
              onChange={(e) => setAgain(e.target.value.replace(/\D/g, ""))}
              className={cn(FIELD, "tracking-[0.3em]")}
            />
          </div>
        ) : null}

        {fault ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {fault}
          </p>
        ) : null}

        <AppButton type="submit" disabled={busy}>
          {mode === "up"
            ? busy
              ? t("pf.creating")
              : t("pf.signUp")
            : busy
              ? t("acct.signingIn")
              : t("acct.signIn")}
        </AppButton>
      </form>

      {/* A shop customer already has a sign-in, and a second account under the
          same number would split their gold from their ledger. */}
      {mode === "up" ? <p className="mt-4 text-sm text-warmgrey">{t("pf.shopPin")}</p> : null}

      <AppButton
        variant="quiet"
        className="mt-6"
        disabled={busy}
        onClick={() => switchTo(mode === "up" ? "in" : "up")}
      >
        {mode === "up" ? t("pf.toSignIn") : t("pf.toSignUp")}
      </AppButton>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The dashboard
// ---------------------------------------------------------------------------

type Load = { kind: "loading" } | { kind: "fault" } | { kind: "ready"; mine: MyPortfolio | null };

/**
 * A screen opened over the dashboard. They stack -- the whole book, then one
 * entry, then its correction -- and each is one history entry, so Android's
 * back button closes them one at a time, the way they were opened.
 */
type Sheet =
  | { to: "add"; kind: PortfolioKind }
  | { to: "book" }
  | { to: "entry"; id: string }
  | { to: "edit"; id: string }
  | { to: "changes" }
  | { to: "analytics" };

/** How deep the history entry landed on is, as the dashboard numbered it. */
function depthOf(state: unknown): number {
  const depth = (state as { pf?: unknown } | null | undefined)?.pf;
  return typeof depth === "number" && depth > 0 ? depth : 0;
}

function Dashboard({
  rates,
  hasLedger,
  notice,
  onDeleted,
}: {
  rates: Cached<RateSnapshot>;
  hasLedger: boolean;
  notice: string | null;
  onDeleted: (scope: DeletedScope) => void;
}) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  /* One line of news -- saved, deleted -- shown on the screen it lands on
   * (`at`, that screen's depth) and nowhere else: not on the screens further
   * back, and gone at the next tap that opens anything. */
  const [news, setNews] = useState<{ text: string; at: number } | null>(null);
  const t = useT();

  /*
   * The screens open over the dashboard, as history entries numbered by
   * depth, so a back press -- or two, after a deletion -- is answered by
   * reading how deep the entry landed on is. The PiecesScreen pattern: pushed
   * in the tap that opens them, never in an effect, and unwound if the
   * portfolio is left while one is still open.
   */
  const [stack, setStack] = useState<Sheet[]>([]);
  const stackRef = useRef<Sheet[]>([]);
  stackRef.current = stack;

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const depth = depthOf(event.state);
      setStack((open) => open.slice(0, depth));
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      const open = stackRef.current.length;
      if (open > 0) window.history.go(-open);
    };
  }, []);

  const open = (sheet: Sheet) => {
    const depth = stackRef.current.length + 1;
    window.history.pushState({ view: "portfolio", pf: depth }, "");
    setNews(null);
    setStack((now) => [...now, sheet]);
  };
  const back = (steps = 1) => window.history.go(-steps);
  /* Said as the screen goes back one step, so it belongs to the one below. */
  const tell = (text: string) => setNews({ text, at: stackRef.current.length - 1 });

  /* After a save or a deletion: read the book again, keeping what is on show
   * until it arrives, so the screen underneath does not blank and redraw. */
  const reload = () => setAttempt((n) => n + 1);

  useEffect(() => {
    let cancelled = false;
    setLoad((now) => (now.kind === "ready" ? now : { kind: "loading" }));

    fetchMyPortfolio()
      .then((mine) => {
        if (!cancelled) setLoad({ kind: "ready", mine });
      })
      .catch(() => {
        if (!cancelled) setLoad({ kind: "fault" });
      });

    return () => {
      cancelled = true;
    };
  }, [attempt]);

  /*
   * The board, only when one was published. A snapshot with no date is the
   * site's built-in fallback, which no customer's gold is ever valued at.
   */
  const board = rates.data?.date ? rates.data : undefined;

  const top = stack.at(-1);
  const said = news && news.at === stack.length ? news.text : null;

  if (top && load.kind === "ready") {
    const entries = load.mine?.entries ?? [];
    const find = (id: string) => entries.find((e) => e.id === id);

    let screen: React.ReactNode = null;
    if (top.to === "add") {
      screen = (
        <PortfolioEntryScreen
          kind={top.kind}
          entries={entries}
          portfolioId={load.mine?.id ?? null}
          preferredUnit={load.mine?.preferredUnit ?? "tola"}
          board={board}
          onBack={() => back()}
          onSaved={(kind) => {
            back();
            tell(t(kind === "sale" ? "pf.savedSale" : "pf.savedPurchase"));
            reload();
          }}
        />
      );
    } else if (top.to === "edit") {
      const editing = find(top.id);
      screen = editing ? (
        <PortfolioEntryScreen
          key={editing.id}
          kind={editing.kind}
          editing={editing}
          entries={entries}
          portfolioId={load.mine?.id ?? null}
          preferredUnit={load.mine?.preferredUnit ?? "tola"}
          board={board}
          onBack={() => back()}
          onSaved={() => {
            back();
            tell(t("pf.savedEdit"));
            reload();
          }}
        />
      ) : (
        <PortfolioEntryDetail
          entry={undefined}
          entries={entries}
          notice={null}
          onEdit={() => {}}
          onDeleted={() => {}}
          onBack={() => back()}
        />
      );
    } else if (top.to === "entry") {
      screen = (
        <PortfolioEntryDetail
          entry={find(top.id)}
          entries={entries}
          notice={said}
          onEdit={() => open({ to: "edit", id: top.id })}
          onDeleted={() => {
            back();
            tell(t("pf.deletedEntry"));
            reload();
          }}
          onBack={() => back()}
        />
      );
    } else if (top.to === "book") {
      screen = (
        <PortfolioBookScreen
          entries={entries}
          board={board}
          notice={said}
          onOpen={(id) => open({ to: "entry", id })}
          onChanges={() => open({ to: "changes" })}
          onBack={() => back()}
        />
      );
    } else if (top.to === "analytics") {
      screen = <PortfolioAnalyticsScreen entries={entries} board={board} onBack={() => back()} />;
    } else {
      screen = <PortfolioChangesScreen onBack={() => back()} />;
    }

    return <Suspense fallback={null}>{screen}</Suspense>;
  }

  const canSell = load.kind === "ready" && heldByPurity(load.mine?.entries ?? []).size > 0;

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <h1 className="min-w-0 font-display text-2xl font-light tracking-wide text-primary">
          {t("pf.title")}
        </h1>
        <button
          type="button"
          onClick={() => void signOutCustomer()}
          aria-label={t("acct.signOut")}
          className="inline-grid h-11 w-11 shrink-0 place-items-center rounded-full text-warmgrey active:bg-champagne/50"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {notice ? (
        <p role="status" className="mt-3 text-sm font-medium text-settled">
          {notice}
        </p>
      ) : null}

      {said ? (
        <p role="status" className="mt-3 text-sm font-medium text-settled">
          {said}
        </p>
      ) : null}

      {load.kind === "loading" ? (
        <p className="py-16 text-center text-sm tracking-widest text-warmgrey uppercase">
          {t("pf.loading")}
        </p>
      ) : load.kind === "fault" ? (
        <div className="py-10 text-center">
          <p className="text-sm font-medium text-destructive">{t("pf.unreachable")}</p>
          {board ? (
            <p className="mt-2 text-xs text-warmgrey">
              {t("pf.lastBoard", { date: formatRateStamp(board, t.lang) })}
            </p>
          ) : null}
          <AppButton variant="quiet" className="mt-6" onClick={() => setAttempt((n) => n + 1)}>
            <RefreshCcw className="h-4 w-4" aria-hidden="true" />
            {t("kept.checkAgain")}
          </AppButton>
        </div>
      ) : (
        <>
          <div className="mt-5">
            <Kept
              stale={rates.stale}
              loading={rates.loading}
              savedAt={rates.savedAt}
              refresh={rates.refresh}
            />
          </div>
          <div className="my-5 flex gap-2">
            <AppButton
              className="flex-1 px-3"
              onClick={() => open({ to: "add", kind: "purchase" })}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("pf.addPurchase")}
            </AppButton>
            {canSell ? (
              <AppButton
                variant="quiet"
                className="flex-1 px-3"
                onClick={() => open({ to: "add", kind: "sale" })}
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
                {t("pf.recordSale")}
              </AppButton>
            ) : null}
          </div>
          <Book
            entries={load.mine?.entries ?? []}
            board={board}
            onOpen={(id) => open({ to: "entry", id })}
            onAll={() => open({ to: "book" })}
            onAnalytics={() => open({ to: "analytics" })}
          />
          <DeleteAccount
            hasLedger={hasLedger}
            onDeleted={(scope) => {
              onDeleted(scope);
              if (scope === "portfolio") setAttempt((n) => n + 1);
            }}
          />
        </>
      )}
    </div>
  );
}

function Book({
  entries,
  board,
  onOpen,
  onAll,
  onAnalytics,
}: {
  entries: PortfolioEntry[];
  board: RateSnapshot | undefined;
  onOpen: (id: string) => void;
  onAll: () => void;
  onAnalytics: () => void;
}) {
  const t = useT();

  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-gold/25 bg-white p-6 text-center">
        <p className="text-sm text-warmgrey">{t("pf.empty")}</p>
      </div>
    );
  }

  const summary = summarise(entries, board);
  const held = summary.holdings.filter((h) => h.grams > 0);
  const recent = sortEntries(entries).reverse().slice(0, 5);

  return (
    <>
      <Headline summary={summary} board={board} />

      {summary.inconsistent ? (
        <p role="alert" className="mt-3 text-sm font-medium text-destructive">
          {t("pf.inconsistent")}
        </p>
      ) : null}

      <dl className="mt-4 grid grid-cols-2 gap-2">
        <Figure label={t("pf.holdings")} wide>
          <Grams grams={summary.grams} />
          <span className="mt-0.5 block text-xs text-warmgrey">
            <Tola grams={summary.grams} />
          </span>
        </Figure>
        <Figure label={t("pf.cost")}>
          <span dir="ltr">{formatLedgerPKR(summary.costBasisPkr)}</span>
        </Figure>
        <Figure label={t("pf.realised")}>
          <Signed amount={summary.realisedPkr} />
        </Figure>
      </dl>

      {held.length > 0 ? (
        <>
          <Heading>{t("pf.byPurity")}</Heading>
          <ul className="card-lift-sm divide-y divide-gold/15 overflow-hidden rounded-2xl border border-gold/20 bg-white">
            {held.map((h) => (
              <li key={h.purity} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="nums font-semibold text-ink" dir="ltr">
                    {h.purity}
                  </span>
                  <span className="nums text-sm text-ink">
                    {h.marketValuePkr === null ? (
                      "—"
                    ) : (
                      <span dir="ltr">
                        {h.estimated ? "≈ " : ""}
                        {formatLedgerPKR(h.marketValuePkr)}
                      </span>
                    )}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-3 text-xs text-warmgrey">
                  <span className="nums">
                    <Grams grams={h.grams} /> · <Tola grams={h.grams} />
                  </span>
                  {h.unrealisedPkr === null ? null : <Signed amount={h.unrealisedPkr} />}
                </div>
                {h.averageCostPerTolaPkr === null ? null : (
                  <p className="nums mt-0.5 text-xs text-warmgrey">
                    {t("pf.costPerTola", {
                      amount: formatLedgerPKR(h.averageCostPerTolaPkr),
                    })}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <Heading>{t("pf.recent")}</Heading>
      <ul className="card-lift-sm divide-y divide-gold/15 overflow-hidden rounded-2xl border border-gold/20 bg-white">
        {recent.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              onClick={() => onOpen(entry.id)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start active:bg-champagne/40"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  {entry.is_adjustment
                    ? t("pf.adjusted")
                    : entry.kind === "sale"
                      ? t("pf.sold")
                      : t("pf.bought")}
                </p>
                {/* Each part isolated, so the line's direction cannot carry a
                  date's digits away from its month. */}
                <p className="nums text-xs text-warmgrey">
                  <bdi>
                    {t.lang === "ur"
                      ? ledgerDayUrdu(entry.happened_on)
                      : ledgerDay(entry.happened_on)}
                  </bdi>
                  {" · "}
                  <bdi dir="ltr">{entry.purity}</bdi>
                  {" · "}
                  <Grams grams={Number(entry.weight_g)} />
                </p>
              </div>
              <span
                className={cn(
                  "nums shrink-0 text-sm",
                  entry.kind === "sale" ? "text-settled" : "text-ink",
                )}
                dir="ltr"
              >
                {formatLedgerPKR(
                  Number(entry.kind === "sale" ? entry.amount_paid_pkr : entry.total_cost_pkr),
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex gap-2">
        <AppButton variant="quiet" className="flex-1" onClick={onAll}>
          <ListOrdered className="h-4 w-4" aria-hidden="true" />
          {t("pf.allEntries")}
        </AppButton>
        <AppButton variant="quiet" className="flex-1" onClick={onAnalytics}>
          <ChartLine className="h-4 w-4" aria-hidden="true" />
          {t("pf.analytics")}
        </AppButton>
      </div>
    </>
  );
}

/**
 * The value, on the rate board's own emerald like the ledger's balance card:
 * the figure the screen exists for, with the board it was taken from beside it.
 */
function Headline({
  summary,
  board,
}: {
  summary: PortfolioSummary;
  board: RateSnapshot | undefined;
}) {
  const t = useT();
  const age = board ? rateAgeNote(board, new Date(), t.lang) : undefined;

  const why = !board
    ? t("pf.noBoard")
    : summary.unpriced.length > 0
      ? t("pf.unpriced", { list: summary.unpriced.join(", ") })
      : null;

  return (
    <section className="aurora relative overflow-hidden rounded-3xl bg-gradient-to-br from-rate-emerald via-rate-forest to-primary-deep p-5 text-rate-ivory shadow-[0_14px_30px_-18px_oklch(0.16_0.035_160/0.7)] rtl:bg-gradient-to-bl">
      <div
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-light to-transparent"
        aria-hidden="true"
      />
      <div className="relative">
        <div className="flex items-center gap-2">
          <p className="text-[10px] font-semibold tracking-[0.2em] text-champagne/70 uppercase">
            {t("pf.value")}
          </p>
          {summary.estimated.length > 0 && summary.marketValuePkr !== null ? (
            <span className="rounded-full bg-gold-light/20 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-gold-light uppercase">
              {t("pf.estimate")}
            </span>
          ) : null}
        </div>

        <p className="nums mt-1 font-display text-[2.25rem] leading-tight font-light text-gold-light">
          {summary.marketValuePkr === null ? (
            "—"
          ) : (
            <RollingFigure text={formatLedgerPKR(summary.marketValuePkr)} />
          )}
        </p>

        {summary.unrealisedPkr !== null ? (
          <p className="nums mt-1 text-sm">
            <span className="text-champagne/70">{t("pf.unrealised")} </span>
            <Signed amount={summary.unrealisedPkr} onGreen />
            {summary.returnPct === null ? null : (
              <span className={cn("ms-1.5", toneOnGreen(summary.returnPct))} dir="ltr">
                ({percent(summary.returnPct)})
              </span>
            )}
          </p>
        ) : why ? (
          <p className="mt-1 text-sm text-champagne/80">{why}</p>
        ) : null}

        {board ? (
          <p className="mt-4 border-t border-white/10 pt-3 text-xs text-champagne/70">
            {t("pf.valuedAt", { stamp: formatRateStamp(board, t.lang) })}
            {age ? <span className="mt-1 block">{age}</span> : null}
          </p>
        ) : null}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Deleting the account
// ---------------------------------------------------------------------------

function DeleteAccount({
  hasLedger,
  onDeleted,
}: {
  hasLedger: boolean;
  onDeleted: (scope: DeletedScope) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState<string | null>(null);
  const t = useT();

  if (!open) {
    return (
      <AppButton variant="quiet" className="mt-10" onClick={() => setOpen(true)}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        {t("pf.delete")}
      </AppButton>
    );
  }

  async function confirm() {
    setBusy(true);
    setFault(null);
    try {
      const scope = await deletePortfolioAccount();
      setOpen(false);
      onDeleted(scope);
    } catch (e) {
      setFault(e instanceof Error ? ledgerProblem(e.message, t.lang) : t("acct.signInFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-10 rounded-2xl border border-destructive/30 bg-white p-4">
      <p className="text-sm font-medium text-ink">{t("pf.deleteWarning")}</p>
      {hasLedger ? <p className="mt-1 text-sm text-warmgrey">{t("pf.deleteKeepsLedger")}</p> : null}

      {fault ? (
        <p role="alert" className="mt-2 text-xs font-medium text-destructive">
          {fault}
        </p>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <AppButton variant="danger" disabled={busy} onClick={() => void confirm()} className="px-3">
          {busy ? t("pf.deleting") : t("pf.deleteYes")}
        </AppButton>
        <AppButton variant="quiet" disabled={busy} onClick={() => setOpen(false)} className="px-3">
          {t("pf.cancel")}
        </AppButton>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-7 mb-2.5 flex items-center gap-3">
      <h2 className="text-[10px] font-semibold tracking-[0.25em] text-gold-deep uppercase">
        {children}
      </h2>
      <span
        className="h-px flex-1 bg-gradient-to-r from-gold/40 to-transparent rtl:bg-gradient-to-l"
        aria-hidden="true"
      />
    </div>
  );
}

/*
 * Two across, not three: a phone's third of the row is some eighty pixels, and
 * a cost of Rs. 1,234,567.89 is a hundred, so the figure broke between its
 * digits. The weight is short and takes the whole first row.
 */
function Figure({
  label,
  wide = false,
  children,
}: {
  label: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl border border-gold/20 bg-white px-3 py-3 ${wide ? "col-span-2" : ""}`}
    >
      <dt className="text-[10px] font-semibold tracking-[0.15em] text-gold-deep uppercase">
        {label}
      </dt>
      <dd className="nums mt-1 text-sm font-medium break-words text-ink">{children}</dd>
    </div>
  );
}

function Grams({ grams }: { grams: number }) {
  const t = useT();
  return (
    <span className="inline-flex items-baseline gap-1">
      <span dir="ltr" className="nums">
        {Number.isFinite(grams) ? grams.toFixed(3) : "—"}
      </span>
      <span>{t.lang === "ur" ? "گرام" : "g"}</span>
    </span>
  );
}

function Tola({ grams }: { grams: number }) {
  const t = useT();
  const tola = grams / TOLA_IN_GRAMS;
  return (
    <span className="inline-flex items-baseline gap-1">
      <span dir="ltr" className="nums">
        {Number.isFinite(tola) ? tola.toFixed(3) : "—"}
      </span>
      <span>{t.lang === "ur" ? "تولہ" : "tola"}</span>
    </span>
  );
}

/** A rupee figure with its sign, which formatLedgerPKR leaves off. */
function Signed({ amount, onGreen = false }: { amount: number; onGreen?: boolean }) {
  const sign = amount > 0 ? "+ " : amount < 0 ? "− " : "";
  return (
    <span className={onGreen ? toneOnGreen(amount) : tone(amount)} dir="ltr">
      {sign}
      {formatLedgerPKR(amount)}
    </span>
  );
}

function tone(value: number): string {
  return value > 0 ? "text-settled" : value < 0 ? "text-destructive" : "text-ink";
}

function toneOnGreen(value: number): string {
  return value > 0
    ? "text-[oklch(0.84_0.11_160)]"
    : value < 0
      ? "text-[oklch(0.8_0.12_15)]"
      : "text-rate-ivory";
}

function percent(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(2)}%`;
}
