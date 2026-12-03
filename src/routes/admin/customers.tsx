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
import { Input } from "@/components/ui/input";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

import {
  createCustomer,
  customerWhatsAppLink,
  newPinMessage,
  deleteEntry,
  fetchCustomerBalances,
  fetchCustomerLedger,
  recordEntry,
  resetCustomerPin,
  setCustomerArchived,
  suggestPin,
  welcomeMessage,
  type CustomerBalance,
} from "@/lib/customer-admin";
import {
  LEDGER_KINDS,
  LEDGER_KIND_INFO,
  PIN_LENGTH,
  directionOf,
  formatLedgerPKR,
  isValidPin,
  normaliseCustomerPhone,
  standingOf,
  toPaisa,
  type LedgerKind,
} from "@/lib/customers";
import { dayName } from "@/lib/pkt";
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
                <span className="min-w-32 flex-1 text-sm text-ink">{row.description ?? "—"}</span>
                <span
                  className={cn("nums text-sm font-medium", up ? "text-callback" : "text-settled")}
                >
                  {up ? "+" : "−"} {formatLedgerPKR(Number(row.amount_pkr))}
                </span>
                <button
                  type="button"
                  onClick={() => remove.mutate(row.id)}
                  disabled={remove.isPending}
                  aria-label={`Remove the entry of ${formatLedgerPKR(Number(row.amount_pkr))} on ${row.happened_on}`}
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

function EntryForm({ customerId, onSaved }: { customerId: string; onSaved: () => void }) {
  const [kind, setKind] = useState<LedgerKind>("purchase");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(todayValue);
  const [description, setDescription] = useState("");
  const [fault, setFault] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      recordEntry({
        customerId,
        kind,
        amountPkr: Number(amount),
        happenedOn: day,
        description,
      }),
    onSuccess: () => {
      setAmount("");
      setDescription("");
      setFault(null);
      onSaved();
    },
    onError: (e) => setFault(e instanceof Error ? e.message : "Could not save that."),
  });

  const typed = Number(amount);
  const valid = amount.trim() !== "" && Number.isFinite(typed) && typed > 0;
  const up = directionOf(kind) === 1;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) {
          setFault("Please give an amount above zero.");
          return;
        }
        save.mutate();
      }}
      /*
        Five fields in a row need about 1100px. Asked for them from sm up, the
        row was squeezed into 800: the "What for" box came out thirty pixels
        wide and the Record button was cut off the right edge. Two across in
        between, and the single row only once there is genuinely room for it —
        the shop files these on a phone behind the counter as often as not,
        where they stack.
      */
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[10rem_9rem_10rem_1fr_auto] xl:items-end"
    >
      <div>
        <Label htmlFor={`kind-${customerId}`}>What happened</Label>
        <Select
          id={`kind-${customerId}`}
          value={kind}
          onChange={(e) => setKind(e.target.value as LedgerKind)}
          className="mt-1.5"
        >
          {LEDGER_KINDS.map((k) => (
            <option key={k} value={k}>
              {LEDGER_KIND_INFO[k].label} — {LEDGER_KIND_INFO[k].urdu}
            </option>
          ))}
        </Select>
      </div>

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
            thing somebody filing an entry in a hurry can get backwards. */}
        <p className={cn("mt-1 text-xs font-medium", up ? "text-callback" : "text-settled")}>
          {up ? "Adds to what they owe" : "Reduces what they owe"}
        </p>
      </div>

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

      {fault ? (
        <div className="sm:col-span-2 xl:col-span-5">
          <FieldError message={fault} />
        </div>
      ) : null}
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
