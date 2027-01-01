import { Plus, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { ActionLink } from "@/components/ui/ActionButton";
import { ButtonIcon } from "@/components/ui/button";
import { CopyTextButton } from "@/components/ui/CopyTextButton";
import { ShareCardButton } from "@/components/ui/ShareCardButton";
import { TileIcon, shareTile } from "@/components/ui/ShareTile";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { BUY_PURITIES, formatRateDate, type RateSnapshot, type WeightUnit } from "@/lib/rates";
import { shareOnWhatsApp } from "@/lib/share";
import { renderZakatCard } from "@/lib/share-card";
import { SITE, formatPKR, whatsappLink } from "@/lib/site";
import { useT } from "@/lib/strings/site";
import { useZakatT } from "@/lib/strings/zakat";
import { cn } from "@/lib/utils";
import { readAmount, zakatFor } from "@/lib/zakat";
import {
  describeMetal,
  nisabLabel,
  zakatCard,
  zakatMessage,
  type TypedWeight,
} from "@/lib/zakat-share";

/**
 * Zakat on what somebody owns, at the shop's rates: the app's zakat screen, on
 * the website.
 *
 * The sum is zakatFor, the same function the app calls, so the two can never
 * give one family two answers. Laid out as the gold calculator is: what was
 * entered on ivory, the answer on green beside it.
 *
 * Nothing typed here leaves the page unless it is shared, and nothing is kept.
 */

type GoldRow = TypedWeight & { id: number; purity: string };

const MONEY = [
  { key: "cash", label: "zakat.cash", note: undefined },
  { key: "savings", label: "zakat.savings", note: "zakat.savingsNote" },
  { key: "stock", label: "zakat.stock", note: "zakat.stockNote" },
  { key: "owed", label: "zakat.owed", note: "zakat.owedNote" },
] as const;

const label = "text-[13px] leading-4 font-semibold text-ink/80";

const field =
  "nums h-12 w-full rounded-field border border-gold/60 bg-white text-lg text-ink transition-colors focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

export function ZakatCalculator({ snapshot, path }: { snapshot: RateSnapshot; path: string }) {
  const id = useId();
  const t = useZakatT();
  const s = useT();
  const [gold, setGold] = useState<GoldRow[]>([{ id: 0, amount: "", unit: "tola", purity: "22K" }]);
  const [silver, setSilver] = useState<TypedWeight>({ amount: "", unit: "tola" });
  const [money, setMoney] = useState({ cash: "", savings: "", stock: "", owed: "", debts: "" });

  const result = zakatFor(snapshot, {
    gold: gold.map((row) => ({ ...row, amount: readAmount(row.amount) })),
    silver: { ...silver, amount: readAmount(silver.amount) },
    cash: readAmount(money.cash),
    savings: readAmount(money.savings),
    stock: readAmount(money.stock),
    owed: readAmount(money.owed),
    debts: readAmount(money.debts),
  });

  if (!result) {
    return (
      <div className="rounded-[var(--radius-panel)] bg-primary p-6 sm:p-10">
        <p className="max-w-2xl font-display text-2xl font-medium leading-snug text-ivory">
          {s("zakatPage.noRates")}
        </p>
        <ActionLink
          className="mt-8"
          href={whatsappLink(s("home.confirmWaMsg"))}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ButtonIcon tone="onGold">
            <WhatsAppIcon className="h-4 w-4" />
          </ButtonIcon>
          {s("nf.ask")}
        </ActionLink>
      </div>
    );
  }

  const updateGold = (rowId: number, patch: Partial<GoldRow>) =>
    setGold((rows) => rows.map((row) => (row.id === rowId ? { ...row, ...patch } : row)));

  const entered = result.total > 0 || result.debts > 0;
  const metalText = describeMetal(gold, silver, t);
  const link = `${SITE.origin}${path}`;
  const message = zakatMessage(
    result,
    snapshot,
    metalText,
    t,
    s("shop.name"),
    s("zakatPage.msgLink", { link }),
  );

  return (
    <div className="grid rounded-[var(--radius-panel)] border border-gold/50 bg-ivory shadow-[var(--shadow-soft)] lg:grid-cols-[1.1fr_1fr]">
      <form
        aria-label={t("zakat.title")}
        onSubmit={(e) => e.preventDefault()}
        className="divide-y divide-gold/30 px-6 sm:px-8 lg:px-10"
      >
        <Group title={t("zakat.gold")}>
          <ul className="space-y-5">
            {gold.map((row, index) => (
              <li key={row.id} className="flex flex-wrap items-end gap-3">
                <WeightField
                  id={`${id}-gold-${row.id}`}
                  label={gold.length > 1 ? t("zakat.goldN", { n: index + 1 }) : t("zakat.weight")}
                  value={row}
                  onChange={(patch) => updateGold(row.id, patch)}
                />
                <div className="w-28">
                  <label htmlFor={`${id}-purity-${row.id}`} className={label}>
                    {t("zakat.purity")}
                  </label>
                  <select
                    id={`${id}-purity-${row.id}`}
                    dir="ltr"
                    value={row.purity}
                    onChange={(e) => updateGold(row.id, { purity: e.target.value })}
                    className={cn(field, "select-field mt-2 pl-4 text-base")}
                  >
                    {BUY_PURITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                {gold.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setGold((rows) => rows.filter((r) => r.id !== row.id))}
                    aria-label={t("zakat.removeGold", { n: index + 1 })}
                    className="grid h-12 w-11 place-items-center rounded-action text-warmgrey transition-colors hover:bg-champagne/50 hover:text-ink"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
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
            className="mt-3 inline-flex min-h-11 items-center gap-2 text-[15px] font-medium text-primary transition-colors hover:text-gold-deep"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("zakat.addGold")}
          </button>

          {result.unpriced > 0 ? (
            <p className="mt-2 text-[13px] text-destructive">{t("zakat.unpriced")}</p>
          ) : null}
        </Group>

        <Group title={t("zakat.silver")}>
          <div className="flex flex-wrap items-end gap-3">
            <WeightField
              id={`${id}-silver`}
              label={t("zakat.weight")}
              value={silver}
              onChange={(patch) => setSilver((now) => ({ ...now, ...patch }))}
            />
          </div>
        </Group>

        <Group title={t("zakat.money")}>
          <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
            {MONEY.map((m) => (
              <RupeeField
                key={m.key}
                id={`${id}-${m.key}`}
                label={t(m.label)}
                note={m.note ? t(m.note) : undefined}
                value={money[m.key]}
                onChange={(value) => setMoney((now) => ({ ...now, [m.key]: value }))}
              />
            ))}
          </div>
        </Group>

        <Group title={t("zakat.liabilities")}>
          <RupeeField
            id={`${id}-debts`}
            label={t("zakat.debts")}
            note={t("zakat.debtsNote")}
            value={money.debts}
            onChange={(debts) => setMoney((now) => ({ ...now, debts }))}
          />
        </Group>
      </form>

      <section
        aria-label={t("zakat.yours")}
        className="rounded-b-[calc(var(--radius-panel)-1px)] bg-primary text-ivory lg:rounded-s-none lg:rounded-e-[calc(var(--radius-panel)-1px)]"
      >
        {/* The form is the taller of the two, so the answer stays in sight beside it. */}
        <div className="p-6 sm:p-8 lg:sticky lg:top-[var(--header-h)] lg:p-10">
          <dl className="nums divide-y divide-gold/20 text-[15px]">
            <Line label={t("zakat.gold")} value={formatPKR(result.goldValue)} />
            <Line label={t("zakat.silver")} value={formatPKR(result.silverValue)} />
            <Line label={t("zakat.cashSavings")} value={formatPKR(result.moneyValue)} />
            {result.debts > 0 ? (
              <Line label={t("zakat.lessDebts")} value={`− ${formatPKR(result.debts)}`} />
            ) : null}
            <Line label={t("zakat.wealth")} value={formatPKR(result.net)} strong />
          </dl>

          <div className="mt-6 border-t border-gold/25 pt-8">
            <p className="text-[13px] leading-4 font-semibold text-gold">
              {result.meetsNisab ? t("zakat.due") : t("zakat.noneDue")}
            </p>
            <p
              aria-live="polite"
              aria-atomic="true"
              className="nums mt-3 min-h-[1.1em] font-display text-[44px] leading-none text-rate-gold-light sm:text-[56px]"
            >
              {entered ? (
                <span key={result.zakat} className="value-in inline-block">
                  {formatPKR(result.zakat)}
                </span>
              ) : (
                <span className="text-3xl text-champagne/70">{t("zakat.enter")}</span>
              )}
            </p>
            {result.meetsNisab ? (
              <p className="nums mt-4 text-sm text-champagne/85">
                {t("zakat.percent", { amount: formatPKR(result.net) })}
              </p>
            ) : null}
            <p className="nums mt-4 text-[13px] leading-relaxed text-champagne/80">
              {nisabLabel(result, t)} · {formatPKR(result.nisab.value)}
              <br />
              {t("zakat.rateOf", { date: formatRateDate(snapshot.date, t.lang) })}
            </p>
          </div>

          {entered ? (
            <div className="mt-8 border-t border-gold/25 pt-6">
              <p className="text-[13px] font-semibold text-gold">{t("zakat.share")}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                <a
                  href={shareOnWhatsApp(message)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={shareTile}
                >
                  <TileIcon>
                    <WhatsAppIcon className="h-4 w-4" />
                  </TileIcon>
                  {t("zakat.asText")}
                </a>
                <ShareCardButton
                  tile
                  render={() => renderZakatCard(zakatCard(result, snapshot, metalText))}
                  title={t("zakat.shareTitle")}
                  text={`${t("zakat.shareTitle")} · ${SITE.name}\n${link}`}
                  filename={`al-madina-zakat-${snapshot.date}.jpg`}
                >
                  {t("zakat.asPicture")}
                </ShareCardButton>
                <CopyTextButton
                  tile
                  text={message}
                  label={s("zakatPage.copy")}
                  announce={s("zakatPage.copied")}
                />
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="py-7 sm:py-8">
      <h2 className="type-sub mb-4 text-primary">{title}</h2>
      {children}
    </section>
  );
}

/** A weight and its unit in one box: the figure, and tola or grams at its end. */
function WeightField({
  id,
  label: text,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: TypedWeight;
  onChange: (patch: Partial<TypedWeight>) => void;
}) {
  const t = useZakatT();
  return (
    <div className="min-w-[12rem] flex-1">
      <label htmlFor={id} className={label}>
        {text}
      </label>
      {/* Figures are typed left to right in either language, unit at the end. */}
      <div className="relative mt-2" dir="ltr">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={value.amount}
          onChange={(e) => onChange({ amount: e.target.value })}
          className={cn(field, "pl-4 pr-28")}
        />
        <select
          aria-label={t("zakat.unit")}
          value={value.unit}
          onChange={(e) => onChange({ unit: e.target.value as WeightUnit })}
          className="select-field absolute inset-y-1 right-1 w-[6.25rem] rounded-[7px] border-l border-gold/40 pl-3 text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-gold"
        >
          <option value="tola">{t("zakat.tola")}</option>
          <option value="g">{t("zakat.grams")}</option>
        </select>
      </div>
    </div>
  );
}

function RupeeField({
  id,
  label: text,
  note,
  value,
  onChange,
}: {
  id: string;
  label: string;
  note: string | undefined;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className={label}>
        {text}
      </label>
      <div className="relative mt-2" dir="ltr">
        <span className="pointer-events-none absolute inset-y-0 left-4 grid place-items-center text-sm text-ink/70">
          Rs.
        </span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cn(field, "pl-12 pr-4")}
        />
      </div>
      {note ? (
        <p id={`${id}-note`} className="mt-1.5 text-[13px] leading-relaxed text-warmgrey">
          {note}
        </p>
      ) : null}
    </div>
  );
}

function Line({ label: text, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className={cn("text-champagne/85", strong && "font-semibold text-ivory")}>{text}</dt>
      <dd dir="ltr" className={cn("text-end", strong && "font-semibold text-gold-light")}>
        {value}
      </dd>
    </div>
  );
}
