import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mic, Sparkles } from "lucide-react";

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
  readable,
  toneBar,
  useFlash,
} from "@/components/admin/ui";
import { Skeleton } from "@/components/ui/skeleton";

import {
  fetchCustomOrders,
  formatEnquiryDate,
  setCustomOrderStatus,
  signAttachment,
  whatsappNumber,
  type AdminCustomOrder,
  type CustomOrderStatus,
} from "@/lib/admin";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/custom-orders")({
  component: CustomOrdersScreen,
});

const STATUSES: { key: CustomOrderStatus; label: string }[] = [
  { key: "new", label: "New" },
  { key: "discussed", label: "Discussed" },
  { key: "quoted", label: "Quoted" },
  { key: "closed", label: "Closed" },
];

function toneFor(status: string) {
  if (status === "new") return "bridal" as const;
  if (status === "discussed") return "contact" as const;
  if (status === "quoted") return "callback" as const;
  return "settled" as const;
}

function CustomOrdersScreen() {
  const [filter, setFilter] = useState<CustomOrderStatus | "all">("new");
  const queryClient = useQueryClient();
  const { message, flash } = useFlash();

  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "custom-orders"],
    queryFn: fetchCustomOrders,
  });

  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: CustomOrderStatus }) =>
      setCustomOrderStatus(id, status),
    onSuccess: (_result, variables) => {
      const label = STATUSES.find((s) => s.key === variables.status)?.label ?? variables.status;
      flash(`Moved to ${label}.`);
      return queryClient.invalidateQueries({ queryKey: ["admin", "custom-orders"] });
    },
  });

  const all = useMemo(() => data ?? [], [data]);
  const open = all.filter((o) => o.status === "new");
  const withVoice = all.filter((o) => o.voice_path).length;

  const shown = useMemo(
    () => (filter === "all" ? all : all.filter((o) => o.status === filter)),
    [all, filter],
  );

  return (
    <>
      <PageHeading title="Custom orders" />

      <StatRow>
        <StatCard
          label="Waiting for you"
          value={open.length}
          tone={open.length > 0 ? "bridal" : "settled"}
          hint={open.length > 0 ? "Nobody has been called yet" : "All caught up"}
          icon={Sparkles}
        />
        <StatCard label="With a voice note" value={withVoice} tone="contact" icon={Mic} />
      </StatRow>

      <FilterPills
        label="Show which custom orders"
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
            <Skeleton key={i} className="h-56 w-full rounded-[14px]" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Nothing here yet"
          {...(filter !== "all"
            ? {
                action: (
                  <button
                    type="button"
                    onClick={() => setFilter("all")}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    Show every custom order
                  </button>
                ),
              }
            : {})}
        >
          These arrive from the Custom Order page on the website.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {shown.map((order) => (
            <EnquiryCard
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

function EnquiryCard({
  order,
  busy,
  onStatus,
}: {
  order: AdminCustomOrder;
  busy: boolean;
  onStatus: (status: CustomOrderStatus) => void;
}) {
  const tone = toneFor(order.status);
  const wa = whatsappNumber(order.phone);

  /*
   * Attachments live in a private bucket, so each one needs a signed link.
   * Signed on render rather than on click: the shop should see the photograph
   * without having to ask for it, and an hour is longer than anyone spends on
   * one enquiry.
   */
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    if (order.image_path) void signAttachment(order.image_path).then((u) => live && setImageUrl(u));
    if (order.voice_path) void signAttachment(order.voice_path).then((u) => live && setVoiceUrl(u));
    return () => {
      live = false;
    };
  }, [order.image_path, order.voice_path]);

  return (
    <li>
      <Card className="relative overflow-hidden">
        <span className={cn("absolute inset-y-0 left-0 w-1", toneBar(tone))} aria-hidden="true" />

        <div className="p-4 pl-5 sm:p-5 sm:pl-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold break-words text-ink">{order.name}</p>
              <Meta
                items={[
                  <span className="font-medium text-ink">{order.reference}</span>,
                  order.city,
                  formatEnquiryDate(order.created_at),
                  <span className="sm:hidden">{order.phone}</span>,
                ]}
              />
            </div>
            <Chip tone={tone}>
              {STATUSES.find((s) => s.key === order.status)?.label ?? order.status}
            </Chip>
          </div>

          {order.category_slug || order.size ? (
            <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
              {order.category_slug ? (
                <div>
                  <dt className="text-[13px] text-warmgrey">Wants</dt>
                  <dd className="text-ink">{readable(order.category_slug)}</dd>
                </div>
              ) : null}
              {order.size ? (
                <div>
                  <dt className="text-[13px] text-warmgrey">Size</dt>
                  <dd className="nums text-ink">{order.size}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          <div
            className={cn(
              "mt-4 grid gap-4",
              order.image_path && "sm:grid-cols-[160px_minmax(0,1fr)]",
            )}
          >
            {order.image_path ? (
              <div>
                {imageUrl ? (
                  <a href={imageUrl} target="_blank" rel="noopener noreferrer">
                    <img
                      src={imageUrl}
                      alt={`Reference picture sent with ${order.reference}`}
                      className="h-48 w-full rounded-[10px] object-cover transition-opacity hover:opacity-90 sm:h-40"
                    />
                  </a>
                ) : (
                  <Skeleton className="h-48 w-full rounded-[10px] sm:h-40" />
                )}
              </div>
            ) : null}

            <div className="min-w-0">
              {order.description ? (
                <Words>{order.description}</Words>
              ) : (
                <p className="text-sm text-warmgrey">
                  Nothing written.{" "}
                  {order.voice_path ? "Listen to the voice note." : "Picture only."}
                </p>
              )}

              {order.voice_path ? (
                <div className="mt-3">
                  {voiceUrl ? (
                    <audio controls src={voiceUrl} className="h-10 w-full">
                      <track kind="captions" />
                    </audio>
                  ) : (
                    <Skeleton className="h-10 w-full rounded" />
                  )}
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-ink/8 pt-4">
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
        </div>
      </Card>
    </li>
  );
}
