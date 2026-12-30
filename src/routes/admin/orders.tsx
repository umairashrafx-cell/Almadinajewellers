import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, History, Link2, Loader2, Package, Wallet } from "lucide-react";

import {
  Banner,
  Card,
  Chip,
  ContactLinks,
  EmptyState,
  FilterPills,
  Flash,
  Meta,
  PageHeading,
  StatCard,
  StatRow,
  StatusSelect,
  Words,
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
import { ButtonIcon, buttonVariants } from "@/components/ui/button";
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

/** "awaiting_payment" as the shop says it. An unknown one is shown as it is. */
function statusLabel(status: string | null): string {
  return STATUSES.find((s) => s.key === status)?.label ?? status ?? "Unknown";
}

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
      flash(`Order moved to ${statusLabel(variables.status)}.`);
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
      <PageHeading title="Orders" />

      <StatRow>
        <StatCard
          label="To confirm"
          value={open.length}
          tone={open.length > 0 ? "bridal" : "settled"}
          hint={open.length > 0 ? "Call these first" : "All caught up"}
          icon={Package}
        />
        <StatCard
          label="Their value"
          value={formatPKR(openValue)}
          tone="contact"
          hint="At the price quoted"
          icon={Wallet}
        />
      </StatRow>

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
            <Skeleton key={i} className="h-40 w-full rounded-[14px]" />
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
                    className={buttonVariants({ variant: "outline" })}
                  >
                    Show every order
                  </button>
                ),
              }
            : {})}
        >
          They arrive as customers send them from the cart.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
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
  const [open, setOpen] = useState<"pay" | "history" | null>(null);
  const toggle = (which: "pay" | "history") => setOpen((was) => (was === which ? null : which));

  return (
    <li>
      <Card className="relative overflow-hidden">
        <span className={cn("absolute inset-y-0 left-0 w-1", toneBar(tone))} aria-hidden="true" />

        <div className="p-4 pl-5 sm:p-5 sm:pl-6">
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 font-semibold break-words text-ink">{order.name}</p>
            <p className="nums shrink-0 text-lg leading-tight font-semibold text-primary">
              {formatPKR(order.total_pkr)}
            </p>
          </div>
          <Meta
            items={[
              <span className="font-medium text-ink">{order.reference}</span>,
              order.city,
              formatEnquiryDate(order.created_at),
              <span className="sm:hidden">{order.phone}</span>,
              <Chip tone={tone}>{statusLabel(order.status)}</Chip>,
            ]}
            className="items-center"
          />

          {/*
            The SKU sits under the name on a phone. On one line with the price
            it was clipped to "AMJ-RNG…", and the SKU is what gets read out
            over the counter.
          */}
          <ul className="mt-4 divide-y divide-ink/8 border-t border-ink/8">
            {order.items.map((item, i) => (
              <li key={`${item.sku}-${i}`} className="flex items-start gap-3 py-2.5 text-sm">
                {item.quantity > 1 ? (
                  <span className="nums shrink-0 font-semibold text-ink">{item.quantity}×</span>
                ) : null}
                <span className="min-w-0 flex-1 text-ink">
                  {item.name}
                  <Meta items={[item.sku, item.karat]} className="mt-0" />
                </span>
                <span className="nums shrink-0 text-ink">
                  {formatPKR(item.unitPricePkr * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          {order.notes ? (
            <div className="mt-2 mb-4">
              <Words>{order.notes}</Words>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 border-t border-ink/8 pt-4">
            <ContactLinks phone={order.phone} digits={wa} />
            <StatusSelect
              id={`status-${order.id}`}
              label="Status"
              value={order.status}
              options={STATUSES}
              busy={busy}
              onChange={onStatus}
            />
          </div>

          {/* Two things wanted now and then, and never both at once. */}
          <div className="mt-2 -mb-2 flex flex-wrap gap-x-5">
            <Fold open={open === "pay"} onClick={() => toggle("pay")} icon={<Link2 />}>
              {order.amount_due_pkr != null && order.pay_token
                ? `Pay link for ${formatPKR(order.amount_due_pkr)}`
                : "Pay link"}
            </Fold>
            <Fold open={open === "history"} onClick={() => toggle("history")} icon={<History />}>
              History
            </Fold>
          </div>

          {open === "pay" ? <PayLink order={order} /> : null}
          {open === "history" ? <Trail orderId={order.id} /> : null}
        </div>
      </Card>
    </li>
  );
}

/** The line that opens one of the two panels under an order. */
function Fold({
  open,
  onClick,
  icon,
  children,
}: {
  open: boolean;
  onClick: () => void;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className="nums inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink/75 transition-colors hover:text-primary [&_svg]:h-4 [&_svg]:w-4"
    >
      {icon}
      {children}
      <ChevronDown
        className={cn("text-warmgrey transition-transform", open && "rotate-180")}
        aria-hidden="true"
      />
    </button>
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
    <div className="mt-3 mb-1 rounded-[12px] bg-champagne/25 p-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[8rem] flex-1 sm:flex-none">
          <label className="block text-[13px] text-ink/75" htmlFor={`amount-${order.id}`}>
            Agreed amount, Rs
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
          className={buttonVariants()}
        >
          <ButtonIcon tone="onDark">
            {issue.isPending ? <Loader2 className="animate-spin" /> : <Link2 aria-hidden="true" />}
          </ButtonIcon>
          {url ? "Update the amount" : "Create a pay link"}
        </button>
      </div>

      {order.amount_due_pkr != null && url ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="nums min-w-0 text-[13px] break-all text-warmgrey">{url}</span>
          <CopyTextButton
            text={url}
            label="Copy link"
            announce="Payment link copied to the clipboard"
            shape="pill"
          />
        </div>
      ) : (
        <p className="mt-2 text-[13px] text-ink/75">Agree the weight and the rate first.</p>
      )}

      {issue.isError ? (
        <p className="mt-2 text-[13px] text-destructive" role="alert">
          {issue.error instanceof Error ? issue.error.message : "That did not work."}
        </p>
      ) : null}
    </div>
  );
}

/**
 * How this order got where it is.
 *
 * Only mounted, and so only read, when somebody opens it. The trail matters
 * when a customer is on the phone asking why their order has not moved, which
 * is rare enough that fetching it for five hundred orders nobody asked about
 * would be the wrong trade.
 *
 * A failure is shown rather than swallowed. An empty trail and a trail that
 * could not be read look identical once the difference is hidden, and they
 * mean opposite things: the first is an order placed before the trigger
 * existed, the second is the migration not having been applied.
 */
function Trail({ orderId }: { orderId: string }) {
  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "orders", orderId, "history"],
    queryFn: () => fetchOrderStatusHistory(orderId),
  });

  if (isPending) return <p className="py-3 text-[13px] text-warmgrey">Loading the history…</p>;
  if (error) return <Banner tone="error">{(error as Error).message}</Banner>;
  if (!data || data.length === 0) {
    return <p className="py-3 text-[13px] text-warmgrey">Nothing recorded for this order.</p>;
  }

  return (
    <ol className="grid gap-3 py-3">
      {data.map((step) => (
        <li key={step.id} className="text-sm">
          <span className="font-medium text-ink">
            {step.action === "placed"
              ? "Placed"
              : `${statusLabel(step.old_status)} to ${statusLabel(step.new_status)}`}
          </span>
          <Meta
            items={[
              formatEnquiryDate(step.changed_at),
              step.changed_by_email ??
                (step.action === "placed" ? "by the customer" : "not signed in"),
            ]}
            className="mt-0"
          />
        </li>
      ))}
    </ol>
  );
}
