import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, Trash2, UserPlus, Users, Wallet } from "lucide-react";

import {
  Banner,
  Card,
  Chip,
  FieldError,
  PageHeading,
  Select,
  StatCard,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { ShareCardButton } from "@/components/ui/ShareCardButton";
import { Input } from "@/components/ui/input";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

import {
  createCustomer,
  customerWhatsAppLink,
  deleteEntry,
  fetchCustomerBalances,
  fetchCustomerLedger,
  recordEntry,
  resetCustomerPin,
  extraBoxesFor,
  netEffectOf,
  newPinMessage,
  setCustomerArchived,
  suggestPin,
  welcomeMessage,
  type AdminLedgerEntry,
  type CustomerBalance,
} from "@/lib/customer-admin";
import {
  LEDGER_KINDS,
  LEDGER_KIND_INFO,
  METAL_WORDS,
  PIECE_CATEGORIES,
  PIN_LENGTH,
  directionOf,
  formatGoldWeight,
  formatLedgerPKR,
  formatTola,
  isMetalKind,
  isValidPin,
  metalOf,
  metalStandingOf,
  normaliseCustomerPhone,
  puritiesFor,
  standingOf,
  toPaisa,
  type LedgerKind,
  type Metal,
} from "@/lib/customers";
import { dayName } from "@/lib/pkt";
import { statementFileName, statementShareMessage } from "@/lib/share";
import { renderStatementCard, renderStatementPdf } from "@/lib/share-card";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/customers")({
  component: CustomersScreen,
});

/**
 * The counter book: who has an account, what they owe, and what happened today.
 *
 * This is the only place a customer ledger is written. The customer's own
 * screens — /account on the site and the Account screen in the app — are
 * read-only, and the database refuses them any write independently of what
 * either screen offers. See the customer_ledger migration.
 *
 * Laid out as a list of customers you open rather than as a list of entries,
 * because the question at the counter is always about one person who is
 * standing there. Opening a customer shows their book and the form to add to
 * it, and that form is the whole job: kind, amount, day, and a line saying what
 * it was for.
 *
 * Balances come from the customer_balances view, which sums the entries. There
 * is no stored balance to go stale.
 */

/** Today in the browser's own terms, for the date field's default. */
function todayValue(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function CustomersScreen() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "customers"],
    queryFn: fetchCustomerBalances,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "customer-ledger"] });
  };

  const all = useMemo(() => data ?? [], [data]);

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (needle === "") return all;

    /* Matched against the stored number as well as the typed one, so searching
     * "0321…" finds a row filed as "92321…". */
    const asNumber = normaliseCustomerPhone(search);

    return all.filter(
      (c) =>
        c.name.toLowerCase().includes(needle) ||
        c.phone.includes(needle.replace(/\D/g, "")) ||
        (asNumber !== null && c.phone === asNumber),
    );
  }, [all, search]);

  /* The two figures the shop wants without opening anything: how much is out
   * on udhaar, and how many people it is spread across. Advances are not
   * netted off — money owed to the shop and money held for a customer are
   * different things and adding them hides both. */
  const totals = useMemo(() => {
    let owedPaisa = 0;
    let owing = 0;
    let creditPaisa = 0;
    let unreadable = false;

    for (const row of all) {
      const paisa = toPaisa(row.balance_pkr);
      if (paisa === null) {
        unreadable = true;
        continue;
      }
      if (paisa > 0) {
        owedPaisa += paisa;
        owing += 1;
      } else if (paisa < 0) {
        creditPaisa += -paisa;
      }
    }

    return {
      owed: unreadable ? Number.NaN : owedPaisa / 100,
      credit: unreadable ? Number.NaN : creditPaisa / 100,
      owing,
    };
  }, [all]);

  return (
    <div>
      <PageHeading
        title="Customers"
        hint="Accounts the shop has opened, and the ledger behind each one. A customer signs in with their mobile number and the PIN given here."
      >
        <Button onClick={() => setAdding((v) => !v)}>
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          {adding ? "Close" : "New customer"}
        </Button>
      </PageHeading>

      {/*
        Two across before lg, not three. A rupee total is a long headline and
        a third of a narrow screen wraps it mid-figure; the counter's own
        phone is narrower still, where these stack anyway.
      */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Out on udhaar"
          value={formatLedgerPKR(totals.owed)}
          hint={`${totals.owing} ${totals.owing === 1 ? "account" : "accounts"} owing`}
          tone="callback"
          icon={Wallet}
          valueClassName="text-3xl"
        />
        <StatCard
          label="Held for customers"
          value={formatLedgerPKR(totals.credit)}
          hint="Paid in advance of a piece"
          tone="settled"
          icon={Wallet}
          valueClassName="text-3xl"
        />
        <StatCard label="Accounts" value={all.length} tone="product" icon={Users} />
      </div>

      {adding ? (
        <NewCustomerForm
          onDone={() => {
            setAdding(false);
            refresh();
          }}
        />
      ) : null}

      <div className="mb-4">
        <Label htmlFor="customer-search">Search</Label>
        <Input
          id="customer-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name or mobile number"
          className="mt-1.5 max-w-sm"
        />
      </div>

      {error ? <Banner tone="error">{(error as Error).message}</Banner> : null}

      {isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : shown.length === 0 ? (
        <Banner tone="info">
          {all.length === 0
            ? "No customer accounts yet. Add one with the button above."
            : "Nobody matches that search."}
        </Banner>
      ) : (
        <div className="space-y-3">
          {shown.map((customer) => (
            <CustomerRow
              key={customer.customer_id}
              customer={customer}
              open={open === customer.customer_id}
              onToggle={() =>
                setOpen((current) =>
                  current === customer.customer_id ? null : customer.customer_id,
                )
              }
              onChanged={refresh}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// A customer, and their book
// ---------------------------------------------------------------------------

function CustomerRow({
  customer,
  open,
  onToggle,
  onChanged,
}: {
  customer: CustomerBalance;
  open: boolean;
  onToggle: () => void;
  onChanged: () => void;
}) {
  const balance = Number(customer.balance_pkr);
  const standing = standingOf(balance);
  /* Two metals, one treatment. The shop holds both and a list that showed only
   * gold would hide half of what it is holding. */
  const metals: ReadonlyArray<{ metal: Metal; grams: number }> = [
    { metal: "gold", grams: Number(customer.gold_g) },
    { metal: "silver", grams: Number(customer.silver_g) },
  ];

  return (
    <Card className={cn("overflow-hidden", customer.archived_at ? "opacity-60" : null)}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full flex-wrap items-center gap-x-6 gap-y-2 p-5 text-left"
      >
        <span className="min-w-40 flex-1">
          <span className="block font-medium text-primary">{customer.name}</span>
          <span className="nums block text-xs text-warmgrey">+{customer.phone}</span>
        </span>

        <span className="text-right">
          <span
            className={cn(
              "nums block font-display text-2xl font-light",
              standing === "owes" ? "text-callback" : null,
              standing === "credit" ? "text-settled" : null,
              standing === "clear" ? "text-warmgrey" : null,
            )}
          >
            {formatLedgerPKR(balance)}
          </span>
          <span className="block text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
            {standing === "owes"
              ? "owes"
              : standing === "credit"
                ? "in credit"
                : standing === "clear"
                  ? "clear"
                  : "unknown"}
          </span>
          {/* A metal only when there is some. A row of "0.000 tola" against
              every cash customer is noise in a list the shop scans. */}
          {metals.map(({ metal, grams }) => {
            const standing = metalStandingOf(grams, metal);
            if (standing === "none") return null;
            return (
              <span
                key={metal}
                className={cn(
                  "nums mt-1 block text-xs font-medium",
                  metal === "gold" ? "text-gold-deep" : "text-warmgrey",
                )}
              >
                {METAL_WORDS[metal].urdu} {formatTola(grams)}{" "}
                {standing === "held" ? "held" : "overdrawn"}
              </span>
            );
          })}
        </span>

        <span className="flex items-center gap-2">
          {customer.archived_at ? <Chip>Closed</Chip> : null}
          {customer.has_sign_in ? null : <Chip>No sign-in</Chip>}
          <span className="text-xs text-warmgrey">
            {customer.entries} {customer.entries === 1 ? "entry" : "entries"}
            {customer.last_entry_on ? ` · ${dayName(customer.last_entry_on)}` : ""}
          </span>
        </span>
      </button>

      {open ? <CustomerPanel customer={customer} onChanged={onChanged} /> : null}
    </Card>
  );
}

function CustomerPanel({
  customer,
  onChanged,
}: {
  customer: CustomerBalance;
  onChanged: () => void;
}) {
  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "customer-ledger", customer.customer_id],
    queryFn: () => fetchCustomerLedger(customer.customer_id),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteEntry(id),
    onSuccess: onChanged,
  });

  const archive = useMutation({
    mutationFn: () => setCustomerArchived(customer.customer_id, customer.archived_at === null),
    onSuccess: onChanged,
  });

  return (
    <div className="border-t border-gold/20 bg-muted/30 p-5">
      <EntryForm customerId={customer.customer_id} onSaved={onChanged} />

      <h3 className="mt-8 mb-3 text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
        The book
      </h3>

      {error ? <Banner tone="error">{(error as Error).message}</Banner> : null}

      {isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : (data ?? []).length === 0 ? (
        <p className="text-sm text-warmgrey">Nothing recorded yet.</p>
      ) : (
        <ul className="divide-y divide-gold/15">
          {(data ?? []).map((row) => {
            const up = directionOf(row.kind) === 1;
            return (
              <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                <span className="nums w-28 shrink-0 text-xs text-warmgrey">
                  {dayName(row.happened_on)}
                </span>
                <span className="w-28 shrink-0">
                  <Chip tone={up ? "callback" : "settled"}>{LEDGER_KIND_INFO[row.kind].label}</Chip>
                </span>
                <span className="min-w-32 flex-1 text-sm text-ink">
                  {row.description ?? "—"}
                  {/* The three piece fields as one line, in the order the shop
                      says them: what it was, how pure, how heavy. */}
                  {pieceLine(row) ? (
                    <span className="nums block text-[11px] text-warmgrey">{pieceLine(row)}</span>
                  ) : null}
                </span>
                <span
                  className={cn("nums text-sm font-medium", up ? "text-callback" : "text-settled")}
                >
                  {/* A metal kind carries no money, so showing "Rs. 0" against
                      it would be a figure that means nothing. */}
                  {isMetalKind(row.kind)
                    ? `${up ? "−" : "+"} ${formatTola(Number(row.weight_g ?? 0))}`
                    : `${up ? "+" : "−"} ${formatLedgerPKR(Number(row.amount_pkr))}`}
                </span>
                <button
                  type="button"
                  onClick={() => remove.mutate(row.id)}
                  disabled={remove.isPending}
                  /* Named by what the entry actually is: "the entry of Rs. 0"
                     is what a screen reader said on every gold row. */
                  aria-label={`Remove the entry of ${
                    isMetalKind(row.kind)
                      ? formatTola(Number(row.weight_g ?? 0))
                      : formatLedgerPKR(Number(row.amount_pkr))
                  } on ${row.happened_on}`}
                  className="rounded-md p-2 text-warmgrey transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {remove.error ? (
        <Banner tone="error" className="mt-3">
          {(remove.error as Error).message}
        </Banner>
      ) : null}

      <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-gold/20 pt-5">
        <SendStatement customer={customer} entries={data ?? []} />
        <PinReset customer={customer} />
        <Button variant="outline" onClick={() => archive.mutate()} disabled={archive.isPending}>
          {archive.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {customer.archived_at ? "Reopen this account" : "Close this account"}
        </Button>
      </div>

      {archive.error ? (
        <Banner tone="error" className="mt-3">
          {(archive.error as Error).message}
        </Banner>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Recording an entry
// ---------------------------------------------------------------------------

/**
 * The piece on an entry as one line, or null when there is none.
 *
 * Shared by the admin rows and nothing else yet; the customer screens build
 * their own because they have less room. Parts are joined only when present,
 * so a weight with no purity reads "11.664 g" and not " · 11.664 g".
 */
function pieceLine(row: {
  gold_category: string | null;
  purity: string | null;
  weight_g: number | string | null;
}): string | null {
  const weight = row.weight_g === null ? null : Number(row.weight_g);
  const parts = [
    row.gold_category,
    row.purity,
    weight !== null && Number.isFinite(weight) && weight > 0 ? formatGoldWeight(weight) : null,
  ].filter((part): part is string => Boolean(part));

  return parts.length > 0 ? parts.join(" \u00b7 ") : null;
}

/** The three groups the dropdown is divided into, so eleven kinds read as
 *  "money, gold, silver" rather than as a list to scroll. */
const KIND_GROUPS = [
  { moves: "money", label: "Paisa" },
  { moves: "gold", label: "Sona" },
  { moves: "silver", label: "Chandi" },
] as const;

function EntryForm({ customerId, onSaved }: { customerId: string; onSaved: () => void }) {
  const [kind, setKind] = useState<LedgerKind>("sale");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(todayValue);
  const [description, setDescription] = useState("");
  const [goldCategory, setGoldCategory] = useState("");
  const [purity, setPurity] = useState("");
  const [weight, setWeight] = useState("");
  /* The extra boxes a sale or a purchase offers. Each one filled files its own
     row -- see entryRows, which is where the kinds are decided. */
  const [discount, setDiscount] = useState("");
  const [cash, setCash] = useState("");
  const [polish, setPolish] = useState("");
  const [fault, setFault] = useState<string | null>(null);

  /*
   * A metal kind is about metal, not money. Its amount is zero -- the shop is
   * holding a customer's gold or silver, not owing rupees for it -- so the
   * money box goes away and the weight becomes the required field. The
   * migration explains why these are separate totals and not one.
   */
  const metal = isMetalKind(kind);
  const which = metalOf(kind);
  const boxes = extraBoxesFor(kind);

  const typed = () => ({
    customerId,
    kind,
    amountPkr: metal ? 0 : Number(amount),
    happenedOn: day,
    description,
    goldCategory,
    purity,
    weightG: weight.trim() === "" ? null : Number(weight),
    extras: {
      discountPkr: discount.trim() === "" ? null : Number(discount),
      cashPkr: cash.trim() === "" ? null : Number(cash),
      polishPkr: polish.trim() === "" ? null : Number(polish),
    },
  });

  const save = useMutation({
    mutationFn: () => recordEntry(typed()),
    onSuccess: () => {
      setAmount("");
      setDescription("");
      setWeight("");
      setDiscount("");
      setCash("");
      setPolish("");
      setFault(null);
      onSaved();
    },
    onError: (e) => setFault(e instanceof Error ? e.message : "Could not save that."),
  });

  const typedAmount = Number(amount);
  const typedWeight = Number(weight);
  const hasAmount = amount.trim() !== "" && Number.isFinite(typedAmount) && typedAmount > 0;
  const hasWeight = weight.trim() !== "" && Number.isFinite(typedWeight) && typedWeight > 0;
  const valid = metal ? hasWeight : hasAmount;
  const up = directionOf(kind) === 1;

  /* What the whole form will do to the balance, from the same function that
     files the rows. Only worth showing once an extra box is in play: on a
     plain entry it would just repeat the amount back. */
  const extrasFilled = [discount, cash, polish].some((box) => box.trim() !== "");
  const net = valid && extrasFilled ? netEffectOf(typed()) : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) {
          setFault(
            metal ? "Please give a weight above zero." : "Please give an amount above zero.",
          );
          return;
        }
        save.mutate();
      }}
      className="space-y-4"
    >
      {/*
        Five fields in a row need about 1100px. Asked for them from sm up, the
        row was squeezed into 800: the "What for" box came out thirty pixels
        wide and the Record button was cut off the right edge. Two across in
        between, and the single row only once there is genuinely room for it --
        the shop files these on a phone behind the counter as often as not,
        where they stack.
      */}
      <div
        className={cn(
          "grid gap-4 sm:grid-cols-2 xl:items-end",
          metal
            ? "xl:grid-cols-[11rem_10rem_1fr_auto]"
            : "xl:grid-cols-[11rem_9rem_10rem_1fr_auto]",
        )}
      >
        <div>
          <Label htmlFor={`kind-${customerId}`}>What happened</Label>
          <Select
            id={`kind-${customerId}`}
            value={kind}
            onChange={(e) => setKind(e.target.value as LedgerKind)}
            className="mt-1.5"
          >
            {KIND_GROUPS.map((group) => (
              <optgroup key={group.moves} label={group.label}>
                {LEDGER_KINDS.filter((k) => LEDGER_KIND_INFO[k].moves === group.moves).map((k) => (
                  <option key={k} value={k}>
                    {LEDGER_KIND_INFO[k].label} — {LEDGER_KIND_INFO[k].urdu}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </div>

        {metal ? null : (
          <div>
            <Label htmlFor={`amount-${customerId}`}>Amount (Rs)</Label>
            <Input
              id={`amount-${customerId}`}
              type="number"
              inputMode="decimal"
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1.5"
            />
            {/* Which way it will move the balance, before it is saved. The one
                thing somebody filing an entry in a hurry can get backwards --
                and `purchase` now means the shop buying, so it is a credit. */}
            <p className={cn("mt-1 text-xs font-medium", up ? "text-callback" : "text-settled")}>
              {up ? "Adds to what they owe" : "Reduces what they owe"}
            </p>
          </div>
        )}

        <div>
          <Label htmlFor={`day-${customerId}`}>Day</Label>
          <Input
            id={`day-${customerId}`}
            type="date"
            value={day}
            max={todayValue()}
            onChange={(e) => setDay(e.target.value)}
            className="mt-1.5"
          />
        </div>

        <div>
          <Label htmlFor={`what-${customerId}`}>What for</Label>
          <Input
            id={`what-${customerId}`}
            value={description}
            maxLength={300}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="22K bangles, 2 tola"
            className="mt-1.5"
          />
        </div>

        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Record
        </Button>
      </div>

      {/*
        The extra boxes, on a sale and on a purchase only. Each one that carries
        money files a row of its own, which is why the hint under it names the
        kind it will be filed as: four boxes on one sale become four rows that
        add up on their own, and the person at the counter can see that is what
        is about to happen.
      */}
      {boxes ? (
        <div className="grid gap-4 rounded-lg border border-gold/20 bg-muted/40 p-4 sm:grid-cols-3">
          {(
            [
              { box: boxes.polish, value: polish, set: setPolish, id: "polish" },
              { box: boxes.discount, value: discount, set: setDiscount, id: "off" },
              { box: boxes.cash, value: cash, set: setCash, id: "cash" },
            ] as const
          ).map(({ box, value, set, id }) =>
            box ? (
              <div key={id}>
                <Label htmlFor={`${id}-${customerId}`}>
                  {box.label} <span className="font-normal text-warmgrey">· optional</span>
                </Label>
                <Input
                  id={`${id}-${customerId}`}
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  value={value}
                  onChange={(e) => set(e.target.value)}
                  className="nums mt-1.5"
                />
                <p className="mt-1 text-xs font-medium text-warmgrey">
                  {value.trim() === ""
                    ? "\u00a0"
                    : `Files a ${LEDGER_KIND_INFO[box.files].label} row`}
                </p>
              </div>
            ) : null,
          )}

          {net === null ? null : (
            <p
              className={cn(
                "nums text-sm font-medium sm:col-span-3",
                net > 0 ? "text-callback" : "text-settled",
              )}
            >
              {net > 0 ? "They will owe " : "Their credit will rise by "}
              {formatLedgerPKR(net)} {net > 0 ? "more" : null}
            </p>
          )}
        </div>
      ) : null}

      {/*
        The piece, on its own row and quieter than the money above it, because
        most entries at this counter are cash and should stay one line to file.
        On a metal kind it stops being optional: the weight is the entry.
      */}
      <div className="grid gap-4 rounded-lg border border-gold/20 bg-champagne/15 p-4 sm:grid-cols-3">
        <div>
          <Label htmlFor={`cat-${customerId}`}>
            Category {metal ? null : <span className="font-normal text-warmgrey">· optional</span>}
          </Label>
          <Select
            id={`cat-${customerId}`}
            value={goldCategory}
            onChange={(e) => setGoldCategory(e.target.value)}
            className="mt-1.5"
          >
            <option value="">—</option>
            {PIECE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Label htmlFor={`purity-${customerId}`}>Purity</Label>
          {/* Karat for gold, fineness for silver: 925 is not a karat and "22K
              chandi" is not a thing anybody at this counter would say. */}
          <Select
            id={`purity-${customerId}`}
            value={purity}
            onChange={(e) => setPurity(e.target.value)}
            className="mt-1.5"
          >
            <option value="">—</option>
            {puritiesFor(kind).map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Label htmlFor={`weight-${customerId}`}>Weight (g)</Label>
          <Input
            id={`weight-${customerId}`}
            type="number"
            inputMode="decimal"
            min="0.001"
            step="0.001"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            placeholder="11.664"
            className="nums mt-1.5"
          />
          {/* Grams go in because that is what the scale shows; tola comes back
              because that is what the counter says. Live, so a slipped decimal
              point is obvious before it is saved. */}
          <p className="nums mt-1 text-xs font-medium text-warmgrey">
            {hasWeight
              ? formatTola(typedWeight)
              : metal
                ? `A weight is needed for ${which === "silver" ? "chandi" : "sona"}.`
                : "\u00a0"}
          </p>
        </div>
      </div>

      {fault ? <FieldError message={fault} /> : null}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Sign-ins
// ---------------------------------------------------------------------------

/**
 * Sending the sign-in to the customer's own WhatsApp.
 *
 * It opens the shop's WhatsApp with the message written and the customer
 * addressed; the person at the counter presses send. Nothing goes out on its
 * own -- see customerWhatsAppLink for why an automatic sender is not something
 * this shop has, and docs/whatsapp-sender.md for what one would cost.
 *
 * Deliberately beside the spoken handover rather than instead of it. The
 * customer is standing there, and a message they read later is a second copy,
 * not the only one.
 */
function SendOnWhatsApp({
  phone,
  message,
  label,
}: {
  phone: string;
  message: string;
  label: string;
}) {
  return (
    <Button variant="outline" asChild>
      <a href={customerWhatsAppLink(phone, message)} target="_blank" rel="noopener noreferrer">
        <WhatsAppIcon className="h-4 w-4" />
        {label}
      </a>
    </Button>
  );
}

/**
 * Handing a customer their hisaab: the message, the picture, the document.
 *
 * Three shapes of one statement. The message is the cheapest thing to read in
 * a chat and the only one that is searchable; the picture is what gets
 * forwarded and looked at; the PDF is what a customer means when they ask for
 * it in writing - it opens the same everywhere and prints on A4. All three are
 * built from the entries on screen by the same arithmetic, so they cannot
 * disagree with each other or with what the customer sees when they sign in.
 *
 * Nothing sends on its own. The WhatsApp button opens the chat with the
 * message written, and the two files go through the device's own share sheet
 * or into the downloads folder - see customerWhatsAppLink for why an automatic
 * sender is not something this shop has.
 */
function SendStatement({
  customer,
  entries,
}: {
  customer: CustomerBalance;
  entries: ReadonlyArray<AdminLedgerEntry>;
}) {
  const card = { name: customer.name, entries };
  /*
   * Each statement stamps itself when it is made. Only the day goes into a
   * file name, so building those as the panel renders cannot disagree with the
   * time printed on the statement - except across midnight.
   */
  const day = new Date();
  const title = `Hisaab \u2014 ${customer.name}`;
  // ShareCardButton gives shape but no colour; this is the outline the rate
  // card's button wears on the admin side.
  const outline = "border border-gold/60 bg-transparent text-ink hover:bg-champagne/50";

  return (
    <>
      <SendOnWhatsApp
        phone={customer.phone}
        message={statementShareMessage({ name: customer.name, entries })}
        label="Hisaab bhejein"
      />
      <ShareCardButton
        render={() => renderStatementCard(card)}
        title={title}
        /* The caption carries no figures: they are all in the picture. */
        text={SITE.name}
        filename={statementFileName(customer.name, day, "jpg")}
        className={outline}
      >
        Statement JPG
      </ShareCardButton>
      <ShareCardButton
        render={() => renderStatementPdf(card)}
        title={title}
        text={SITE.name}
        filename={statementFileName(customer.name, day, "pdf")}
        noun="file"
        className={outline}
      >
        Statement PDF
      </ShareCardButton>
    </>
  );
}

function NewCustomerForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState(suggestPin);
  const [done, setDone] = useState<{ name: string; phone: string; pin: string } | null>(null);
  const [fault, setFault] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => createCustomer({ name, phone, pin }),
    onSuccess: (customer) => {
      setDone({ name: customer.name, phone: customer.phone, pin });
      setName("");
      setPhone("");
      setPin(suggestPin());
      setFault(null);
    },
    onError: (e) => setFault(e instanceof Error ? e.message : "Could not add that customer."),
  });

  if (done) {
    return (
      <Card className="mb-8 p-5">
        <Banner tone="ok">
          {done.name} can now sign in. Give them these, out loud — they are not shown again.
        </Banner>
        <dl className="nums mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
              Mobile number
            </dt>
            <dd className="font-display text-2xl font-light text-primary">+{done.phone}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
              PIN
            </dt>
            <dd className="font-display text-2xl font-light tracking-[0.3em] text-primary">
              {done.pin}
            </dd>
          </div>
        </dl>
        <div className="mt-5 flex flex-wrap gap-3">
          <SendOnWhatsApp
            phone={done.phone}
            message={welcomeMessage(done)}
            label="WhatsApp par bhejein"
          />
          <Button variant="outline" onClick={() => setDone(null)}>
            Add another
          </Button>
          <Button onClick={onDone}>Done</Button>
        </div>
      </Card>
    );
  }

  const normalised = normaliseCustomerPhone(phone);

  return (
    <Card className="mb-8 p-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
        /* Two across in between, one row once there is room — the same
           reasoning as the entry form below. */
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_10rem_auto] xl:items-end"
      >
        <div>
          <Label htmlFor="new-name">Name</Label>
          <Input
            id="new-name"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5"
          />
        </div>

        <div>
          <Label htmlFor="new-phone">Mobile number</Label>
          <Input
            id="new-phone"
            value={phone}
            inputMode="tel"
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0321 1234567"
            className="mt-1.5"
          />
          <p className="nums mt-1 text-xs text-warmgrey">
            {phone.trim() === ""
              ? "This is what they sign in with."
              : normalised
                ? `Filed as +${normalised}`
                : "Not a number this can file."}
          </p>
        </div>

        <div>
          <Label htmlFor="new-pin">PIN</Label>
          <Input
            id="new-pin"
            value={pin}
            inputMode="numeric"
            maxLength={PIN_LENGTH}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className="nums mt-1.5 tracking-[0.3em]"
          />
          <button
            type="button"
            onClick={() => setPin(suggestPin())}
            className="mt-1 text-xs font-medium text-gold-deep underline"
          >
            Suggest another
          </button>
        </div>

        <Button type="submit" disabled={create.isPending || !normalised || !isValidPin(pin)}>
          {create.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Add
        </Button>

        {fault ? (
          <div className="sm:col-span-2 xl:col-span-4">
            <FieldError message={fault} />
          </div>
        ) : null}
      </form>
    </Card>
  );
}

function PinReset({ customer }: { customer: CustomerBalance }) {
  const [pin, setPin] = useState<string | null>(null);

  const reset = useMutation({
    mutationFn: (next: string) => resetCustomerPin(customer.customer_id, next),
  });

  if (reset.isSuccess && pin) {
    return (
      <div className="space-y-3">
        <Banner tone="ok">
          New PIN for {customer.name}: <span className="nums tracking-[0.3em]">{pin}</span> — give
          it to them now, it is not shown again.
        </Banner>
        <SendOnWhatsApp
          phone={customer.phone}
          message={newPinMessage({ name: customer.name, phone: customer.phone, pin })}
          label="WhatsApp par bhejein"
        />
      </div>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        disabled={reset.isPending}
        onClick={() => {
          const next = suggestPin();
          setPin(next);
          reset.mutate(next);
        }}
      >
        {reset.isPending ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <KeyRound className="h-4 w-4" aria-hidden="true" />
        )}
        {customer.has_sign_in ? "New PIN" : "Give a sign-in"}
      </Button>
      {reset.error ? <Banner tone="error">{(reset.error as Error).message}</Banner> : null}
    </>
  );
}
