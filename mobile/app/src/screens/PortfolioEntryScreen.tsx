import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { DateInput, type DateInputProps } from "@astryxdesign/core/DateInput";
import { FormLayout } from "@astryxdesign/core/FormLayout";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Theme } from "@astryxdesign/core/theme";
import { VStack } from "@astryxdesign/core/VStack";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";

import "../astryx.css";

import { formatLedgerPKR } from "@/lib/customers";
import { pktDay } from "@/lib/pkt";
import type { PortfolioEntry, PortfolioKind } from "@/lib/portfolio";
import { addPortfolioEntry } from "@/lib/portfolio-account";
import {
  boardRate,
  EARLIEST_DAY,
  ENTRY_PURITIES,
  fromGrams,
  goldValue,
  heldByPurity,
  MAX_NOTES,
  readEntry,
  toRatePerTola,
  type EntryProblem,
  type WeightUnit,
} from "@/lib/portfolio-entry";
import { TOLA_IN_GRAMS, type RateSnapshot } from "@/lib/rates";
import { ledgerProblem } from "@/lib/strings/ledger";

import { almadinaTheme } from "../lib/astryx-theme";
import { ASTRYX_URDU } from "../lib/astryx-urdu";
import { useT } from "../lib/strings";

/**
 * Add a purchase, or record a sale: one form, two modes.
 *
 * Built from Astryx components in Astryx's own theme (lib/astryx-theme.ts),
 * which points every colour back at the app's tokens, so it reads as the
 * app's screen while the controls -- the date picker, the number boxes, the
 * unit switches -- are Astryx's. The Theme is mounted here and nowhere else:
 * it lives exactly as long as the form is open.
 *
 * What it promises, from the plan (section 7.2):
 *   - the board's rate fills the rate box and is labelled as the board's; a
 *     typed rate wins, and the board's figure stays visible beside it
 *   - the gold's worth at that rate shows under the amount, and a difference
 *     is shown, not flagged
 *   - a sale offers only what is held, says how much, and stops at it
 *   - nothing is lost if the save fails: the form keeps every box, says it was
 *     not saved, and queues nothing (section 6.4)
 */
export function PortfolioEntryScreen({
  kind,
  entries,
  portfolioId,
  preferredUnit,
  board,
  onBack,
  onSaved,
}: {
  kind: PortfolioKind;
  entries: readonly PortfolioEntry[];
  portfolioId: string | null;
  preferredUnit: WeightUnit;
  board: RateSnapshot | undefined;
  onBack: () => void;
  onSaved: (kind: PortfolioKind) => void;
}) {
  const t = useT();
  const ur = t.lang === "ur";

  return (
    <InternationalizationProvider
      locale={ur ? "ur-PK" : "en-PK"}
      dir={ur ? "rtl" : "ltr"}
      overrides={{ "ur-PK": ASTRYX_URDU }}
    >
      <Theme theme={almadinaTheme}>
        <EntryForm
          kind={kind}
          entries={entries}
          portfolioId={portfolioId}
          preferredUnit={preferredUnit}
          board={board}
          onBack={onBack}
          onSaved={onSaved}
        />
      </Theme>
    </InternationalizationProvider>
  );
}

function EntryForm({
  kind,
  entries,
  portfolioId,
  preferredUnit,
  board,
  onBack,
  onSaved,
}: Parameters<typeof PortfolioEntryScreen>[0]) {
  const t = useT();
  const sale = kind === "sale";

  /*
   * The entry's id, made once, when the form opens.
   *
   * Every attempt to save this form sends the same id, so a second tap, or a
   * retry after an answer that never arrived, cannot file the entry twice:
   * the database refuses the duplicate and addPortfolioEntry takes that as
   * saved.
   */
  const [id] = useState(newId);

  const held = useMemo(() => heldByPurity(entries), [entries]);
  /* A sale offers what is held, the largest holding first and chosen. */
  const purities = sale
    ? [...held.entries()].sort((a, b) => b[1] - a[1]).map(([purity]) => purity)
    : [...ENTRY_PURITIES];

  const [date, setDate] = useState(() => pktDay(new Date()));
  const [weight, setWeight] = useState<number | null>(null);
  const [weightUnit, setWeightUnit] = useState<WeightUnit>(preferredUnit);
  const [purity, setPurity] = useState(() => (sale ? (purities[0] ?? "") : "22K"));
  const [typedRate, setTypedRate] = useState<number | null>(null);
  const [rateUnit, setRateUnit] = useState<WeightUnit>("tola");
  const [amountPaid, setAmountPaid] = useState<number | null>(null);
  const [making, setMaking] = useState<number | null>(null);
  const [other, setOther] = useState<number | null>(null);
  const [counterparty, setCounterparty] = useState("");
  const [notes, setNotes] = useState("");

  const [attempted, setAttempted] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const offered = boardRate(kind, purity, board);
  const boardInUnit = offered ? (rateUnit === "tola" ? offered.perTola : offered.perGram) : null;
  /* Until somebody types a rate, the box shows the board's -- in whichever
   * unit is picked, for whichever purity. */
  const rate = typedRate ?? boardInUnit;

  const heldG = held.get(purity) ?? 0;
  const form = {
    kind,
    date,
    weight,
    weightUnit,
    purity,
    rate,
    rateUnit,
    amountPaid,
    making,
    other,
    counterparty,
    notes,
  };
  const read = readEntry(form, pktDay(new Date()), heldG);
  const problem: EntryProblem | null = attempted && !read.ok ? read.problem : null;

  /* Worked from the weight as typed, not from the milligram the row will keep:
   * one tola is 11.6638 g, the row holds 11.664, and valuing the rounded
   * figure would show a receipt for one tola as six rupees off. */
  const grams =
    weight !== null && weight > 0 ? weight * (weightUnit === "g" ? 1 : TOLA_IN_GRAMS) : null;
  const perTola = rate !== null && rate > 0 ? toRatePerTola(rate, rateUnit) : null;
  const worth = grams !== null && perTola !== null ? goldValue(grams, perTola) : null;

  const unitWord = (unit: WeightUnit) => t(unit === "g" ? "pfe.gram" : "pfe.tola");
  const heldText = `${fromGrams(heldG, weightUnit).toFixed(3)} ${unitWord(weightUnit)}`;

  const error = (key: EntryProblem, message: string) =>
    problem === key ? { type: "error" as const, message } : undefined;

  const save = async () => {
    setAttempted(true);
    setFailure(null);
    if (!read.ok) return;

    try {
      await addPortfolioEntry(id, read.entry, portfolioId);
      onSaved(kind);
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      setFailure(ledgerProblem(message, t.lang));
    }
  };

  if (sale && purities.length === 0) {
    return (
      <VStack gap={6}>
        <Header title={t("pfe.titleSale")} onBack={onBack} />
        <Text type="body" color="secondary">
          {t("pfe.noHoldings")}
        </Text>
      </VStack>
    );
  }

  return (
    <VStack gap={6}>
      <Header title={t(sale ? "pfe.titleSale" : "pfe.titlePurchase")} onBack={onBack} />

      <FormLayout>
        <DateInput
          label={t("pfe.date")}
          {...given("value", date ? (date as Day) : undefined)}
          onChange={(value) => setDate(value ?? "")}
          min={EARLIEST_DAY as Day}
          max={pktDay(new Date()) as Day}
          format="date_long"
          {...given(
            "status",
            error("date", t("pfe.problem.date")) ?? error("future", t("pfe.problem.future")),
          )}
        />

        <Selector
          label={t("pfe.purity")}
          options={purities}
          value={purity}
          onChange={(value) => {
            setPurity(value);
            setTypedRate(null);
          }}
          presentation="adaptive"
          {...given("status", error("purity", t("pfe.problem.purity")))}
        />

        <VStack gap={2}>
          <NumberInput
            label={t("pfe.weight")}
            value={weight}
            onChange={setWeight}
            hasClear
            min={0}
            {...given("max", sale ? fromGrams(heldG, weightUnit) : undefined)}
            step={0.001}
            units={unitWord(weightUnit)}
            {...given("description", sale ? t("pfe.held", { weight: heldText }) : undefined)}
            {...given(
              "status",
              error("weight", t("pfe.problem.weight")) ??
                error("oversell", t("pfe.problem.oversell", { weight: heldText })),
            )}
          />
          <SegmentedControl
            label={t("pfe.weightUnit")}
            value={weightUnit}
            onChange={(value) => setWeightUnit(value === "g" ? "g" : "tola")}
            layout="fill"
            size="sm"
          >
            <SegmentedControlItem value="tola" label={t("pfe.tola")} />
            <SegmentedControlItem value="g" label={t("pfe.gram")} />
          </SegmentedControl>
        </VStack>

        <VStack gap={2}>
          <NumberInput
            label={t("pfe.rate")}
            value={rate}
            onChange={setTypedRate}
            hasClear
            min={0}
            units={t(rateUnit === "tola" ? "pfe.perTola" : "pfe.perGram")}
            formatValue={(value) => formatLedgerPKR(value)}
            {...given(
              "description",
              offered && boardInUnit !== null
                ? t(offered.estimated ? "pfe.boardEstimate" : "pfe.board", {
                    rate: formatLedgerPKR(boardInUnit),
                    unit: t(rateUnit === "tola" ? "pfe.perTola" : "pfe.perGram"),
                  })
                : undefined,
            )}
            {...given("status", error("rate", t("pfe.problem.rate")))}
          />
          <SegmentedControl
            label={t("pfe.rateUnit")}
            value={rateUnit}
            onChange={(value) => setRateUnit(value === "g" ? "g" : "tola")}
            layout="fill"
            size="sm"
          >
            <SegmentedControlItem value="tola" label={t("pfe.perTola")} />
            <SegmentedControlItem value="g" label={t("pfe.perGram")} />
          </SegmentedControl>
          {typedRate !== null && boardInUnit !== null && typedRate !== boardInUnit ? (
            <HStack>
              <Button
                label={t("pfe.useBoard")}
                variant="ghost"
                size="sm"
                onClick={() => setTypedRate(null)}
              />
            </HStack>
          ) : null}
        </VStack>

        <NumberInput
          label={t(sale ? "pfe.amountReceived" : "pfe.amountPaid")}
          value={amountPaid}
          onChange={setAmountPaid}
          hasClear
          min={0}
          formatValue={(value) => formatLedgerPKR(value)}
          {...given("description", worthLine(t, worth, amountPaid))}
          {...given("status", error("amount", t("pfe.problem.amount")))}
        />

        {sale ? null : (
          <NumberInput
            label={t("pfe.making")}
            value={making}
            onChange={setMaking}
            hasClear
            min={0}
            formatValue={(value) => formatLedgerPKR(value)}
            {...given("status", error("making", t("pfe.problem.charges")))}
          />
        )}

        <NumberInput
          label={t("pfe.other")}
          value={other}
          onChange={setOther}
          hasClear
          min={0}
          formatValue={(value) => formatLedgerPKR(value)}
          {...given("status", error("other", t("pfe.problem.charges")))}
        />

        <TextInput
          label={t(sale ? "pfe.to" : "pfe.from")}
          value={counterparty}
          onChange={setCounterparty}
          autoComplete="off"
          {...given("status", error("counterparty", t("pfe.problem.counterparty")))}
        />

        <TextArea
          label={t("pfe.notes")}
          value={notes}
          onChange={setNotes}
          rows={2}
          maxLength={MAX_NOTES}
          {...given("status", error("notes", t("pfe.problem.notes")))}
        />
      </FormLayout>

      {sale ? null : (
        <Text type="large" weight="medium" hasTabularNumbers>
          {t("pfe.total", {
            amount: formatLedgerPKR((amountPaid ?? 0) + (making ?? 0) + (other ?? 0)),
          })}
        </Text>
      )}

      {failure ? <Banner status="error" title={failure} /> : null}

      <Button
        label={t(sale ? "pfe.saveSale" : "pfe.savePurchase")}
        variant="primary"
        size="lg"
        width="100%"
        clickAction={save}
      />
    </VStack>
  );
}

/** A Gregorian day as DateInput types it. Only days the form made itself, or
 *  the picker handed back, are ever cast to it. */
type Day = NonNullable<DateInputProps["value"]>;

/**
 * An optional prop, given only when there is a value for it. The project
 * builds with exactOptionalPropertyTypes, where `prop={undefined}` is not the
 * same as leaving the prop out, and Astryx's props are typed as the latter.
 */
function given<K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } {
  return value === undefined ? {} : ({ [key]: value } as { [P in K]?: V });
}

/** The screen's title, with the way back before it. Android's back button
 *  does the same thing, through the history entry the dashboard pushed. */
function Header({ title, onBack }: { title: string; onBack: () => void }) {
  const t = useT();
  return (
    <HStack gap={2} vAlign="center">
      <IconButton
        label={t("pfe.back")}
        icon={<Icon icon={t.lang === "ur" ? ArrowRight : ArrowLeft} />}
        variant="ghost"
        onClick={onBack}
      />
      <Heading level={1} weight="normal">
        {title}
      </Heading>
    </HStack>
  );
}

/** "Gold at this rate: Rs. 3,58,500 · Difference + Rs. 500", or nothing until
 *  there is a weight and a rate to work it from. */
function worthLine(
  t: ReturnType<typeof useT>,
  worth: number | null,
  amount: number | null,
): string | undefined {
  if (worth === null) return undefined;
  const line = t("pfe.worth", { amount: formatLedgerPKR(worth) });
  if (amount === null) return line;

  const difference = Math.round(amount - worth);
  if (difference === 0) return line;
  const sign = difference > 0 ? "+ " : "− ";
  return `${line} · ${t("pfe.difference", { amount: `${sign}${formatLedgerPKR(difference)}` })}`;
}

/** A fresh entry id. randomUUID exists wherever the app runs -- the WebView
 *  serves it from a secure origin -- and the fallback is there for an old one. */
function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
