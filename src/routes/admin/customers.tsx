import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  KeyRound,
  Loader2,
  Search,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";

import {
  Banner,
  Card,
  Chip,
  ConfirmButton,
  FieldError,
  Meta,
  PageHeading,
  Select,
  StatCard,
  StatRow,
  blockTitle,
  fieldHint,
  type Tone,
} from "@/components/admin/ui";
import { Button, ButtonIcon } from "@/components/ui/button";
import { ShareCardButton } from "@/components/ui/ShareCardButton";
import { Input } from "@/components/ui/input";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

import {
  createCustomer,
  customerWhatsAppLink,
  deleteCustomer,
  deleteEntry,
  fetchCustomerBalances,
  fetchCustomerLedger,
  recordEntry,
  resetCustomerPin,
  OFFERED_KINDS,
  extraBoxesFor,
  hasMoney,
  keptKindFor,
  netEffectOf,
  newPinMessage,
  setCustomerArchived,
  suggestPin,
  welcomeMessage,
  type AdminLedgerEntry,
  type CustomerBalance,
  type EntryExtras,
  type NewEntry,
} from "@/lib/customer-admin";
import {
  boardRateFor,
  entryNote,
  isPricedKind,
  priceEntry,
  workingLine,
  type Pricing,
} from "@/lib/entry-pricing";
import {
  LEDGER_KINDS,
  LEDGER_KIND_INFO,
  METAL_WORDS,
  PIECE_CATEGORIES,
  PIN_LENGTH,
  directionOf,
  formatLedgerGrams,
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
import { ledgerDay } from "@/lib/pkt";
import { fetchPortfolioUsage } from "@/lib/portfolio-usage";
import { fetchRateSnapshot, formatRateStamp, TOLA_IN_GRAMS } from "@/lib/rates";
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
      <PageHeading title="Customers">
        <Button onClick={() => setAdding((v) => !v)}>
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          {adding ? "Close" : "New customer"}
        </Button>
      </PageHeading>

      {adding ? (
        <NewCustomerForm
          onDone={() => {
            setAdding(false);
            refresh();
          }}
        />
      ) : null}

      {/* First, because the question at the counter is about the one person
          standing there, and the totals are for when nobody is. */}
      <div className="relative mb-4">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-warmgrey"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Name or mobile number"
          aria-label="Search customers by name or mobile number"
          className="h-12 bg-card pl-10"
        />
      </div>

      <StatRow money>
        <StatCard
          label="Out on udhaar"
          value={formatLedgerPKR(totals.owed)}
          hint={`${totals.owing} ${totals.owing === 1 ? "account" : "accounts"} owing`}
          tone="callback"
          icon={Wallet}
        />
        <StatCard
          label="Held for customers"
          value={formatLedgerPKR(totals.credit)}
          hint="Paid in advance of a piece"
          tone="settled"
          icon={Wallet}
        />
        <StatCard label="Accounts" value={all.length} tone="product" icon={Users} />
      </StatRow>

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

      <PortfolioUsageTile />
    </div>
  );
}

// ---------------------------------------------------------------------------
// My Gold Portfolio, as totals
// ---------------------------------------------------------------------------

/**
 * How the app's gold portfolio is being used, and nothing about by whom.
 *
 * Counts and one sum, from portfolio_usage_summary(): no names, no numbers, no
 * link into anybody's book. There is nothing to open, by design. The portfolio
 * tables refuse administrators the way they refuse everybody else, so a
 * customer's holdings are not the shop's business even from this page.
 */
function PortfolioUsageTile() {
  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "portfolio-usage"],
    queryFn: fetchPortfolioUsage,
  });

  const grams = (value: number) =>
    value.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  const tola = (value: number) =>
    (value / TOLA_IN_GRAMS).toLocaleString("en-US", {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    });

  return (
    <section className="mt-10" aria-labelledby="portfolio-usage">
      <h2 id="portfolio-usage" className={blockTitle}>
        My Gold Portfolio, all users
      </h2>

      {error ? (
        <Banner tone="error" className="mt-4">
          {(error as Error).message}
        </Banner>
      ) : isPending ? (
        <Skeleton className="mt-3 h-40 w-full rounded-[14px]" />
      ) : (
        <Card className="mt-3 p-4 sm:p-5">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
            {(
              [
                ["Signed up", data.portfolios, null],
                ["Keeping a book", data.active, null],
                ["Entries", data.entries, `${data.recentEntries} in 30 days`],
                ["Gold held", `${grams(data.heldGrams)} g`, `${tola(data.heldGrams)} tola`],
              ] as const
            ).map(([label, value, also]) => (
              <div key={label}>
                <dt className="text-[13px] text-warmgrey">{label}</dt>
                <dd className="nums mt-0.5 text-lg font-semibold text-ink">
                  {value}
                  {also ? (
                    <span className="block text-[13px] font-normal text-warmgrey">{also}</span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>

          {data.purities.length > 0 ? (
            <div className="nums mt-4 flex flex-wrap gap-2 border-t border-ink/8 pt-4">
              {data.purities.map((row) => (
                <Chip key={row.purity} tone="gold">
                  {row.purity}: {row.entries} {row.entries === 1 ? "entry" : "entries"}
                </Chip>
              ))}
            </div>
          ) : null}
        </Card>
      )}
    </section>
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
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-champagne/15 sm:px-5"
      >
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block font-semibold break-words",
              customer.archived_at ? "text-warmgrey" : "text-ink",
            )}
          >
            {customer.name}
          </span>
          <span className="nums mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-warmgrey">
            <span>+{customer.phone}</span>
            <span>
              {customer.entries} {customer.entries === 1 ? "entry" : "entries"}
            </span>
            {customer.last_entry_on ? <span>{ledgerDay(customer.last_entry_on)}</span> : null}
            {customer.archived_at ? <Chip>Closed</Chip> : null}
            {customer.has_sign_in ? null : <Chip>No sign-in</Chip>}
          </span>
        </span>

        <span className="nums shrink-0 text-right text-[13px]">
          <span
            className={cn(
              "block text-lg leading-tight font-semibold",
              standing === "owes" ? "text-callback" : null,
              standing === "credit" ? "text-settled" : null,
              standing === "clear" ? "text-warmgrey" : null,
            )}
          >
            {formatLedgerPKR(balance)}
          </span>
          <span className="mt-0.5 block text-warmgrey">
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
                  "mt-0.5 block font-medium",
                  metal === "gold" ? "text-gold-deep" : "text-silver",
                )}
              >
                {METAL_WORDS[metal].urdu} {formatTola(grams)}{" "}
                {standing === "held" ? "held" : "overdrawn"}
              </span>
            );
          })}
        </span>

        <ChevronDown
          className={cn(
            "mt-1 h-4 w-4 shrink-0 text-warmgrey transition-transform",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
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

  /* The other kind of removal: the account should never have existed. Closing
     one keeps the history; this takes the customer, their entries and their
     sign-in together -- see deleteCustomer. */
  const purge = useMutation({
    mutationFn: () => deleteCustomer(customer.customer_id),
    onSuccess: onChanged,
  });

  /* What the shop is holding for this customer, from the same view the row
     above reads. The form needs it: a purchase is weighed against the sona
     already jama, and the counter should not have to close the panel to see
     how much that is. */
  const held: ReadonlyArray<{ metal: Metal; grams: number }> = [
    { metal: "gold", grams: Number(customer.gold_g) },
    { metal: "silver", grams: Number(customer.silver_g) },
  ];

  return (
    <div className="border-t border-ink/8 bg-champagne/15 p-4 sm:p-5">
      <EntryForm customerId={customer.customer_id} held={held} onSaved={onChanged} />

      <h2 className={cn(blockTitle, "mt-8 mb-1")}>The book</h2>

      {error ? <Banner tone="error">{(error as Error).message}</Banner> : null}

      {isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : (data ?? []).length === 0 ? (
        <p className="mt-2 text-sm text-warmgrey">Nothing recorded yet.</p>
      ) : (
        <ul className="divide-y divide-ink/8">
          {(data ?? []).map((row) => {
            const up = directionOf(row.kind) === 1;
            /* A metal kind carries no money, so showing "Rs. 0" against it
               would be a figure that means nothing. */
            const figure = isMetalKind(row.kind)
              ? formatTola(Number(row.weight_g ?? 0))
              : formatLedgerPKR(Number(row.amount_pkr));
            const piece = pieceLine(row);
            return (
              <li key={row.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    {/* Money rows keep the two directions they have always had;
                        a metal row takes the colour of its metal, because which
                        way it moves matters less than which total it is in. */}
                    <Chip tone={rowTone(row.kind, up)}>{LEDGER_KIND_INFO[row.kind].label}</Chip>
                    <span className="nums text-[13px] text-warmgrey">
                      {ledgerDay(row.happened_on)}
                    </span>
                  </p>
                  {/* The piece first, in the order the shop says it -- what it
                      was, how pure, how heavy -- and the note under it: the
                      polish or kaat and the rate, or whatever was typed. The
                      chip already says what kind of entry it is, so the line
                      does not say it again. */}
                  {piece || row.description ? (
                    <p className="nums mt-1.5 text-sm break-words text-ink">
                      {piece ?? row.description}
                    </p>
                  ) : null}
                  {piece && row.description ? (
                    <p className="nums mt-0.5 text-[13px] break-words text-warmgrey">
                      {row.description}
                    </p>
                  ) : null}
                </div>
                <span
                  className={cn(
                    "nums shrink-0 text-sm font-semibold",
                    up ? "text-callback" : "text-settled",
                  )}
                >
                  {isMetalKind(row.kind) === up ? "−" : "+"} {figure}
                </span>
                {/* Asked first: there is no taking this back, and the balance
                    the customer sees moves the moment it goes. */}
                <ConfirmButton
                  iconOnly
                  /* Named by what the entry actually is: "the entry of Rs. 0"
                     is what a screen reader said on every gold row. */
                  label={`Remove the entry of ${figure} on ${ledgerDay(row.happened_on)}`}
                  question={`Remove ${figure}?`}
                  confirmLabel="Yes, remove"
                  busy={remove.isPending}
                  onConfirm={() => remove.mutate(row.id)}
                  className="-my-2.5 -mr-3"
                />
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

      <h2 className={cn(blockTitle, "mt-8 mb-3")}>Send the statement</h2>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <SendStatement customer={customer} entries={data ?? []} />
      </div>

      <h2 className={cn(blockTitle, "mt-8 mb-3")}>The account</h2>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <PinReset customer={customer} />
        <Button variant="outline" onClick={() => archive.mutate()} disabled={archive.isPending}>
          <ButtonIcon>
            {archive.isPending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : customer.archived_at ? (
              <ArchiveRestore aria-hidden="true" />
            ) : (
              <Archive aria-hidden="true" />
            )}
          </ButtonIcon>
          {customer.archived_at ? "Reopen" : "Close it"}
        </Button>

        {/* Last, and asked twice. The question names what goes with it: a
            balance the shop still wants is not something to find out about
            after the row has gone. */}
        <ConfirmButton
          className="col-span-2 sm:ml-auto"
          label="Delete this customer"
          question={`Delete ${customer.name}, ${customer.entries} ${
            customer.entries === 1 ? "entry" : "entries"
          } and their sign-in?`}
          confirmLabel="Yes, delete it all"
          busy={purge.isPending}
          onConfirm={() => purge.mutate()}
        />
      </div>

      {purge.error ? (
        <Banner tone="error" className="mt-3">
          {(purge.error as Error).message}
        </Banner>
      ) : null}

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
 * so a weight with no purity reads "11.664 g" and not ", 11.664 g".
 */
function pieceLine(row: {
  gold_category: string | null;
  purity: string | null;
  weight_g: number | string | null;
}): string | null {
  const weight = row.weight_g === null ? null : Number(row.weight_g);
  /* Grams first here, as the scale read them, with the tola in brackets:
     "2.000 g (0.171 tola)". */
  const parts = [
    row.gold_category,
    row.purity,
    weight !== null && Number.isFinite(weight) && weight > 0
      ? `${weight.toFixed(3)} g (${formatTola(weight)})`
      : null,
  ].filter((part): part is string => Boolean(part));

  return parts.length > 0 ? parts.join(", ") : null;
}

/**
 * The colour a row of the book wears.
 *
 * Money keeps the two directions it has always had -- violet for what adds to
 * a debt, green for what takes it away. A metal row takes the colour of its
 * metal instead: on a page that is mostly rupees, the question about a gold
 * line is which metal it is, not which way it points, and the weight beside it
 * already carries the sign.
 */
function rowTone(kind: LedgerKind, up: boolean): Tone {
  const moves = LEDGER_KIND_INFO[kind].moves;
  if (moves === "gold") return "gold";
  if (moves === "silver") return "silver";
  return up ? "callback" : "settled";
}

/** The three groups the dropdown is divided into, so the kinds read as
 *  "money, gold, silver" rather than as a list to scroll. */
const KIND_GROUPS = [
  { moves: "money", label: "Paisa" },
  { moves: "gold", label: "Sona" },
  { moves: "silver", label: "Chandi" },
] as const;

/** What the form says when it cannot price an entry, keyed by the reason. */
const UNPRICED: Record<Exclude<Pricing, { ok: true }>["reason"], string> = {
  "no-rate": "Today's rate has not loaded, so type the amount.",
  "no-weight": "Give the weight and the amount is worked out from today's rate.",
  "no-purity": "Pick the purity and the amount is worked out from today's rate.",
  "needs-kaat": "Type the kaat to price it. Below 24K the kaat decides the figure.",
  "kaat-too-high": "Kaat cannot be 96 rati (a whole tola) or more.",
};

/** A figure the form is offering, put in the box above it by a tap. */
const useIt =
  "nums inline-flex min-h-11 items-center text-left text-[13px] font-medium text-gold-deep underline underline-offset-2";

function EntryForm({
  customerId,
  held,
  onSaved,
}: {
  customerId: string;
  /** Both metals, as the balances view has them: positive is the shop
   *  holding the customer's, negative is the customer holding the shop's. */
  held: ReadonlyArray<{ metal: Metal; grams: number }>;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState<LedgerKind>("sale");
  /* What the person typed into Amount, or null while it is following the rate.
     Null is the point: a figure that follows the rate keeps following it as the
     weight is corrected, and a figure somebody typed is never overwritten. */
  const [typedAmount, setTypedAmount] = useState<string | null>(null);
  const [day, setDay] = useState(todayValue);
  const [description, setDescription] = useState("");
  const [goldCategory, setGoldCategory] = useState("");
  const [purity, setPurity] = useState("");
  const [weight, setWeight] = useState("");
  /* Polish on a sale in GRAMS per tola, kaat on a purchase in RATI per tola --
     the sheet's own units, side by side on purpose. */
  const [perTola, setPerTola] = useState("");
  /* A rate typed at the counter, or null while the box is following the board.
     The same arrangement as typedAmount above, for the same reason: a rate
     nobody has touched keeps up with the board as the purity is changed, and
     one somebody typed is never quietly replaced. */
  const [typedRate, setTypedRate] = useState<string | null>(null);
  /* The piece was bought but left at the shop. Files a metal row beside the
     sale -- see keepsMetal in customer-admin.ts. */
  const [keepsMetal, setKeepsMetal] = useState(false);
  /* The extra boxes a sale or a purchase offers, keyed as entryRows reads them.
     Each one filled files its own row. */
  const [extras, setExtras] = useState<Record<keyof EntryExtras, string>>({
    chargePkr: "",
    discountPkr: "",
    cashPkr: "",
  });
  const [fault, setFault] = useState<string | null>(null);

  const rates = useQuery({ queryKey: ["rates", "snapshot"], queryFn: fetchRateSnapshot });

  /*
   * A metal kind is about metal, not money. Its amount is zero -- the shop is
   * holding a customer's gold or silver, not owing rupees for it -- so the
   * money box goes away and the weight becomes the required field. The
   * migration explains why these are separate totals and not one.
   */
  const metal = isMetalKind(kind);
  const which = metalOf(kind);
  const boxes = extraBoxesFor(kind);
  const sale = kind === "sale";
  /* Which row a kept piece would file. From the same function that files it,
     so the tick's own label cannot promise one metal and save the other. */
  const keptKind = keptKindFor(purity === "" ? null : purity);

  /* What the shop is already holding, and which of the two this entry is
     about: a metal kind says so itself, and on a sale or a purchase the
     purity does. Shown so a purchase can be weighed against what is already
     jama rather than against memory. */
  const holding = held.filter(({ metal, grams }) => metalStandingOf(grams, metal) !== "none");
  const subject: Metal = which ?? (keptKind === "silver_in" ? "silver" : "gold");
  const heldNow = held.find((m) => m.metal === subject)?.grams ?? 0;

  const number = (raw: string): number | null => (raw.trim() === "" ? null : Number(raw));
  const weightG = number(weight);
  const hasWeight = weightG !== null && Number.isFinite(weightG) && weightG > 0;

  /* What the board says for this piece, whether or not it is what prices it.
     Read here as well as inside priceEntry so the rate box can be filled in
     before there is a weight to price, and so a typed rate can be shown
     beside the figure it replaced. */
  const boardRate = isPricedKind(kind) ? boardRateFor(kind, purity, rates.data) : null;
  const pricing: Pricing | null = isPricedKind(kind)
    ? priceEntry(
        {
          kind,
          purity,
          weightG,
          perTola: number(perTola),
          ratePerTola: typedRate === null ? null : number(typedRate),
        },
        rates.data,
      )
    : null;
  const ratedAmount = pricing?.ok ? String(pricing.amount) : null;
  const amount = metal ? "" : (typedAmount ?? ratedAmount ?? "");
  const followsRate = typedAmount === null && ratedAmount !== null;
  const typedOver =
    typedAmount !== null && pricing?.ok === true && Number(typedAmount) !== pricing.amount;

  const typed = (): NewEntry => {
    const amountPkr = metal ? 0 : Number(amount || 0);
    return {
      customerId,
      kind,
      amountPkr,
      happenedOn: day,
      description: entryNote(description, pricing, amountPkr),
      goldCategory,
      purity,
      weightG,
      extras: {
        chargePkr: number(extras.chargePkr),
        discountPkr: number(extras.discountPkr),
        cashPkr: number(extras.cashPkr),
      },
      keepsMetal,
    };
  };

  const save = useMutation({
    mutationFn: () => recordEntry(typed()),
    onSuccess: () => {
      setTypedAmount(null);
      setDescription("");
      setWeight("");
      setPerTola("");
      /* Back to the board for the next piece. A rate agreed with the customer
         standing here is not the rate for the one after them, and a figure
         left in the box is the kind of thing nobody re-reads. */
      setTypedRate(null);
      setKeepsMetal(false);
      setExtras({ chargePkr: "", discountPkr: "", cashPkr: "" });
      setFault(null);
      onSaved();
    },
    onError: (e) => setFault(e instanceof Error ? e.message : "Could not save that."),
  });

  const valid = metal ? hasWeight : hasMoney(typed());
  const up = directionOf(kind) === 1;

  /* What the whole form will do to the balance, from the same function that
     files the rows. Only worth showing once an extra box is in play: on a
     plain entry it would just repeat the amount back. */
  const extrasFilled = boxes.some((box) => extras[box.key].trim() !== "");
  const net = valid && extrasFilled ? netEffectOf(typed()) : null;

  /* The board the figure came from, and whether it is today's. A rate from
     yesterday priced into today's book is the kind of mistake nobody sees. */
  const board = rates.data?.date ? rates.data : null;
  const stale = board !== null && board.date !== todayValue();

  const id = (field: string) => `${field}-${customerId}`;

  /*
   * The fields, named so that the three shapes this form takes can each put
   * them in the order the counter works in. Two across on a phone and four on
   * anything wider, whatever the shape.
   */
  const amountField = (
    <div className={pricing ? undefined : "col-span-2"}>
      <Label htmlFor={id("amount")}>Amount (Rs)</Label>
      <Input
        id={id("amount")}
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        value={amount}
        onChange={(e) => setTypedAmount(e.target.value)}
        className={cn("nums mt-1.5 font-semibold", followsRate ? "bg-champagne/40" : "bg-card")}
      />
      {/* Which way it will move the balance, before it is saved. The one
          thing somebody filing an entry in a hurry can get backwards --
          and `purchase` means the shop buying, so it is a credit. */}
      <p className={cn(fieldHint, "font-medium", up ? "text-callback" : "text-settled")}>
        {up ? "Adds to what they owe" : "Reduces what they owe"}
      </p>
      {typedOver && pricing?.ok ? (
        <button type="button" onClick={() => setTypedAmount(null)} className={useIt}>
          Rate gives {formatLedgerPKR(pricing.amount)}. Use it
        </button>
      ) : null}
    </div>
  );

  const whatField = (
    <div className={cn("col-span-2", metal && "sm:col-span-4")}>
      <Label htmlFor={id("what")}>What for</Label>
      <Input
        id={id("what")}
        value={description}
        maxLength={300}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="22K bangles, 2 tola"
        className="mt-1.5 bg-card"
      />
    </div>
  );

  const pieceFields = (
    <>
      <div>
        <Label htmlFor={id("cat")}>Category</Label>
        <Select
          id={id("cat")}
          value={goldCategory}
          onChange={(e) => setGoldCategory(e.target.value)}
          className="mt-1.5"
        >
          <option value="">Not given</option>
          {PIECE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <Label htmlFor={id("purity")}>Purity</Label>
        {/* Karat for gold, fineness for silver: 925 is not a karat and "22K
            chandi" is not a thing anybody at this counter would say. */}
        <Select
          id={id("purity")}
          value={purity}
          onChange={(e) => setPurity(e.target.value)}
          className="mt-1.5"
        >
          <option value="">Not given</option>
          {puritiesFor(kind).map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </Select>
      </div>

      <div className={pricing ? undefined : "col-span-2"}>
        <Label htmlFor={id("weight")}>Weight (g)</Label>
        <Input
          id={id("weight")}
          type="number"
          inputMode="decimal"
          min="0.001"
          step="0.001"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder="11.664"
          className="nums mt-1.5 bg-card"
        />
        {/* Grams go in because that is what the scale shows; tola comes back
            because that is what the counter says. Live, so a slipped decimal
            point is obvious before it is saved. */}
        <p className={cn(fieldHint, "nums")}>
          {hasWeight
            ? formatTola(weightG)
            : metal
              ? `A weight is needed for ${which === "silver" ? "chandi" : "sona"}.`
              : "\u00a0"}
        </p>
        {/* The whole of what is jama, in one tap: the piece going back over
            the counter is the commonest thing this box is filled with. */}
        {heldNow > 0 ? (
          <button type="button" onClick={() => setWeight(String(heldNow))} className={useIt}>
            Jama {formatLedgerGrams(heldNow)}. Use it
          </button>
        ) : null}
      </div>
    </>
  );

  const rateFields = pricing ? (
    <>
      <div>
        <Label htmlFor={id("per-tola")}>{sale ? "Polish / tola (g)" : "Kaat (rati / tola)"}</Label>
        <Input
          id={id("per-tola")}
          type="number"
          inputMode="decimal"
          min="0"
          step={sale ? "0.001" : "any"}
          value={perTola}
          onChange={(e) => setPerTola(e.target.value)}
          placeholder={sale ? "0.5" : "20"}
          className="nums mt-1.5 bg-card"
        />
        {/* The grams it comes to and the weight that is priced, so the two
            readings -- per tola and in all -- can be checked against each
            other at the counter. */}
        <p className={cn(fieldHint, "nums")}>
          {pricing.ok && pricing.perTola > 0
            ? `${sale ? "+" : "\u2212"}${pricing.adjustG.toFixed(3)} g = ${pricing.pricedG.toFixed(3)} g${sale ? "" : " of 24K"}`
            : sale
              ? "Optional"
              : "\u00a0"}
        </p>
      </div>

      {/*
        The rate itself, which until now was the board's and nobody else's.
        It starts on the board's figure and is tinted while it is still
        following it, the same signal the Amount box uses; typing in it
        prices the piece at what was actually agreed, and the working line
        below, the note in the book and the statement all follow.

        A purchase shows the 24K rate here, because that is the one its
        figure is built on -- see entry-pricing.ts.
      */}
      <div>
        <Label htmlFor={id("rate")}>Rate / tola (Rs)</Label>
        <Input
          id={id("rate")}
          type="number"
          inputMode="decimal"
          min="0"
          step="1"
          value={typedRate ?? (boardRate ? String(boardRate.perTola) : "")}
          onChange={(e) => setTypedRate(e.target.value)}
          placeholder={boardRate ? String(boardRate.perTola) : "Rate"}
          className={cn(
            "nums mt-1.5",
            typedRate === null && boardRate ? "bg-champagne/40" : "bg-card",
          )}
        />
        {typedRate !== null && boardRate ? (
          <button type="button" onClick={() => setTypedRate(null)} className={useIt}>
            Board {boardRate.karat} {formatLedgerPKR(boardRate.perTola)}. Use it
          </button>
        ) : (
          <p className={cn(fieldHint, "nums")}>
            {boardRate ? `${boardRate.karat} on the board` : "\u00a0"}
          </p>
        )}
      </div>
    </>
  ) : null;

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
    >
      {/*
        What is already in this customer's name, in both units, before a gram
        of this entry is typed. Nothing at all when the shop holds neither
        metal: a "0.000 g" against every cash customer is a figure that teaches
        the eye to skip the line.
      */}
      {holding.length > 0 ? (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-ink/75">Dukaan ke paas</span>
          {holding.map(({ metal, grams }) => (
            <Chip key={metal} tone={metal === "gold" ? "gold" : "silver"}>
              <span className="nums">
                {METAL_WORDS[metal].urdu} {formatLedgerGrams(grams)} ({formatTola(grams)})
                {metalStandingOf(grams, metal) === "over" ? " zyada nikla" : null}
              </span>
            </Chip>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4 sm:grid-cols-4 sm:gap-x-4">
        <div className="col-span-2">
          <Label htmlFor={id("kind")}>What happened</Label>
          <Select
            id={id("kind")}
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as LedgerKind);
              /* Polish and kaat are the same box pointing opposite ways: a
                 polish carried over into a purchase would be read as kaat.
                 The rate is the same story -- a selling rate carried into a
                 purchase would pay a customer the shop's own price -- and a
                 piece kept at the shop is only a thing a sale can be. */
              setPerTola("");
              setTypedRate(null);
              setKeepsMetal(false);
            }}
            className="mt-1.5"
          >
            {/* Charge, deduction and discount are not offered: they live inside
                the sale and the purchase now. Rows already filed with them still
                show in the book below -- see OFFERED_KINDS. */}
            {KIND_GROUPS.map((group) => (
              <optgroup key={group.moves} label={group.label}>
                {OFFERED_KINDS.filter((k) => LEDGER_KIND_INFO[k].moves === group.moves).map((k) => (
                  <option key={k} value={k}>
                    {LEDGER_KIND_INFO[k].label} — {LEDGER_KIND_INFO[k].urdu}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </div>

        <div className="col-span-2">
          <Label htmlFor={id("day")}>Day</Label>
          <Input
            id={id("day")}
            type="date"
            value={day}
            max={todayValue()}
            onChange={(e) => setDay(e.target.value)}
            className="nums mt-1.5 bg-card"
          />
        </div>

        {/*
          On a sale or a purchase the piece comes before the amount, because
          its weight is where the amount comes from: weight, polish or kaat,
          rate, amount, in the order the counter works it out. On a metal kind
          there is no amount and the weight is the entry. Anything else is
          money first, and the piece only if there is one.
        */}
        {pricing ? (
          <>
            {pieceFields}
            {rateFields}
            {amountField}
            {whatField}
          </>
        ) : metal ? (
          <>
            {pieceFields}
            {whatField}
          </>
        ) : (
          <>
            {amountField}
            {whatField}
            {pieceFields}
          </>
        )}

        {/*
          How the figure was reached, in one line, or why there is no figure.
          The rate's own date is beside it: a rate from yesterday priced into
          today's book is the kind of mistake nobody sees.
        */}
        {pricing ? (
          <div className="col-span-full space-y-1 text-[13px] text-warmgrey" aria-live="polite">
            {pricing.ok ? (
              <>
                <p className="nums text-sm font-medium text-ink">
                  {workingLine(pricing)} = {formatLedgerPKR(pricing.amount)}
                </p>
                {pricing.derived ? (
                  <p>{pricing.rateKarat} is not on the board, so its rate comes from pathor.</p>
                ) : null}
                {pricing.overBuyBack && pricing.buyBack !== null ? (
                  <p className="nums font-medium text-callback">
                    More than the website's {pricing.buyBackKarat} buy-back before kaat (
                    {formatLedgerPKR(pricing.buyBack)}). Check the kaat.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-sm">
                {pricing.reason === "no-rate" && rates.isPending
                  ? "Loading today's rate…"
                  : UNPRICED[pricing.reason]}
              </p>
            )}
            {board ? (
              <p className={cn(stale && "font-medium text-callback")}>
                {stale ? "Not today's board: " : "Board: "}
                {formatRateStamp(board)}
              </p>
            ) : null}
          </div>
        ) : null}

        {/*
          The extra boxes, on a sale and on a purchase only. Each one that
          carries money files a row of its own, which is why the hint under it
          names the kind it will be filed as: four boxes on one sale become
          four rows that add up on their own, and the person at the counter can
          see that is what is about to happen.
        */}
        {boxes.map((box, index) => {
          const value = extras[box.key];
          return (
            <div
              key={box.key}
              className={cn(
                index === 0 && "col-span-2",
                boxes.length === 1 ? null : index === 0 ? "sm:col-span-2" : "sm:col-span-1",
              )}
            >
              <Label htmlFor={id(box.key)}>{box.label}</Label>
              <Input
                id={id(box.key)}
                type="number"
                inputMode="decimal"
                min="0.01"
                step="0.01"
                value={value}
                onChange={(e) => setExtras((all) => ({ ...all, [box.key]: e.target.value }))}
                className="nums mt-1.5 bg-card"
              />
              <p className={fieldHint}>
                {value.trim() === ""
                  ? box.key === "chargePkr"
                    ? "Optional. On its own, for a repair"
                    : "Optional"
                  : `Files a ${LEDGER_KIND_INFO[box.files].label} row`}
              </p>
            </div>
          );
        })}

        {/*
          Sold, and left here.

          The money side is the sale above; this is the metal side, and the
          two are different totals that must not be added together. Ticking it
          files a Sona jama row for the same weight, so the customer's own
          screen shows the shop holding their gold while they also owe for it.
          Handing the piece over later is a Sona wapas entry.
        */}
        {sale ? (
          <label
            htmlFor={id("jama")}
            className="col-span-full flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-ink/10 bg-card px-3.5 py-2.5"
          >
            <input
              id={id("jama")}
              type="checkbox"
              checked={keepsMetal}
              onChange={(e) => setKeepsMetal(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-primary"
            />
            <span className="text-sm">
              <span className="block font-medium text-ink">
                Jama: the piece stays with the shop
              </span>
              {keepsMetal ? (
                <span
                  className={cn(
                    "nums block text-[13px]",
                    hasWeight ? "text-warmgrey" : "font-medium text-callback",
                  )}
                >
                  {hasWeight
                    ? `Files ${LEDGER_KIND_INFO[keptKind].label} (${LEDGER_KIND_INFO[keptKind].urdu}), ${formatTola(weightG)}`
                    : "Give the weight, or nothing is held"}
                </span>
              ) : null}
            </span>
          </label>
        ) : null}
      </div>

      {/* Last, under everything it is about to file. */}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <Button type="submit" disabled={save.isPending} className="w-full sm:w-auto sm:min-w-40">
          {save.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Record
        </Button>
        {net === null ? null : (
          <p
            className={cn(
              "nums order-first w-full text-sm font-medium sm:order-none sm:w-auto",
              net > 0 ? "text-callback" : "text-settled",
            )}
          >
            {net === 0
              ? "Settled at the counter: nothing owed either way"
              : `${net > 0 ? "They will owe " : "Their credit will rise by "}${formatLedgerPKR(Math.abs(net))}${net > 0 ? " more" : ""}`}
          </p>
        )}
        {fault ? <FieldError message={fault} /> : null}
      </div>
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
    <Button variant="outline" className="col-span-2" asChild>
      <a href={customerWhatsAppLink(phone, message)} target="_blank" rel="noopener noreferrer">
        <ButtonIcon tone="whatsapp">
          <WhatsAppIcon className="h-4 w-4" />
        </ButtonIcon>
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
        shape="pill"
        className="w-full"
      >
        Picture
      </ShareCardButton>
      <ShareCardButton
        render={() => renderStatementPdf(card)}
        title={title}
        text={SITE.name}
        filename={statementFileName(customer.name, day, "pdf")}
        noun="file"
        shape="pill"
        className="w-full"
      >
        PDF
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
      <Card className="mb-5 p-4 sm:p-5">
        <Banner tone="ok">
          {done.name} can now sign in. Give them these now, they are not shown again.
        </Banner>
        <dl className="nums mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-[13px] text-warmgrey">Mobile number</dt>
            <dd className="text-2xl font-semibold text-primary">+{done.phone}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-warmgrey">PIN</dt>
            <dd className="text-2xl font-semibold tracking-[0.3em] text-primary">{done.pin}</dd>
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
    <Card className="mb-5 p-4 sm:p-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
        /* Two across in between, one row once there is room — the same
           reasoning as the entry form below. */
        className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_12rem_auto]"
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
          <p className={cn(fieldHint, "nums")}>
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
          <button type="button" onClick={() => setPin(suggestPin())} className={useIt}>
            Suggest another
          </button>
        </div>

        <Button
          type="submit"
          disabled={create.isPending || !normalised || !isValidPin(pin)}
          className="xl:mt-6"
        >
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
      <div className="col-span-2 space-y-3 sm:w-full">
        <Banner tone="ok">
          New PIN for {customer.name}: <span className="nums tracking-[0.3em]">{pin}</span>. Give it
          to them now, it is not shown again.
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
        <ButtonIcon>
          {reset.isPending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <KeyRound className="h-4 w-4" aria-hidden="true" />
          )}
        </ButtonIcon>
        {customer.has_sign_in ? "New PIN" : "Give a sign-in"}
      </Button>
      {reset.error ? (
        <div className="col-span-2 sm:w-full">
          <Banner tone="error">{(reset.error as Error).message}</Banner>
        </div>
      ) : null}
    </>
  );
}
