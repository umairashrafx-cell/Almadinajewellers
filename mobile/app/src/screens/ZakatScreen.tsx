import { ImageDown, Loader2, Plus, Share2, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { BUY_PURITIES, formatRateDate, type RateSnapshot, type WeightUnit } from "@/lib/rates";
import { renderZakatCard } from "@/lib/share-card";
import { SITE, formatPKR } from "@/lib/site";
import { cn } from "@/lib/utils";

import { AppButton } from "../components/AppButton";
import { Kept } from "../components/Kept";
import { RollingFigure } from "../components/RollingFigure";
import type { Cached } from "../lib/cache";
import { shareImage, shareText } from "../lib/share";
import { ZAKAT_AYAH } from "../lib/zakat-ayah";
import {
  GOLD_NISAB_TOLA,
  SILVER_NISAB_TOLA,
  readAmount,
  zakatFor,
  type ZakatResult,
} from "../lib/zakat";
import type { Translate } from "@/lib/i18n";
import { useSharedT } from "@/lib/strings/shared";

import { useT, type AppKey } from "../lib/strings";

/**
 * Zakat on what somebody owns, at the shop's rates.
 *
 * Gold and silver are valued off the same board as everything else in the
 * app, through the same functions the gold calculator uses; lib/zakat.ts does
 * the adding up and says why each rule is the rule. This screen only collects
 * the figures and says the answer back, in a form that can be sent to the
 * person who asked.
 *
 * Nothing typed here leaves the phone unless the customer shares it, and
 * nothing is kept once the screen is closed: a list of somebody's savings is
 * not something an app should hold on to without being asked.
 */

type GoldRow = { id: number; amount: string; unit: WeightUnit; purity: string };

const UNITS: { value: WeightUnit; label: AppKey }[] = [
  { value: "tola", label: "zakat.tola" },
  { value: "g", label: "zakat.grams" },
];

export function ZakatScreen({ rates }: { rates: Cached<RateSnapshot> }) {
  const id = useId();
  const t = useT();
  const [gold, setGold] = useState<GoldRow[]>([{ id: 0, amount: "", unit: "tola", purity: "22K" }]);
  const [silver, setSilver] = useState<{ amount: string; unit: WeightUnit }>({
    amount: "",
    unit: "tola",
  });
  const [money, setMoney] = useState({ cash: "", savings: "", stock: "", owed: "", debts: "" });

  const result = zakatFor(rates.data, {
    gold: gold.map((row) => ({
      amount: readAmount(row.amount),
      unit: row.unit,
      purity: row.purity,
    })),
    silver: { amount: readAmount(silver.amount), unit: silver.unit },
    cash: readAmount(money.cash),
    savings: readAmount(money.savings),
    stock: readAmount(money.stock),
    owed: readAmount(money.owed),
    debts: readAmount(money.debts),
  });

  if (!rates.data || !result) {
    return (
      <div className="grid min-h-[60vh] place-items-center px-6 text-center">
        <p className="max-w-xs text-sm leading-relaxed text-warmgrey">{t("zakat.needsRates")}</p>
      </div>
    );
  }

  const snapshot = rates.data;
  const setMoneyField = (key: keyof typeof money) => (value: string) =>
    setMoney((m) => ({ ...m, [key]: value }));

  const updateGold = (rowId: number, patch: Partial<GoldRow>) =>
    setGold((rows) => rows.map((row) => (row.id === rowId ? { ...row, ...patch } : row)));

  const metalText = describeMetal(gold, silver, t);

  return (
    <div className="px-4 pt-6 pb-10">
      <Kept
        stale={rates.stale}
        loading={rates.loading}
        savedAt={rates.savedAt}
        refresh={rates.refresh}
      />

      <h1 className="font-display text-2xl font-light tracking-wide text-primary">
        {t("zakat.title")}
      </h1>
      <div className="hairline mt-5 max-w-24" />

      <Ayah />

      <Card title={t("zakat.gold")}>
        <ul className="space-y-4">
          {gold.map((row, index) => (
            <li key={row.id} className={cn(index > 0 && "border-t border-gold/15 pt-4")}>
              <div className="flex items-end gap-2">
                <WeightInput
                  id={`${id}-gold-${row.id}`}
                  label={gold.length > 1 ? t("zakat.goldN", { n: index + 1 }) : t("zakat.weight")}
                  value={row.amount}
                  unit={row.unit}
                  onChange={(amount) => updateGold(row.id, { amount })}
                />
                <label className="w-28 shrink-0">
                  <span className={label}>{t("zakat.purity")}</span>
                  <select
                    value={row.purity}
                    onChange={(e) => updateGold(row.id, { purity: e.target.value })}
                    className={cn(field, "nums h-12 py-0")}
                  >
                    {BUY_PURITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
                {gold.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setGold((rows) => rows.filter((r) => r.id !== row.id))}
                    aria-label={t("zakat.removeGold", { n: index + 1 })}
                    className="grid h-12 w-10 shrink-0 place-items-center rounded-xl text-warmgrey active:bg-champagne/40"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                ) : null}
              </div>
              <UnitChoice
                name={`${id}-gold-unit-${row.id}`}
                value={row.unit}
                onChange={(unit) => updateGold(row.id, { unit })}
              />
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() =>
            setGold((rows) => [
              ...rows,
              {
                id: Math.max(...rows.map((r) => r.id)) + 1,
                amount: "",
                unit: "tola",
                purity: "22K",
              },
            ])
          }
          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-gold-deep"
        >
          <Plus className="h-4 w-4" aria-hidden />
          {t("zakat.addGold")}
        </button>

        {result.unpriced > 0 ? (
          <p className="mt-2 text-[13px] text-destructive">{t("zakat.unpriced")}</p>
        ) : null}
      </Card>

      <Card title={t("zakat.silver")}>
        <WeightInput
          id={`${id}-silver`}
          label={t("zakat.weight")}
          value={silver.amount}
          unit={silver.unit}
          onChange={(amount) => setSilver((s) => ({ ...s, amount }))}
        />
        <UnitChoice
          name={`${id}-silver-unit`}
          value={silver.unit}
          onChange={(unit) => setSilver((s) => ({ ...s, unit }))}
        />
      </Card>

      <Card title={t("zakat.money")}>
        <RupeeInput
          id={`${id}-cash`}
          label={t("zakat.cash")}
          value={money.cash}
          onChange={setMoneyField("cash")}
        />
        <RupeeInput
          id={`${id}-savings`}
          label={t("zakat.savings")}
          note={t("zakat.savingsNote")}
          value={money.savings}
          onChange={setMoneyField("savings")}
        />
        <RupeeInput
          id={`${id}-stock`}
          label={t("zakat.stock")}
          note={t("zakat.stockNote")}
          value={money.stock}
          onChange={setMoneyField("stock")}
        />
        <RupeeInput
          id={`${id}-owed`}
          label={t("zakat.owed")}
          note={t("zakat.owedNote")}
          value={money.owed}
          onChange={setMoneyField("owed")}
        />
      </Card>

      <Card title={t("zakat.liabilities")}>
        <RupeeInput
          id={`${id}-debts`}
          label={t("zakat.debts")}
          note={t("zakat.debtsNote")}
          value={money.debts}
          onChange={setMoneyField("debts")}
        />
      </Card>

      <Result result={result} snapshot={snapshot} metalText={metalText} />
    </div>
  );
}

/**
 * The ayah, in Arabic with its Urdu under it.
 *
 * The same faces as the daily ayat on Home: `font-quran` (Amiri Quran) and
 * `font-urdu` (Noto Nastaliq Urdu), from index.css. Both come from Google
 * Fonts, so offline they fall back to the phone's own Noto Naskh and Nastaliq;
 * the `lang` and right-to-left direction on each text are what make Android
 * pick those. Nastaliq climbs well above and below its line, so the Urdu gets
 * far more line height than English would.
 */
function Ayah() {
  return (
    <figure className="card-lift mt-6 rounded-xl border border-gold/30 bg-ivory px-5 py-6 text-center">
      <blockquote>
        <p lang="ar" dir="rtl" className="font-quran text-[22px] leading-[2] text-primary">
          {ZAKAT_AYAH.arabic}
        </p>
        <div className="hairline mx-auto my-4 max-w-24" />
        <p lang="ur" dir="rtl" className="font-urdu text-[16px] leading-[2.3] text-ink/85">
          {ZAKAT_AYAH.urdu}
        </p>
      </blockquote>
      <figcaption className="mt-4">
        <span className="block text-[10px] font-semibold uppercase tracking-[0.25em] text-gold-deep">
          {ZAKAT_AYAH.reference}
        </span>
        <span
          lang="ur"
          dir="rtl"
          className="font-urdu mt-1 block text-[12px] leading-loose text-ink/60"
        >
          {ZAKAT_AYAH.referenceUrdu} · ترجمہ: {ZAKAT_AYAH.translator}
        </span>
      </figcaption>
    </figure>
  );
}

/** The answer, on green, with the sum under it and the ways to send it. */
function Result({
  result,
  snapshot,
  metalText,
}: {
  result: ZakatResult;
  snapshot: RateSnapshot;
  metalText: string;
}) {
  const entered = result.total > 0 || result.debts > 0;
  const t = useT();

  return (
    <section
      aria-label={t("zakat.yours")}
      className="card-lift aurora gem-edge relative mt-8 overflow-hidden rounded-xl border border-gold/40 bg-primary p-5 text-ivory"
    >
      <dl className="nums divide-y divide-gold/20 text-sm">
        <Line label={t("zakat.gold")} value={formatPKR(result.goldValue)} />
        <Line label={t("zakat.silver")} value={formatPKR(result.silverValue)} />
        <Line label={t("zakat.cashSavings")} value={formatPKR(result.moneyValue)} />
        {result.debts > 0 ? (
          <Line label={t("zakat.lessDebts")} value={`− ${formatPKR(result.debts)}`} />
        ) : null}
        <Line label={t("zakat.wealth")} value={formatPKR(result.net)} strong />
      </dl>

      <div className="mt-6 border-t border-gold/25 pt-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
          {result.meetsNisab ? t("zakat.due") : t("zakat.noneDue")}
        </p>
        <p
          aria-live="polite"
          aria-atomic="true"
          className="nums mt-3 font-display text-[44px] leading-none text-rate-gold-light"
        >
          {entered ? (
            <RollingFigure text={formatPKR(result.zakat)} />
          ) : (
            <span className="text-3xl text-champagne/70">{t("zakat.enter")}</span>
          )}
        </p>
        {result.meetsNisab ? (
          <p className="nums mt-3 text-sm text-champagne/85">
            {t("zakat.percent", { amount: formatPKR(result.net) })}
          </p>
        ) : null}
        <p className="nums mt-3 text-[12px] leading-relaxed text-champagne/75">
          {nisabLabel(result, t)} · {formatPKR(result.nisab.value)}
          <br />
          {t("zakat.rateOf", { date: formatRateDate(snapshot.date, t.lang) })}
        </p>
      </div>

      {entered ? <ShareActions result={result} snapshot={snapshot} metalText={metalText} /> : null}
    </section>
  );
}

/**
 * Which nisab the sum was measured against, for the small print under the
 * zakat figure.
 *
 * Only the threshold, not the reasoning: the owner asked for the screen to
 * carry figures rather than explanations, and for the nisab to sit outside the
 * list of what somebody owns (25 November 2026). lib/zakat.ts still says why
 * each nisab applies.
 */
function nisabLabel(result: ZakatResult, t: Translate<AppKey>): string {
  return result.nisab.metal === "silver"
    ? t("zakat.nisabSilver", { tola: SILVER_NISAB_TOLA })
    : t("zakat.nisabGold", { tola: GOLD_NISAB_TOLA });
}

/** The result in words, for WhatsApp or wherever it is going. */
function shareMessage(
  result: ZakatResult,
  snapshot: RateSnapshot,
  metalText: string,
  t: Translate<AppKey>,
  shop: string,
): string {
  const nisabName =
    result.nisab.metal === "silver"
      ? t("zakat.msg.nisabSilver", { tola: SILVER_NISAB_TOLA })
      : t("zakat.msg.nisabGold", { tola: GOLD_NISAB_TOLA });

  return [
    t("zakat.msg.title", { shop }),
    t("zakat.msg.metal", {
      metal: metalText,
      value: formatPKR(result.goldValue + result.silverValue),
    }),
    t("zakat.msg.money", { value: formatPKR(result.moneyValue) }),
    result.debts > 0 ? t("zakat.msg.debts", { value: formatPKR(result.debts) }) : null,
    t("zakat.msg.wealth", { value: formatPKR(result.net) }),
    t("zakat.msg.nisab", { name: nisabName, value: formatPKR(result.nisab.value) }),
    result.meetsNisab
      ? t("zakat.msg.due", { value: formatPKR(result.zakat) })
      : t("zakat.msg.none"),
    "",
    t("zakat.msg.rate", { date: formatRateDate(snapshot.date, t.lang) }),
    "",
    ZAKAT_AYAH.arabic,
    ZAKAT_AYAH.urdu,
    `(${ZAKAT_AYAH.referenceUrdu} · ${ZAKAT_AYAH.reference})`,
    "",
    t("zakat.msg.app", { shop, link: SITE.playStore }),
  ]
    .filter((line) => line !== null)
    .join("\n");
}

function ShareActions({
  result,
  snapshot,
  metalText,
}: {
  result: ZakatResult;
  snapshot: RateSnapshot;
  metalText: string;
}) {
  const [busy, setBusy] = useState<"picture" | "text" | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const t = useT();
  const s = useSharedT();

  const title = t("zakat.shareTitle");
  const text = shareMessage(result, snapshot, metalText, t, s("shop.name"));

  async function run(kind: "picture" | "text") {
    setBusy(kind);
    setFailure(null);
    try {
      if (kind === "text") {
        await shareText({ title, text });
      } else {
        const blob = await renderZakatCard({
          rateDate: snapshot.date,
          metalText,
          metalValue: result.goldValue + result.silverValue,
          moneyValue: result.moneyValue,
          moneyNote:
            result.debts > 0 ? `Less debts ${formatPKR(result.debts)}` : "No debts entered",
          zakat: result.zakat,
          label: result.meetsNisab ? "Zakat due" : "No zakat due",
          workings: result.meetsNisab
            ? `2.5% of ${formatPKR(result.net)}`
            : `Below the nisab of ${formatPKR(result.nisab.value)}`,
          note: `${result.nisab.metal === "silver" ? "Silver" : "Gold"} nisab · An estimate, a scholar has the last word`,
          ayah: ZAKAT_AYAH,
        });
        await shareImage({
          blob,
          filename: `al-madina-zakat-${snapshot.date}.jpg`,
          title,
          text: `${title} · ${SITE.name}`,
        });
      }
    } catch (e) {
      setFailure(e instanceof Error ? e.message : t("zakat.shareFailed"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-6 border-t border-gold/25 pt-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-gold">
        {t("zakat.share")}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <AppButton
          variant="gold"
          disabled={busy !== null}
          onClick={() => void run("picture")}
          className="px-3"
        >
          {busy === "picture" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <ImageDown className="h-4 w-4" aria-hidden />
          )}
          {busy === "picture" ? t("zakat.making") : t("zakat.asPicture")}
        </AppButton>
        <AppButton
          variant="quiet"
          disabled={busy !== null}
          onClick={() => void run("text")}
          className="px-3"
        >
          <Share2 className="h-4 w-4" aria-hidden />
          {t("zakat.asText")}
        </AppButton>
      </div>
      {failure ? (
        <p role="status" className="mt-2 text-xs text-rose-200">
          {failure}
        </p>
      ) : null}
    </div>
  );
}

/** "7.5 tola gold · 10 tola silver", as the weights were typed. */
function describeMetal(
  gold: GoldRow[],
  silver: { amount: string; unit: WeightUnit },
  t: Translate<AppKey>,
): string {
  const parts = gold
    .filter((row) => readAmount(row.amount) > 0)
    .map((row) => `${weight(readAmount(row.amount), row.unit, t)} ${row.purity}`);
  const silverAmount = readAmount(silver.amount);
  if (silverAmount > 0) {
    parts.push(`${weight(silverAmount, silver.unit, t)} ${t("zakat.msg.silverWord")}`);
  }
  return parts.length ? parts.join(" · ") : t("zakat.msg.none2");
}

function weight(amount: number, unit: WeightUnit, t: Translate<AppKey>): string {
  if (t.lang === "ur") {
    return `${Number(amount.toFixed(3))} ${unit === "g" ? t("zakat.gramsWord") : t("zakat.tolaWord")}`;
  }
  return `${Number(amount.toFixed(3))} ${unit === "g" ? "g" : "tola"}`;
}

const label = "text-[11px] font-semibold uppercase tracking-[0.2em] text-ink/75";

const field =
  "mt-2 w-full rounded-xl border border-gold/25 bg-white px-4 py-3 text-sm text-ink outline-none transition-colors focus:border-gold";

const segment =
  "grid h-10 cursor-pointer select-none place-items-center rounded-lg border border-gold/40 bg-white text-xs font-semibold tracking-wide text-ink transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-ivory peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold";

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card-lift mt-6 rounded-xl border border-gold/15 bg-ivory p-5">
      <h2 className="font-display mb-3 text-lg text-primary">{title}</h2>
      {children}
    </section>
  );
}

function WeightInput({
  id,
  label: text,
  value,
  unit,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  unit: WeightUnit;
  onChange: (value: string) => void;
}) {
  const t = useT();
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className={label}>
        {text}
      </label>
      {/* Figures are typed left to right in either language, unit at the end. */}
      <div className="relative" dir="ltr">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
          className={cn(field, "nums h-12 pr-16 text-base")}
        />
        <span className="pointer-events-none absolute inset-y-0 right-4 mt-2 grid place-items-center text-sm text-ink/60">
          {unit === "g" ? t("zakat.gramsWord") : t("zakat.tolaWord")}
        </span>
      </div>
    </div>
  );
}

function UnitChoice({
  name,
  value,
  onChange,
}: {
  name: string;
  value: WeightUnit;
  onChange: (unit: WeightUnit) => void;
}) {
  const t = useT();
  return (
    <fieldset className="mt-2">
      <legend className="sr-only">{t("zakat.unit")}</legend>
      <div className="grid w-44 grid-cols-2 gap-2">
        {UNITS.map((u) => (
          <label key={u.value} className="relative">
            <input
              type="radio"
              name={name}
              value={u.value}
              checked={value === u.value}
              onChange={() => onChange(u.value)}
              className="peer sr-only"
            />
            <span className={segment}>{t(u.label)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function RupeeInput({
  id,
  label: text,
  note,
  value,
  onChange,
}: {
  id: string;
  label: string;
  note?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="mt-4 first:mt-0">
      <label htmlFor={id} className={label}>
        {text}
      </label>
      <div className="relative" dir="ltr">
        <span className="pointer-events-none absolute inset-y-0 left-4 mt-2 grid place-items-center text-sm text-ink/60">
          Rs.
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
          aria-describedby={note ? `${id}-note` : undefined}
          className={cn(field, "nums h-12 pl-12 text-base")}
        />
      </div>
      {note ? (
        <p id={`${id}-note`} className="mt-1.5 text-[12px] leading-relaxed text-warmgrey">
          {note}
        </p>
      ) : null}
    </div>
  );
}

function Line({ label: text, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className={cn("text-champagne/85", strong && "font-semibold text-ivory")}>{text}</dt>
      <dd
        dir="ltr"
        className={cn("text-end text-ivory", strong && "font-semibold text-gold-light")}
      >
        {value}
      </dd>
    </div>
  );
}
