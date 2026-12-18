import {
  Banknote,
  Bell,
  Check,
  ChevronDown,
  DoorOpen,
  Fingerprint,
  Languages,
  Palette,
  Target,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  aimTarget,
  GAIN_MARKS,
  NO_PORTFOLIO_ALERTS,
  NO_PUSH,
  portfolioAlertStatus,
  portfolioWants,
  pushStatus,
  RATE_TARGET_KARATS,
  setPortfolioAlerts,
  setPushPreferences,
  watchSignedIn,
  type GainMark,
  type PortfolioAlerts,
  type PushPrefs,
  type PushStatus,
  type RateAlertMode,
  type RateTargetKarat,
} from "@/lib/push";
import { rateFor, type RateSnapshot } from "@/lib/rates";
import { cn } from "@/lib/utils";

import { AppButton } from "../components/AppButton";
import { Switch } from "../components/Switch";
import {
  checkFingerprint,
  fingerprintReady,
  setLockWanted,
  useLedgerLock,
} from "../lib/fingerprint-lock";
import { useRate } from "../components/Money";
import type { Cached } from "../lib/cache";
import type { Foreign } from "../lib/money";
import {
  updateSettings,
  useSettings,
  type Currency,
  type Start,
  type Theme,
} from "../lib/settings";
import { dateLocale, setLang, type Lang, type Translate } from "@/lib/i18n";

import { useT, type AppKey } from "../lib/strings";

/**
 * The app, the way one customer wants it.
 *
 * Three things, and each is here because it is a real difference between two
 * people holding the same phone: one reads in the dark, one thinks in dollars
 * because the money comes from abroad, and one wants to be told every time the
 * rate moves while another wants one notification a day and no more.
 *
 * It is in the drawer rather than on the bar for the reason the drawer gives
 * for everything in it: a screen somebody goes to once and is then finished
 * with. Every choice takes effect as it is tapped — there is no Save, because
 * a settings screen with a Save button is a settings screen where half the
 * changes are lost to the back button.
 */
export function SettingsScreen({ rates }: { rates: Cached<RateSnapshot> }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (id: string) => setOpen((current) => (current === id ? null : id));

  return (
    <div className="px-4 pt-6 pb-10">
      <h1 className="font-display text-2xl font-light tracking-wide text-primary">
        {t("settings.title")}
      </h1>
      <div className="hairline mt-5 max-w-24" />

      {/* Each section rises in turn, and wears its own gem on its icon (index.css). */}
      <Folds.Provider value={{ open, toggle }}>
        <div className="stagger gem-list mt-7 grid gap-4">
          <Language />
          <Notifications board={rates.data} />
          <Security />
          <StartScreen />
          <Appearance />
          <Money />
        </div>
      </Folds.Provider>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The pieces every section is built from
// ---------------------------------------------------------------------------

/**
 * Which section is open. One at a time, so the screen is a short list of
 * what is set, and opening one tidies the last away.
 */
const Folds = createContext<{ open: string | null; toggle: (id: string) => void }>({
  open: null,
  toggle: () => {},
});

/** How long a section takes to open: --fold-ms in index.css. */
const FOLD_MS = 460;

/**
 * A section of the screen, folded down to one line until it is tapped.
 *
 * Closed, the line says what is set, so the whole screen can be read without
 * opening anything. Open, the choices drift down into place in the section's
 * own gem colour (index.css, "Settings, a section at a time"). A section that
 * opens partly off the screen is brought into view once it has finished
 * opening, not while it is still growing.
 */
function Section({
  icon: Icon,
  title,
  summary,
  children,
}: {
  icon: LucideIcon;
  title: string;
  summary?: string | undefined;
  children: ReactNode;
}) {
  const { open, toggle } = useContext(Folds);
  const id = useId();
  const isOpen = open === id;
  const self = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(
      () => {
        const box = self.current?.getBoundingClientRect();
        if (!box) return;
        if (box.top < 72 || box.bottom > window.innerHeight - 96) {
          self.current?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
        }
      },
      still ? 0 : FOLD_MS,
    );
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  return (
    <section
      ref={self}
      data-open={isOpen}
      className="fold-card card-lift scroll-mt-24 overflow-hidden rounded-2xl border border-gold/15 bg-white"
    >
      <h2>
        <button
          type="button"
          id={`${id}-head`}
          aria-expanded={isOpen}
          aria-controls={`${id}-body`}
          onClick={() => toggle(id)}
          className="fold-head relative flex w-full items-center gap-3 px-5 py-4 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 focus-visible:ring-inset active:bg-champagne/30"
        >
          <span className="fold-chip gem-chip grid h-10 w-10 shrink-0 place-items-center rounded-full">
            <Icon className="h-[18px] w-[18px]" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-xl font-light tracking-wide text-primary">
              {title}
            </span>
            {summary ? (
              <span className="fold-summary mt-0.5 block truncate font-sans text-xs text-warmgrey">
                {summary}
              </span>
            ) : null}
          </span>
          <span className="fold-turn grid h-8 w-8 shrink-0 place-items-center rounded-full">
            <ChevronDown className="h-[18px] w-[18px]" aria-hidden />
          </span>
          <span className="fold-sheen" aria-hidden />
        </button>
      </h2>

      <div
        id={`${id}-body`}
        role="region"
        aria-labelledby={`${id}-head`}
        className="fold"
        inert={!isOpen}
      >
        <div className="fold-inner">
          <div className="border-t border-gold/20">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** The small capitals over a group of choices inside a section. */
function GroupLabel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="px-5 pt-4 text-[10px] tracking-widest text-warmgrey uppercase">
      {children}
    </p>
  );
}

/** What a section has to say for itself, under its choices. */
function Note({ children, tone = "quiet" }: { children: ReactNode; tone?: "quiet" | "problem" }) {
  return (
    <p
      className={cn(
        "px-5 pb-5 text-xs leading-relaxed",
        tone === "problem" ? "text-destructive" : "text-warmgrey",
      )}
      {...(tone === "problem" ? { role: "alert" } : {})}
    >
      {children}
    </p>
  );
}

type Choice<T extends string> = { id: T; label: string; detail?: string; lang?: string };

/**
 * One of several, as a list of rows.
 *
 * Rows rather than a segmented control, because every choice on this screen
 * needs a sentence saying what it will actually do — "Every change" means
 * nothing until it says how many notifications that is — and a segment has
 * room for one word. Each row is the full width of the card and at least 56px
 * tall, which is a target a thumb cannot miss.
 *
 * Real radio semantics: a screen reader says "Once a day, radio button, 2 of
 * 3, checked", which is the whole of what the row means.
 */
function Choices<T extends string>({
  labelledBy,
  choices,
  value,
  disabled,
  compact,
  onChange,
}: {
  labelledBy: string;
  choices: ReadonlyArray<Choice<T>>;
  value: T;
  disabled?: boolean;
  /**
   * Shorter rows, for a list of eleven. Still 44px, which is the floor for a
   * thumb; a choice with no sentence under it does not need the rest.
   */
  compact?: boolean;
  onChange: (next: T) => void;
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="px-2.5 py-2">
      {choices.map((choice) => {
        const chosen = choice.id === value;

        return (
          <button
            key={choice.id}
            type="button"
            role="radio"
            aria-checked={chosen}
            disabled={disabled}
            onClick={() => {
              if (!chosen) onChange(choice.id);
            }}
            className={cn(
              "flex w-full items-center gap-3.5 rounded-xl px-2.5 text-start transition-colors active:bg-champagne/40 disabled:opacity-60",
              compact && !choice.detail ? "min-h-11 py-2" : "min-h-14 py-3",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors",
                chosen ? "border-gold bg-gold text-primary" : "border-warmgrey/50",
              )}
            >
              {chosen ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
            </span>

            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-ink" lang={choice.lang}>
                {choice.label}
              </span>
              {choice.detail ? (
                <span className="mt-0.5 block text-xs leading-relaxed text-warmgrey">
                  {choice.detail}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * One of many, as a single field.
 *
 * For the currency, whose eleven rows made the longest card on the screen for
 * a choice a customer makes once. The phone's own picker, like every other
 * dropdown in the app, so it scrolls and reads right to left without help.
 * A choice's sentence has nowhere to go in a picker; the caller says it
 * underneath instead.
 */
function Dropdown<T extends string>({
  labelledBy,
  choices,
  value,
  disabled,
  onChange,
}: {
  labelledBy: string;
  choices: ReadonlyArray<Choice<T>>;
  value: T;
  disabled?: boolean;
  onChange: (next: T) => void;
}) {
  return (
    <div className="px-5 pt-2 pb-4">
      <div className="relative">
        <select
          aria-labelledby={labelledBy}
          value={value}
          disabled={disabled}
          onChange={(e) => {
            const next = choices.find((choice) => choice.id === e.target.value);
            if (next) onChange(next.id);
          }}
          className="h-12 w-full appearance-none rounded-xl border border-gold/25 bg-white ps-4 pe-11 text-sm font-medium text-ink transition-colors outline-none focus:border-gold disabled:opacity-60"
        >
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute end-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gold-deep"
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

function rateChoices(t: Translate<AppKey>): ReadonlyArray<Choice<RateAlertMode>> {
  return [
    { id: "every", label: t("settings.every"), detail: t("settings.everyDetail") },
    { id: "daily", label: t("settings.daily"), detail: t("settings.dailyDetail") },
    { id: "off", label: t("settings.off"), detail: t("settings.offDetail") },
  ];
}

// ---------------------------------------------------------------------------
// Language
// ---------------------------------------------------------------------------

/**
 * English or Urdu, first on the screen.
 *
 * Each choice is written in its own language, so somebody who cannot read the
 * one the app is in can still find theirs. It takes effect as it is tapped,
 * like everything else here: the whole app turns, right-to-left in Urdu.
 */
function Language() {
  const t = useT();
  const choices: ReadonlyArray<Choice<Lang>> = [
    { id: "en", label: "English", lang: "en" },
    { id: "ur", label: "اردو", lang: "ur" },
  ];

  return (
    <Section
      icon={Languages}
      title={t("settings.language")}
      summary={t.lang === "ur" ? "اردو" : "English"}
    >
      <GroupLabel id="settings-language">{t("settings.languageLabel")}</GroupLabel>
      <Choices
        labelledBy="settings-language"
        choices={choices}
        value={t.lang}
        onChange={(next) => setLang(next)}
      />
      <Note>{t("settings.languageNote")}</Note>
    </Section>
  );
}

/**
 * What the shop may send this phone.
 *
 * First on the screen, because it is the setting with consequences outside the
 * app: the other two change what somebody sees when they choose to look, and
 * this one decides whether their phone lights up on its own.
 *
 * Nothing is switched in the interface until the shop has actually been told.
 * The rows are held still while the answer is on its way, and what they then
 * show is what the shop holds — so a choice that failed on one bar of signal
 * snaps back and says so, rather than sitting there looking chosen while no
 * notification ever arrives. A setting that lies about being on is worse than
 * one that is off.
 */
function Notifications({ board }: { board: RateSnapshot | undefined }) {
  const [status, setStatus] = useState<PushStatus>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const t = useT();

  /*
   * The two about the customer's own gold. Offered only to somebody signed
   * in, since they tie this phone to that person's gold record, and kept
   * apart from the board's choices above: a phone can have either without
   * the other.
   */
  const [signedIn, setSignedIn] = useState(false);
  const [gold, setGold] = useState<PortfolioAlerts>(NO_PORTFOLIO_ALERTS);
  const [goldBusy, setGoldBusy] = useState(false);
  const [goldFailed, setGoldFailed] = useState(false);

  useEffect(() => watchSignedIn(setSignedIn), []);

  useEffect(() => {
    if (!signedIn) {
      setGold(NO_PORTFOLIO_ALERTS);
      return;
    }

    let cancelled = false;
    void portfolioAlertStatus()
      .then(({ alerts, lang }) => {
        if (cancelled) return;
        setGold(alerts);
        // Asked for in the other language: said again in this one, quietly.
        if (lang && lang !== t.lang && portfolioWants(alerts)) {
          void setPortfolioAlerts(alerts, t.lang).catch(() => {});
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [signedIn, t.lang]);

  const changeGold = async (next: PortfolioAlerts) => {
    setGoldBusy(true);
    setGoldFailed(false);

    try {
      const result = await setPortfolioAlerts(next, t.lang);
      setGold(result.alerts);
      if (result.state === "blocked") setStatus({ state: "blocked", prefs: NO_PUSH });
      setGoldFailed(result.state === "ready" && !result.saved);
    } catch {
      setGoldFailed(true);
    } finally {
      setGoldBusy(false);
    }
  };

  const tied = signedIn && portfolioWants(gold);

  const check = () => {
    void pushStatus()
      .then(setStatus)
      .catch(() => setStatus({ state: "unsupported", prefs: NO_PUSH }));
  };

  useEffect(() => {
    let cancelled = false;

    void pushStatus()
      .then((next) => {
        if (!cancelled) setStatus(next);
      })
      .catch(() => {
        if (!cancelled) setStatus({ state: "unsupported", prefs: NO_PUSH });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const change = async (next: PushPrefs) => {
    setBusy(true);
    setFailed(false);

    try {
      const result = await setPushPreferences(next);
      setStatus({ state: result.state, prefs: result.prefs });
      // Blocked says its own piece below; this line is for a save that should
      // have worked and did not.
      setFailed(result.state === "ready" && !result.saved);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      icon={Bell}
      title={t("settings.notifications")}
      summary={
        status?.state === "ready"
          ? `${t("settings.goldRate")}: ${rateChoices(t).find((c) => c.id === status.prefs.rate)?.label ?? ""}`
          : undefined
      }
    >
      {status === undefined ? (
        <p className="px-5 py-5 text-sm text-warmgrey" aria-live="polite">
          {t("settings.checking")}
        </p>
      ) : status.state === "unsupported" ? (
        <p className="px-5 py-5 text-sm leading-relaxed text-warmgrey">
          {t("settings.unsupported")}
        </p>
      ) : status.state === "blocked" ? (
        <div className="px-5 py-5">
          <p className="text-sm leading-relaxed text-ink">{t("settings.blocked")}</p>
          <p className="mt-2 text-xs leading-relaxed text-warmgrey">{t("settings.blockedHow")}</p>
          <AppButton variant="quiet" className="mt-4" onClick={check}>
            {t("settings.allowed")}
          </AppButton>
        </div>
      ) : (
        <>
          <GroupLabel id="settings-rate-alerts">{t("settings.goldRate")}</GroupLabel>
          <Choices
            labelledBy="settings-rate-alerts"
            choices={rateChoices(t)}
            value={status.prefs.rate}
            disabled={busy}
            onChange={(rate) => void change({ ...status.prefs, rate })}
          />

          <div className="mx-5 border-t border-gold/15" />

          <Switch
            label={t("settings.newPieces")}
            detail={t("settings.newPiecesDetail")}
            on={status.prefs.pieces}
            disabled={busy}
            onChange={(pieces) => void change({ ...status.prefs, pieces })}
          />

          <div className="mx-5 border-t border-gold/15" />

          <GroupLabel id="settings-target">{t("settings.target")}</GroupLabel>
          <RateTargetRows
            prefs={status.prefs}
            board={board}
            busy={busy}
            onChange={(next) => void change(next)}
          />

          {signedIn ? (
            <>
              <div className="mx-5 border-t border-gold/15" />

              <GroupLabel id="settings-your-gold">{t("settings.yourGold")}</GroupLabel>
              <Switch
                label={t("settings.weekly")}
                detail={t("settings.weeklyDetail")}
                on={gold.weekly}
                disabled={busy || goldBusy}
                onChange={(weekly) => void changeGold({ ...gold, weekly })}
              />

              <p id="settings-gain" className="px-5 pt-2 text-sm font-medium text-ink">
                {t("settings.gainMark")}
              </p>
              <Dropdown
                labelledBy="settings-gain"
                choices={gainChoices(t)}
                value={gold.gainMark === null ? "off" : (String(gold.gainMark) as GainChoice)}
                disabled={busy || goldBusy}
                onChange={(id) =>
                  void changeGold({
                    ...gold,
                    gainMark: id === "off" ? null : (Number(id) as GainMark),
                  })
                }
              />
              {gold.gainMark !== null ? (
                <p className="-mt-2 px-5 pb-2 text-xs text-warmgrey">{t("settings.gainEach")}</p>
              ) : null}
            </>
          ) : null}

          {failed || goldFailed ? (
            <Note tone="problem">{t("settings.saveFailed")}</Note>
          ) : (
            <Note>
              {busy || goldBusy
                ? t("settings.telling")
                : tied
                  ? t("settings.tied")
                  : t("settings.nothingElse")}
            </Note>
          )}
        </>
      )}
    </Section>
  );
}

type GainChoice = "off" | `${GainMark}`;

/** Off, or one of the marks: what was paid, or so far over it. */
function gainChoices(t: Translate<AppKey>): ReadonlyArray<Choice<GainChoice>> {
  return [
    { id: "off", label: t("settings.gainOff") },
    ...GAIN_MARKS.map((mark): Choice<GainChoice> => ({
      id: `${mark}`,
      label: mark === 0 ? t("settings.gainCost") : t("settings.gainOver", { pct: String(mark) }),
    })),
  ];
}

/** Whole rupees, grouped the way the board writes them. */
function rupees(pkr: number): string {
  return Math.round(pkr).toLocaleString("en-US");
}

/**
 * One figure this phone is waiting for, or the way to set it.
 *
 * Which way the rate has to go is not asked: a figure under today's board is
 * "tell me when it falls to this", one over it "when it rises to this", and
 * the line under the field says which before anything is set. A figure the
 * board is already at has nothing to wait for and cannot be set.
 */
function RateTargetRows({
  prefs,
  board,
  busy,
  onChange,
}: {
  prefs: PushPrefs;
  board: RateSnapshot | undefined;
  busy: boolean;
  onChange: (next: PushPrefs) => void;
}) {
  const t = useT();
  const [karat, setKarat] = useState<RateTargetKarat>(prefs.target?.karat ?? "22K");
  const [typed, setTyped] = useState("");

  const { target } = prefs;
  if (target) {
    return (
      <div className="px-5 pt-2 pb-4">
        <div className="flex items-center gap-3">
          <Target className="h-4 w-4 shrink-0 text-gold-deep" aria-hidden />
          <p className="nums min-w-0 flex-1 text-sm font-medium text-ink">
            {t(target.direction === "below" ? "settings.targetBelow" : "settings.targetAbove", {
              karat: target.karat,
              amount: rupees(target.pkr),
            })}
          </p>
          <AppButton
            variant="quiet"
            className="w-auto shrink-0 px-4 py-2"
            disabled={busy}
            onClick={() => {
              setTyped("");
              onChange({ ...prefs, target: null });
            }}
          >
            {t("settings.targetRemove")}
          </AppButton>
        </div>
        <p className="mt-1.5 text-xs text-warmgrey">{t("settings.targetEach")}</p>
      </div>
    );
  }

  const today = rateFor(board, karat)?.perTola;
  const digits = typed.replace(/\D/g, "");
  const figure = Number(digits);
  const aim = digits && today ? aimTarget(karat, figure, today) : null;

  const said =
    !digits || !today
      ? null
      : aim
        ? t(aim.direction === "below" ? "settings.targetFalls" : "settings.targetRises", { karat })
        : figure === Math.round(today)
          ? t("settings.targetSame")
          : t("settings.targetInvalid");

  return (
    <>
      <Choices
        labelledBy="settings-target"
        choices={RATE_TARGET_KARATS.map((id) => ({ id, label: id }))}
        value={karat}
        disabled={busy}
        compact
        onChange={setKarat}
      />
      <div className="px-5 pb-4">
        <label htmlFor="settings-target-pkr" className="block text-xs text-warmgrey">
          {t("settings.targetAmount")}
          {" · "}
          <span className="nums">
            {today
              ? t("settings.targetToday", { amount: rupees(today) })
              : t("settings.targetNoBoard")}
          </span>
        </label>
        <div className="mt-2 flex gap-2">
          <div className="relative min-w-0 flex-1" dir="ltr">
            <span className="pointer-events-none absolute inset-y-0 left-4 grid place-items-center text-sm text-ink/60">
              Rs.
            </span>
            <input
              id="settings-target-pkr"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="0"
              disabled={busy || !today}
              aria-describedby={said ? "settings-target-said" : undefined}
              className="nums h-12 w-full rounded-xl border border-gold/25 bg-white pr-4 pl-12 text-base text-ink outline-none transition-colors focus:border-gold disabled:opacity-60"
            />
          </div>
          <AppButton
            className="h-12 w-auto shrink-0"
            disabled={busy || !aim}
            onClick={() => {
              if (aim) onChange({ ...prefs, target: aim });
            }}
          >
            {t("settings.targetSet")}
          </AppButton>
        </div>
        {said ? (
          <p
            id="settings-target-said"
            className={cn("mt-1.5 text-xs", aim ? "text-warmgrey" : "text-destructive")}
          >
            {said}
          </p>
        ) : null}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Start screen
// ---------------------------------------------------------------------------
// Security
// ---------------------------------------------------------------------------

/**
 * The fingerprint lock on Mera hisaab (lib/fingerprint-lock.ts).
 *
 * Shown where the phone can check a fingerprint, and wherever the lock is
 * already on, so it can always be found again to turn off. On takes a tap.
 * Off takes the fingerprint, or anybody holding the phone could undo it here;
 * a phone that can no longer check one lets it go, since Mera hisaab then asks
 * for the PIN anyway.
 */
function Security() {
  const { wanted } = useLedgerLock();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = useState(false);
  const t = useT();

  useEffect(() => {
    let live = true;
    void fingerprintReady().then((can) => {
      if (live) setReady(can);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!ready && !wanted) return null;

  async function change(next: boolean) {
    setKept(false);
    if (next) {
      setLockWanted(true);
      return;
    }
    if (!ready) {
      setLockWanted(false);
      return;
    }
    setBusy(true);
    const answer = await checkFingerprint({
      title: t("settings.lockOffPrompt"),
      cancel: t("pf.cancel"),
    });
    setBusy(false);
    if (answer === "ok") setLockWanted(false);
    else setKept(true);
  }

  return (
    <Section
      icon={Fingerprint}
      title={t("settings.security")}
      summary={`${t("settings.lock")}: ${wanted ? t("settings.lockOn") : t("settings.lockOff")}`}
    >
      <Switch
        label={t("settings.lock")}
        detail={t("settings.lockDetail")}
        on={wanted}
        disabled={busy}
        onChange={(next) => void change(next)}
      />
      {kept ? <Note tone="problem">{t("settings.lockKept")}</Note> : null}
    </Section>
  );
}

// ---------------------------------------------------------------------------

function startChoices(t: Translate<AppKey>): ReadonlyArray<Choice<Start>> {
  return [
    { id: "home", label: t("settings.startHome"), detail: t("settings.startHomeDetail") },
    { id: "rate-local", label: t("settings.startLocal"), detail: t("settings.startLocalDetail") },
    {
      id: "rate-international",
      label: t("settings.startIntl"),
      detail: t("settings.startIntlDetail"),
    },
  ];
}

/**
 * Which screen the app opens on.
 *
 * For the customer who opens the app for one figure: they can land on it
 * rather than tap through the front door every time. It is read when the app
 * starts, so it takes effect from the next opening, and the Rates tab opens on
 * the board chosen here too.
 */
function StartScreen() {
  const { start } = useSettings();
  const t = useT();

  return (
    <Section
      icon={DoorOpen}
      title={t("settings.start")}
      summary={startChoices(t).find((c) => c.id === start)?.label}
    >
      <GroupLabel id="settings-start">{t("settings.startLabel")}</GroupLabel>
      <Choices
        labelledBy="settings-start"
        choices={startChoices(t)}
        value={start}
        onChange={(next) => updateSettings({ start: next })}
      />
      <Note>{t("settings.startNote")}</Note>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Appearance
// ---------------------------------------------------------------------------

function themeChoices(t: Translate<AppKey>): ReadonlyArray<Choice<Theme>> {
  return [
    { id: "light", label: t("settings.light") },
    { id: "dark", label: t("settings.dark") },
    { id: "phone", label: t("settings.phone"), detail: t("settings.phoneDetail") },
  ];
}

function Appearance() {
  const { theme } = useSettings();
  const t = useT();

  return (
    <Section
      icon={Palette}
      title={t("settings.appearance")}
      summary={themeChoices(t).find((c) => c.id === theme)?.label}
    >
      <GroupLabel id="settings-theme">{t("settings.theme")}</GroupLabel>
      <Choices
        labelledBy="settings-theme"
        choices={themeChoices(t)}
        value={theme}
        onChange={(next) => updateSettings({ theme: next })}
      />
      <Note>{t("settings.themeNote")}</Note>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Currency
// ---------------------------------------------------------------------------

/**
 * The ten, in the order a customer in Mandi Bahauddin would look for them:
 * the dollar, then the Gulf, where most of the town's family abroad earns,
 * then Britain and Europe, then the rest.
 */
const FOREIGN: readonly Foreign[] = [
  "USD",
  "SAR",
  "AED",
  "QAR",
  "KWD",
  "OMR",
  "GBP",
  "EUR",
  "CAD",
  "AUD",
];

function currencyChoices(t: Translate<AppKey>): ReadonlyArray<Choice<Currency>> {
  return [
    { id: "PKR", label: t("settings.pkrOnly"), detail: t("settings.pkrDetail") },
    ...FOREIGN.map((id) => ({ id, label: t("settings.with", { name: t(`cur.${id}`), code: id }) })),
  ];
}

/**
 * Which money the figures are read in.
 *
 * Every choice but the first is "rupees, with" something, never the
 * something on its own. The shop sells in rupees; a screen that showed only a
 * pound figure would be showing a price nobody can be charged. So the rupee
 * figure never leaves, and the other currency is a line under it.
 *
 * Ten and no more, because each needs a real rate and the server fetches
 * those ten. The dollar is the interbank figure the international board
 * already carries; the other nine are that same dollar crossed with the day's
 * reference rate for each currency, from a dated source. A rate typed into
 * the app would be a made-up number wearing a currency sign.
 *
 * With a currency chosen, the note says what it was worked from, how old it
 * is, and what it is not. When no usable rate is on the phone it says that
 * instead, and every screen quietly shows rupees alone.
 */
function Money() {
  const { currency } = useSettings();
  const rate = useRate();
  const t = useT();
  const taken = (iso: string) => takenAt(iso, t.lang);

  return (
    <Section
      icon={Banknote}
      title={t("settings.currency")}
      summary={currencyChoices(t).find((c) => c.id === currency)?.label}
    >
      <GroupLabel id="settings-currency">{t("settings.showIn")}</GroupLabel>
      <Dropdown
        labelledBy="settings-currency"
        choices={currencyChoices(t)}
        value={currency}
        onChange={(next) => updateSettings({ currency: next })}
      />

      {currency === "PKR" ? (
        <Note>{t("settings.pkrDetail")}</Note>
      ) : rate ? (
        <Note>
          {rate.code === "USD"
            ? t.rich("settings.usdNote", {
                rate: <span className="nums font-semibold text-ink">Rs. {paisa(rate.pkr)}</span>,
                taken: taken(rate.dollar.at),
              })
            : t.rich("settings.crossNote", {
                rate: (
                  <span className="nums font-semibold text-ink">
                    {t("settings.crossRate", { rate: paisa(rate.pkr), code: rate.code })}
                  </span>
                ),
                dollar: paisa(rate.dollar.pkr),
                taken: taken(rate.dollar.at),
                day: onDay(rate.day, t),
              })}{" "}
          {t("settings.guide")}
        </Note>
      ) : (
        <Note>{t("settings.noRate", { code: currency })}</Note>
      )}
    </Section>
  );
}

/** A rate to the paisa, which is how the interbank dollar is quoted. */
function paisa(pkr: number): string {
  return pkr.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** The day of a cross, as a date and nothing else: it is a day's rate. */
function onDay(day: string | undefined, t: Translate<AppKey>): string {
  if (!day) return t("settings.theDay");
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(dateLocale(t.lang), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/**
 * When the rate was taken, in the phone's own time.
 *
 * hourCycle "h12", not hour12: see rateStampParts in lib/rates.ts. With en-GB,
 * Android's WebView reads `hour12: true` as the clock that runs 0 to 11 and
 * says "0:27 pm" for twenty-seven minutes past noon.
 */
function takenAt(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleString(dateLocale(lang), {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h12",
  });
}
