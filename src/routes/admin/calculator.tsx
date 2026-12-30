import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, Plus, RotateCcw, Save, Search, Trash2 } from "lucide-react";

import { PrintBillButton } from "@/components/admin/PrintBill";
import {
  Banner,
  Card,
  Chip,
  ConfirmButton,
  Meta,
  PageHeading,
  blockTitle,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  deleteCalculation,
  fetchCalculations,
  saveCalculation,
  type CounterLine,
  type CounterMode,
  type SavedCalculation,
} from "@/lib/admin";

import {
  RATI_PER_TOLA,
  buyingLine,
  carriedRates,
  parseAmount,
  sellingLine,
} from "@/lib/counter-calc";
import { RATE_BOARD, fetchRateSnapshot, rateStampParts } from "@/lib/rates";
import { formatPKR } from "@/lib/site";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/calculator")({
  component: CalculatorScreen,
});

type Mode = CounterMode;

/**
 * One line of the bill, as typed. Strings, not numbers, so a half-typed "4."
 * survives a render. `factor` is the polish per tola when selling and the kaat
 * in rati when buying — the sheet's second column in either case.
 */
type Row = { id: number; weight: string; factor: string; rate: string };

/** The sheet's own starting values for its second column. */
const DEFAULT_FACTOR: Record<Mode, string> = { selling: "2", buying: "20" };

const EMPTY_ROWS = 3;

let nextId = 1;
const blankRow = (mode: Mode, factor = DEFAULT_FACTOR[mode]): Row => ({
  id: nextId++,
  weight: "",
  factor,
  rate: "",
});
const blankRows = (mode: Mode) => Array.from({ length: EMPTY_ROWS }, () => blankRow(mode));

const grams = (value: number) => `${value.toFixed(3)} g`;
const rupees = (value: number) => formatPKR(Math.round(value));

/** "16 September 2026, 3:40 pm", in the shop's clock. */
function stamp(iso: string): string {
  const parts = rateStampParts(iso);
  return parts ? `${parts.date}, ${parts.time}` : "";
}

const SAVED_KEY = ["counter-calculations"] as const;

/**
 * The counter calculator, from the shop's "Gold price calculator" sheet.
 *
 * It is a scratch pad for working out a bill across the counter, so what is
 * typed lives in the page and is gone on refresh. When the figures are worth
 * keeping, Save asks for the customer's name and files a copy with the date
 * and time, listed under the calculator.
 */
function CalculatorScreen() {
  const [mode, setMode] = useState<Mode>("selling");
  const [rows, setRows] = useState<Record<Mode, Row[]>>(() => ({
    selling: blankRows("selling"),
    buying: blankRows("buying"),
  }));
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<SavedCalculation | null>(null);

  const { data: published } = useQuery({
    queryKey: ["rates", "snapshot"],
    queryFn: fetchRateSnapshot,
  });

  const current = rows[mode];
  const rates = carriedRates(current.map((row) => row.rate));

  function update(id: number, patch: Partial<Omit<Row, "id">>) {
    setRows((all) => ({
      ...all,
      [mode]: all[mode].map((row) => (row.id === id ? { ...row, ...patch } : row)),
    }));
  }

  /** A new line takes the second column from the line above, like the sheet's defaults. */
  function addRow() {
    setRows((all) => {
      const last = all[mode].at(-1);
      return { ...all, [mode]: [...all[mode], blankRow(mode, last?.factor)] };
    });
  }

  function removeRow(id: number) {
    setRows((all) => {
      const remaining = all[mode].filter((row) => row.id !== id);
      return { ...all, [mode]: remaining.length > 0 ? remaining : [blankRow(mode)] };
    });
  }

  function clear() {
    setRows((all) => ({ ...all, [mode]: blankRows(mode) }));
  }

  /** Puts a published rate on the first line; the lines below carry it down. */
  function applyRate(perTola: number) {
    const first = current[0];
    if (first) update(first.id, { rate: String(perTola) });
  }

  // Each line's result, or null while it is missing a figure.
  const lines = current.map((row, index): CounterLine | null => {
    const weight = parseAmount(row.weight);
    const factor = parseAmount(row.factor);
    const rate = rates[index] ?? null;
    if (weight === null || factor === null || rate === null || weight === 0) return null;
    if (mode === "buying" && factor > RATI_PER_TOLA) return null;

    if (mode === "selling") {
      const line = sellingLine(weight, factor, rate);
      return {
        weight,
        factor,
        rate,
        extra: line.polishGrams,
        billed: line.totalGrams,
        amount: line.amount,
      };
    }
    const line = buyingLine(weight, factor, rate);
    return {
      weight,
      factor,
      rate,
      extra: weight - line.pureGrams,
      billed: line.pureGrams,
      amount: line.amount,
    };
  });

  const counted = lines.filter((line) => line !== null);
  const totals = counted.reduce(
    (sum, line) => ({
      weight: sum.weight + line.weight,
      billed: sum.billed + line.billed,
      amount: sum.amount + line.amount,
    }),
    { weight: 0, billed: 0, amount: 0 },
  );

  const selling = mode === "selling";
  const factorLabel = selling ? "Polish / tola (g)" : "Kaat (rati / tola)";
  const billedLabel = selling ? "Total weight" : "24k weight";
  // Gold only: silver is on the board too, but nothing here is priced in it.
  const boardRates = RATE_BOARD.flatMap((board) => {
    if (!board.karat.endsWith("K")) return [];
    const rate = published?.rates.find((r) => r.karat === board.karat);
    return rate ? [{ karat: board.karat, name: board.name, perTola: rate.perTola }] : [];
  });

  /* Weighed but missing another figure, so not in the total. */
  const unfinished = current.filter((row, i) => row.weight.trim() !== "" && !lines[i]).length;

  return (
    <>
      <PageHeading title="Calculator">
        {/* Which way round the counter is working — the first thing chosen
            on this screen, so on a phone it takes the width. */}
        <div
          role="tablist"
          aria-label="Calculator"
          className="flex w-full rounded-full border border-ink/10 bg-card p-1 sm:inline-flex sm:w-auto"
        >
          {(["selling", "buying"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={cn(
                "min-h-11 flex-1 rounded-full px-7 text-base font-medium capitalize transition-colors sm:flex-none",
                mode === value ? "bg-primary text-ivory" : "text-ink/75 hover:text-primary",
              )}
            >
              {value}
            </button>
          ))}
        </div>
      </PageHeading>

      {boardRates.length > 0 ? (
        <div className="mb-4">
          <p className="mb-2 text-sm text-warmgrey">Use a rate from the board</p>
          <div className="grid grid-cols-3 gap-2 sm:flex">
            {boardRates.map((rate) => (
              <button
                key={rate.karat}
                type="button"
                onClick={() => applyRate(rate.perTola)}
                className="nums min-h-12 rounded-full border border-gold/40 bg-card px-2 py-1.5 text-center leading-tight text-ink transition-colors hover:border-gold hover:bg-champagne/40 sm:px-6"
              >
                <span className="block text-xs text-warmgrey">{rate.karat}</span>
                <span className="block text-sm font-semibold">
                  {rate.perTola.toLocaleString("en-US")}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-3">
        {current.map((row, index) => {
          const line = lines[index];
          const inherited = row.rate.trim() === "" ? rates[index] : null;
          const kaatTooHigh = !selling && (parseAmount(row.factor) ?? 0) > RATI_PER_TOLA;

          return (
            <Card key={row.id} className="p-4">
              <div className="-mt-2 mb-1 flex items-center justify-between">
                <span className="nums text-sm font-semibold text-ink">Line {index + 1}</span>
                <button
                  type="button"
                  onClick={() => removeRow(row.id)}
                  aria-label={`Remove line ${index + 1}`}
                  className="-mr-3 grid h-11 w-11 place-items-center rounded-full text-warmgrey transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              {/* Two up on a phone, with the rate under them; one row from sm. */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <Label htmlFor={`weight-${row.id}`} className="text-sm text-ink/75">
                    Weight (g)
                  </Label>
                  <Input
                    id={`weight-${row.id}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={row.weight}
                    onChange={(e) => update(row.id, { weight: e.target.value })}
                    className="nums mt-1.5 h-12 text-xl md:h-12 md:text-xl"
                  />
                </div>
                <div>
                  <Label htmlFor={`factor-${row.id}`} className="text-sm text-ink/75">
                    {factorLabel}
                  </Label>
                  <Input
                    id={`factor-${row.id}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={selling ? undefined : RATI_PER_TOLA}
                    step="0.01"
                    value={row.factor}
                    onChange={(e) => update(row.id, { factor: e.target.value })}
                    aria-invalid={kaatTooHigh || undefined}
                    className="nums mt-1.5 h-12 text-xl md:h-12 md:text-xl"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <Label htmlFor={`rate-${row.id}`} className="text-sm text-ink/75">
                    Rate per tola (Rs.)
                  </Label>
                  <Input
                    id={`rate-${row.id}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={100}
                    value={row.rate}
                    // A blank rate follows the line above; the placeholder says so.
                    placeholder={inherited ? `${inherited.toLocaleString("en-US")} (same)` : ""}
                    onChange={(e) => update(row.id, { rate: e.target.value })}
                    className="nums mt-1.5 h-12 text-xl md:h-12 md:text-xl"
                  />
                </div>
              </div>

              {kaatTooHigh ? (
                <p className="mt-2 text-base text-destructive">
                  Kaat can't be more than {RATI_PER_TOLA} rati.
                </p>
              ) : null}

              {/* Only once there is something to say. Three dashes under every
                  empty line pushed the total off the bottom of a phone. */}
              {line ? (
                <dl className="nums mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-t border-ink/8 pt-3">
                  <div>
                    <dt className="text-[13px] text-warmgrey">{selling ? "Polish" : "Kaat"}</dt>
                    <dd className="text-base">{grams(line.extra)}</dd>
                  </div>
                  <div>
                    <dt className="text-[13px] text-warmgrey">{billedLabel}</dt>
                    <dd className="text-base">{grams(line.billed)}</dd>
                  </div>
                  <div className="ml-auto text-right">
                    <dt className="text-[13px] text-warmgrey">Amount</dt>
                    <dd className="text-lg leading-tight font-semibold text-primary sm:text-xl">
                      {rupees(line.amount)}
                    </dd>
                  </div>
                </dl>
              ) : null}
            </Card>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={addRow}>
          <Plus aria-hidden="true" />
          Add line
        </Button>
        <Button variant="outline" onClick={clear}>
          <RotateCcw aria-hidden="true" />
          Clear
        </Button>
        {unfinished > 0 ? (
          <p className="text-sm font-medium text-warning" aria-live="polite">
            {unfinished} {unfinished === 1 ? "line is" : "lines are"} not in the total: a figure is
            missing.
          </p>
        ) : null}
      </div>

      {lastSaved ? (
        <Banner tone="ok" className="mt-4">
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span>
              Saved for {lastSaved.customer_name} on {stamp(lastSaved.created_at)}.
            </span>
            <PrintBillButton calc={lastSaved} />
          </span>
        </Banner>
      ) : null}

      {/*
        The answer, kept in sight while the lines above it are typed. It was
        three screens down a phone, so every change to a weight meant scrolling
        to see what it came to and back up to change it again.
      */}
      <Card className="sticky bottom-[calc(var(--admin-nav)+0.5rem)] z-20 mt-4 flex items-center justify-between gap-4 p-4 shadow-[var(--shadow-lift)] sm:px-6">
        <div className="nums min-w-0">
          <p className="text-[13px] text-warmgrey">{selling ? "Customer pays" : "We pay"}</p>
          <p className="text-2xl leading-tight font-semibold text-primary sm:text-3xl">
            {rupees(totals.amount)}
          </p>
          <Meta
            items={[
              `${grams(totals.weight)} in all`,
              `${grams(totals.billed)} ${selling ? "with polish" : "as 24k"}`,
            ]}
          />
        </div>
        <Button
          onClick={() => {
            setLastSaved(null);
            setSaving(true);
          }}
          disabled={counted.length === 0}
        >
          <Save aria-hidden="true" />
          Save
        </Button>
      </Card>

      <SaveDialog
        open={saving}
        onOpenChange={setSaving}
        mode={mode}
        lines={counted}
        totals={totals}
        onSaved={(saved) => {
          setSaving(false);
          setLastSaved(saved);
        }}
      />

      <SavedCalculations />
    </>
  );
}

/**
 * Asks whose bill this is, then saves it.
 *
 * The name is all that is asked for: the date and time are stamped by the
 * database when the row is written, so they are the moment it was saved and
 * not whatever the phone's clock says.
 */
function SaveDialog({
  open,
  onOpenChange,
  mode,
  lines,
  totals,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: Mode;
  lines: CounterLine[];
  totals: { weight: number; billed: number; amount: number };
  onSaved: (saved: SavedCalculation) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");

  const save = useMutation({
    mutationFn: () =>
      saveCalculation({
        mode,
        customerName: name,
        lines,
        totalWeight: totals.weight,
        totalBilled: totals.billed,
        totalAmount: totals.amount,
      }),
    onSuccess: async (saved) => {
      setName("");
      await queryClient.invalidateQueries({ queryKey: SAVED_KEY });
      onSaved(saved);
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (name.trim() === "" || save.isPending) return;
    save.mutate();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) save.reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-[18px]">
        <form onSubmit={onSubmit}>
          <DialogHeader>
            <DialogTitle className={blockTitle}>Save calculation</DialogTitle>
            <DialogDescription>
              {mode === "selling" ? "Selling" : "Buying"}, {lines.length}{" "}
              {lines.length === 1 ? "line" : "lines"}, {rupees(totals.amount)}
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4">
            <Label htmlFor="calc-customer">Customer name</Label>
            <Input
              id="calc-customer"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              autoComplete="off"
              autoFocus
              className="mt-1.5 h-12 text-xl md:h-12 md:text-xl"
            />
          </div>

          {save.error ? (
            <Banner tone="error" className="mt-4">
              {save.error.message}
            </Banner>
          ) : null}

          <DialogFooter className="mt-6 gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={name.trim() === "" || save.isPending}>
              {save.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Every saved bill, newest first, searchable by customer name. */
function SavedCalculations() {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const {
    data: saved,
    isPending,
    error,
  } = useQuery({
    queryKey: SAVED_KEY,
    queryFn: fetchCalculations,
  });

  const needle = query.trim().toLowerCase();
  const shown = (saved ?? []).filter((calc) =>
    needle === "" ? true : calc.customer_name.toLowerCase().includes(needle),
  );

  return (
    <section className="mt-10" aria-labelledby="saved-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="saved-heading" className={blockTitle}>
          Saved calculations
        </h2>
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-warmgrey"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by customer name"
            aria-label="Search saved calculations by customer name"
            className="bg-card pl-10"
          />
        </div>
      </div>

      {error ? (
        <Banner tone="error">{error.message}</Banner>
      ) : isPending ? (
        <p className="text-sm text-warmgrey">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-warmgrey">
          {needle ? `No saved calculations for “${query.trim()}”.` : "Nothing saved yet."}
        </p>
      ) : (
        <div className="space-y-2">
          {shown.map((calc) => (
            <SavedItem
              key={calc.id}
              calc={calc}
              open={openId === calc.id}
              onToggle={() => setOpenId((id) => (id === calc.id ? null : calc.id))}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function SavedItem({
  calc,
  open,
  onToggle,
}: {
  calc: SavedCalculation;
  open: boolean;
  onToggle: () => void;
}) {
  const queryClient = useQueryClient();
  const selling = calc.mode === "selling";

  const remove = useMutation({
    mutationFn: () => deleteCalculation(calc.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SAVED_KEY }),
  });

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-champagne/15"
      >
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words text-ink">{calc.customer_name}</p>
          <p className="nums mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-warmgrey">
            <Chip tone={selling ? "product" : "callback"}>{selling ? "Selling" : "Buying"}</Chip>
            {stamp(calc.created_at)}
          </p>
        </div>
        <span className="nums shrink-0 text-lg font-semibold text-primary">
          {formatPKR(calc.total_amount_pkr)}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-warmgrey transition-transform",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div className="border-t border-ink/8 p-4">
          {/*
            The seven-column sheet below needs 44rem, so on a phone each line
            is its own small card instead. Scrolling a bill sideways to find
            the amount is not how anybody reads a bill.
          */}
          <ul className="nums divide-y divide-ink/8 lg:hidden">
            {calc.lines.map((line, index) => (
              <li key={index} className="pb-3 [&:not(:first-child)]:pt-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-ink">Line {index + 1}</span>
                  <span className="font-semibold text-primary">{rupees(line.amount)}</span>
                </div>
                {/* One figure to a line. Two columns of "Polish wt — 1.972 g"
                    in 375px broke both the label and the value in half. */}
                <dl className="mt-1.5 grid gap-1 text-sm">
                  {(
                    [
                      ["Weight", grams(line.weight)],
                      [
                        selling ? "Polish/tola" : "Kaat",
                        selling ? `${line.factor} g` : `${line.factor} rati`,
                      ],
                      [selling ? "Polish wt" : "Kaat wt", grams(line.extra)],
                      [selling ? "Total wt" : "24k wt", grams(line.billed)],
                      ["Rate", rupees(line.rate)],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-2">
                      <dt className="text-warmgrey">{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
            <li className="pt-3">
              <dl className="grid gap-1 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-warmgrey">Total weight</dt>
                  <dd>{grams(calc.total_weight_g)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-warmgrey">{selling ? "With polish" : "24k weight"}</dt>
                  <dd>{grams(calc.total_billed_g)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="font-semibold text-ink">{selling ? "Customer pays" : "We pay"}</dt>
                  <dd className="text-lg font-semibold text-primary">
                    {formatPKR(calc.total_amount_pkr)}
                  </dd>
                </div>
              </dl>
            </li>
          </ul>

          <div className="hidden overflow-x-auto lg:block">
            <table className="nums w-full min-w-[44rem] text-base">
              <thead>
                <tr className="text-left text-[13px] text-warmgrey">
                  <th className="pb-2 font-medium">#</th>
                  <th className="pb-2 font-medium">Weight</th>
                  <th className="pb-2 font-medium">{selling ? "Polish/tola" : "Kaat"}</th>
                  <th className="pb-2 font-medium">{selling ? "Polish wt" : "Kaat wt"}</th>
                  <th className="pb-2 font-medium">{selling ? "Total wt" : "24k wt"}</th>
                  <th className="pb-2 font-medium">Rate</th>
                  <th className="pb-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {calc.lines.map((line, index) => (
                  <tr key={index} className="border-t border-ink/8">
                    <td className="py-2 text-warmgrey">{index + 1}</td>
                    <td className="py-2">{grams(line.weight)}</td>
                    <td className="py-2">{selling ? `${line.factor} g` : `${line.factor} rati`}</td>
                    <td className="py-2">{grams(line.extra)}</td>
                    <td className="py-2">{grams(line.billed)}</td>
                    <td className="py-2">{rupees(line.rate)}</td>
                    <td className="py-2 text-right">{rupees(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-ink/15 font-medium">
                  <td className="pt-2" />
                  <td className="pt-2">{grams(calc.total_weight_g)}</td>
                  <td className="pt-2" />
                  <td className="pt-2">
                    {grams(calc.lines.reduce((sum, line) => sum + line.extra, 0))}
                  </td>
                  <td className="pt-2">{grams(calc.total_billed_g)}</td>
                  <td className="pt-2" />
                  <td className="pt-2 text-right text-primary">
                    {formatPKR(calc.total_amount_pkr)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {remove.error ? (
            <Banner tone="error" className="mt-3">
              {remove.error.message}
            </Banner>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            <PrintBillButton calc={calc} />
            <ConfirmButton
              busy={remove.isPending}
              question={`Delete ${calc.customer_name}'s bill?`}
              onConfirm={() => remove.mutate()}
            />
          </div>
        </div>
      ) : null}
    </Card>
  );
}
