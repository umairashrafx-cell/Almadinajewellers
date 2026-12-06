import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, Loader2, Package, Wallet } from "lucide-react";

import {
  Banner,
  Card,
  Chip,
  EmptyState,
  FilterPills,
  Flash,
  PageHeading,
  PhoneLink,
  StatCard,
  StatusSelect,
  WhatsAppLink,
  toneBar,
  useFlash,
} from "@/components/admin/ui";
import { CopyTextButton } from "@/components/ui/CopyTextButton";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

import {
  fetchOrderStatusHistory,
  fetchOrders,
  formatEnquiryDate,
  issuePaymentLink,
  setOrderStatus,
  whatsappNumber,
  type AdminOrder,
  type OrderStatus,
} from "@/lib/admin";
import { SITE, formatPKR } from "@/lib/site";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/orders")({
  component: OrdersScreen,
});

const STATUSES: { key: OrderStatus; label: string }[] = [
  { key: "new", label: "New" },
  { key: "confirmed", label: "Confirmed" },
  { key: "awaiting_payment", label: "Awaiting payment" },
  { key: "paid", label: "Paid" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

/** Status drives the accent, so an unworked order is visible at a glance. */
function toneForStatus(status: string) {
  if (status === "new") return "bridal" as const;
  if (status === "confirmed") return "contact" as const;
  if (status === "awaiting_payment") return "bridal" as const;
  if (status === "paid" || status === "completed") return "settled" as const;
  return "neutral" as const;
}

function OrdersScreen() {
  const [filter, setFilter] = useState<OrderStatus | "all">("new");
  const queryClient = useQueryClient();
  const { message, flash } = useFlash();

  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "orders"],
    queryFn: fetchOrders,
  });

  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) => setOrderStatus(id, status),
    onSuccess: (_result, variables) => {
      const label = STATUSES.find((s) => s.key === variables.status)?.label ?? variables.status;
      flash(`Order moved to ${label}.`);
      return queryClient.invalidateQueries({ queryKey: ["admin", "orders"] });
    },
  });

  const all = useMemo(() => data ?? [], [data]);
  const open = all.filter((o) => o.status === "new");

  const openValue = useMemo(() => open.reduce((sum, o) => sum + (o.total_pkr ?? 0), 0), [open]);

  const shown = useMemo(
    () => (filter === "all" ? all : all.filter((o) => o.status === filter)),
    [all, filter],
  );

  return (
    <>
      <PageHeading
        title="Orders"
        hint="Requests placed through the cart. No payment is taken on the website — confirm the weights and the day's rate, then settle in store or on delivery."
      />

      <div className="admin-stagger mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Awaiting confirmation"
          value={open.length}
          tone={open.length > 0 ? "bridal" : "settled"}
          hint={open.length > 0 ? "Call these first" : "All caught up"}
          icon={Package}
        />
        <StatCard
          label="Value awaiting"
          value={formatPKR(openValue)}
          tone="contact"
          hint="At the price quoted"
          icon={Wallet}
        />
        <StatCard label="All time" value={all.length} tone="neutral" />
      </div>

      <FilterPills
        label="Show which orders"
        value={filter}
        onChange={setFilter}
        options={[{ key: "all" as const, label: "All" }, ...STATUSES].map((f) => ({
          key: f.key,
          label: f.label,
          count: f.key === "all" ? all.length : all.filter((o) => o.status === f.key).length,
        }))}
      />

      <Flash message={message} />
      {error ? <Banner tone="error">{(error as Error).message}</Banner> : null}
      {update.error ? <Banner tone="error">{(update.error as Error).message}</Banner> : null}

      {isPending ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No orders here yet"
          {...(filter !== "all"
            ? {
                action: (
                  <button
                    type="button"
                    onClick={() => setFilter("all")}
                    className="inline-flex min-h-11 items-center rounded-lg border border-gold/40 px-4 text-sm font-medium text-ink transition-colors hover:border-gold hover:text-primary md:min-h-9"
                  >
                    Show every order
                  </button>
                ),
              }
            : {})}
        >
          They arrive as customers send them from the cart. Nothing is charged on the website —
          confirm the weights and the day&rsquo;s rate first, then settle at the counter.
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {shown.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              busy={update.isPending && update.variables?.id === order.id}
              onStatus={(status) => update.mutate({ id: order.id, status })}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function OrderCard({
  order,
  busy,
  onStatus,
}: {
  order: AdminOrder;
  busy: boolean;
  onStatus: (status: OrderStatus) => void;
}) {
  const tone = toneForStatus(order.status);
  const wa = whatsappNumber(order.phone);

  return (
    <li>
      <Card className="relative overflow-hidden">
        <span className={cn("absolute inset-y-0 left-0 w-1", toneBar(tone))} aria-hidden="true" />

        <div className="p-5 pl-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="flex flex-wrap items-center gap-2">
                <span className="nums font-semibold tracking-widest text-primary">
                  {order.reference}
                </span>
                <Chip tone={tone}>{order.status}</Chip>
              </p>
              <p className="mt-1 text-sm text-ink">
                {order.name}
                {order.city ? ` · ${order.city}` : ""}
              </p>
              <p className="nums mt-1 text-xs text-warmgrey">
                {formatEnquiryDate(order.created_at)}
              </p>
            </div>

            <div className="text-right">
              <p className="nums font-display text-2xl text-primary">
                {formatPKR(order.total_pkr)}
              </p>
              <p className="nums text-xs text-warmgrey">
                {order.item_count} {order.item_count === 1 ? "piece" : "pieces"}
              </p>
            </div>
          </div>

          {/*
            The SKU moves under the name on a phone. On one line with the
            price it was clipped to "AMJ-RNG…", and the SKU is what gets read
            out over the counter.
          */}
          <ul className="mt-4 divide-y divide-gold/15 border-t border-gold/15">
            {order.items.map((item, i) => (
              <li key={`${item.sku}-${i}`} className="flex items-start gap-3 py-2 text-sm">
                <span className="nums w-8 shrink-0 text-warmgrey">{item.quantity}×</span>
                <span className="min-w-0 flex-1 text-ink">
                  {item.name}
                  <span className="nums mt-0.5 block text-xs text-warmgrey sm:mt-0 sm:ml-2 sm:inline">
                    {item.sku} · {item.karat}
                  </span>
                </span>
                <span className="nums shrink-0 text-ink">
                  {formatPKR(item.unitPricePkr * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          {order.notes ? (
            <p className="mt-4 whitespace-pre-wrap rounded-lg bg-champagne/25 px-4 py-3 text-sm leading-relaxed text-ink">
              {order.notes}
            </p>
          ) : null}

          <PayLink order={order} />

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <PhoneLink phone={order.phone} />
            <WhatsAppLink digits={wa} />

            <StatusSelect
              id={`status-${order.id}`}
              label="Order"
              value={order.status}
              options={STATUSES}
              busy={busy}
              onChange={onStatus}
            />
          </div>

          <Trail orderId={order.id} />
        </div>
      </Card>
    </li>
  );
}

/**
 * The pay link for an order, and the amount it charges.
 *
 * Deliberately not automatic. The quote on the order was rebuilt from the
 * day's rate against a catalogue weight; the figure that matters is the one
 * agreed at the counter after the piece was weighed, and only a person knows
 * it. So the amount starts at the quote and is typed over.
 *
 * Issuing twice is safe and is the point: the link does not change, so one
 * already sent on WhatsApp keeps working, and a re-quote just changes what
 * it asks for.
 */
function PayLink({ order }: { order: AdminOrder }) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState(String(order.amount_due_pkr ?? order.total_pkr));

  const issue = useMutation({
    mutationFn: () => issuePaymentLink(order.id, Number(amount)),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin", "orders"] }),
  });

  const url = order.pay_token ? `${SITE.origin}/pay/${order.pay_token}` : null;
  const typed = Number(amount);
  const usable = Number.isFinite(typed) && typed >= 1;

  return (
    <div className="mt-5 rounded-lg border border-gold/30 bg-champagne/15 p-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[9rem] flex-1 sm:flex-none">
          <label
            className="block text-xs font-semibold uppercase tracking-widest text-warmgrey"
            htmlFor={`amount-${order.id}`}
          >
            Agreed amount
          </label>
          <Input
            id={`amount-${order.id}`}
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
            className="nums mt-1 bg-card sm:w-40"
          />
        </div>
        <button
          type="button"
          disabled={!usable || issue.isPending}
          onClick={() => issue.mutate()}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-ivory transition-opacity hover:opacity-90 disabled:opacity-50 md:min-h-9"
        >
          {issue.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {url ? "Update the amount" : "Create a pay link"}
        </button>
      </div>

      {order.amount_due_pkr != null && url ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="nums break-all text-xs text-warmgrey">{url}</span>
          <CopyTextButton
            text={url}
            label="Copy link"
            announce="Payment link copied to the clipboard"
            className="h-8 px-3 text-xs"
          />
          <span className="nums text-xs text-ink">asks for {formatPKR(order.amount_due_pkr)}</span>
        </div>
      ) : (
        <p className="mt-2 text-xs leading-relaxed text-warmgrey">
          Send this to the customer once the weight and the day's rate are agreed. Nothing is
          charged until they pay it, and Easypaisa tells us — not the customer's browser.
        </p>
      )}

      {issue.isError ? (
        <p className="mt-2 text-xs text-destructive">
          {issue.error instanceof Error ? issue.error.message : "That did not work."}
        </p>
      ) : null}
    </div>
  );
}

/**
 * How this order got where it is.
 *
 * Folded away, and read only when somebody opens it. The trail matters when a
 * customer is on the phone asking why their order has not moved, which is rare
 * enough that fetching it for five hundred orders nobody asked about would be
 * the wrong trade.
 *
 * A failure is shown rather than swallowed. An empty trail and a trail that
 * could not be read look identical once the difference is hidden, and they
 * mean opposite things: the first is an order placed before the trigger
 * existed, the second is the migration not having been applied.
 */
function Trail({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false);

  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "orders", orderId, "history"],
    queryFn: () => fetchOrderStatusHistory(orderId),
    enabled: open,
  });

  return (
    <div className="mt-5 border-t border-gold/15 pt-3">
      <button
        type="button"
        onClick={() => setOpen((was) => !was)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-warmgrey transition-colors hover:text-primary"
      >
        <History className="h-3.5 w-3.5" aria-hidden="true" />
        {open ? "Hide history" : "History"}
      </button>

      {open ? (
        <div className="mt-3">
          {isPending ? (
            <p className="text-xs text-warmgrey">Reading the trail…</p>
          ) : error ? (
            <Banner tone="error">{(error as Error).message}</Banner>
          ) : data && data.length > 0 ? (
            <ol className="grid gap-1.5">
              {data.map((step) => (
                <li key={step.id} className="flex flex-wrap items-baseline gap-x-2 text-xs">
                  <span className="font-medium text-ink">
                    {step.action === "placed"
                      ? "Placed"
                      : `${step.old_status ?? "unknown"} → ${step.new_status}`}
                  </span>
                  <span className="nums text-warmgrey">{formatEnquiryDate(step.changed_at)}</span>
                  <span className="text-warmgrey">
                    {step.changed_by_email ??
                      (step.action === "placed" ? "by the customer" : "not signed in")}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-xs text-warmgrey">
              Nothing recorded. An order placed before this was switched on carries no trail.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
