import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarHeart, Check, Inbox, Loader2, Sparkles, Undo2 } from "lucide-react";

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
  Words,
  toneBar,
  toneFor,
  useFlash,
  type FilterOption,
  type Tone,
} from "@/components/admin/ui";
import { NewsletterSubscribers } from "@/components/admin/NewsletterSubscribers";
import { Skeleton } from "@/components/ui/skeleton";

import {
  fetchEnquiries,
  formatEnquiryDate,
  setEnquiryHandled,
  whatsappNumber,
  type AdminEnquiry,
} from "@/lib/admin";
import { ButtonIcon, buttonVariants } from "@/components/ui/button";
import { ledgerDay } from "@/lib/pkt";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/")({
  component: EnquiriesScreen,
});

const FILTERS = [
  { key: "new", label: "Needs a reply" },
  { key: "bridal", label: "Bridal" },
  { key: "product", label: "Product" },
  { key: "contact", label: "Contact" },
  { key: "callback", label: "Callback" },
  { key: "all", label: "All" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

/** Initials for the avatar disc, from however many names were given. */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    (parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
  ).toUpperCase();
}

/**
 * The enquiry inbox — the screen that gets opened every morning.
 *
 * Unhandled first by default, because the cost of this table is a bridal
 * booking sitting unanswered, not a missing feature. Each kind of enquiry
 * carries its own colour so the shape of the day is readable before a single
 * label is.
 */
function EnquiriesScreen() {
  const [filter, setFilter] = useState<FilterKey>("new");
  const queryClient = useQueryClient();
  const { message, flash } = useFlash();

  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "enquiries"],
    queryFn: fetchEnquiries,
  });

  const handled = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) => setEnquiryHandled(id, value),
    onSuccess: (_result, variables) => {
      flash(
        variables.value
          ? "Marked handled. It has left the Needs a reply list."
          : "Put back on the Needs a reply list.",
      );
      return queryClient.invalidateQueries({ queryKey: ["admin", "enquiries"] });
    },
  });

  const all = useMemo(() => data ?? [], [data]);

  const counts = useMemo(() => {
    const byKey: Record<string, number> = { all: all.length, new: 0 };
    for (const e of all) {
      if (!e.handled) byKey["new"] = (byKey["new"] ?? 0) + 1;
      byKey[e.type] = (byKey[e.type] ?? 0) + 1;
    }
    return byKey;
  }, [all]);

  const thisWeek = useMemo(() => {
    const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return all.filter((e) => new Date(e.created_at).getTime() >= since).length;
  }, [all]);

  const shown = useMemo(() => {
    if (filter === "all") return all;
    if (filter === "new") return all.filter((e) => !e.handled);
    return all.filter((e) => e.type === filter);
  }, [all, filter]);

  return (
    <>
      <PageHeading title="Enquiries" />

      <StatRow>
        <StatCard
          label="Needs a reply"
          value={counts["new"] ?? 0}
          tone={(counts["new"] ?? 0) > 0 ? "bridal" : "settled"}
          hint={(counts["new"] ?? 0) > 0 ? "Waiting on you" : "All caught up"}
          icon={Inbox}
        />
        <StatCard
          label="Bridal"
          value={counts["bridal"] ?? 0}
          tone="bridal"
          hint="Highest value enquiry"
          icon={CalendarHeart}
        />
        <StatCard label="Last 7 days" value={thisWeek} tone="contact" icon={Sparkles} />
      </StatRow>

      <FilterPills
        label="Show which enquiries"
        value={filter}
        onChange={setFilter}
        options={FILTERS.map((f): FilterOption<FilterKey> => ({
          key: f.key,
          label: f.label,
          count: counts[f.key] ?? 0,
          ...(f.key !== "new" && f.key !== "all" ? { tone: toneFor(f.key) as Tone } : {}),
        }))}
      />

      <Flash message={message} />
      {error ? <Banner tone="error">{(error as Error).message}</Banner> : null}
      {handled.error ? <Banner tone="error">{(handled.error as Error).message}</Banner> : null}

      {isPending ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-[14px]" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={Check}
          title={filter === "new" ? "Nothing waiting for a reply" : "No enquiries of this kind yet"}
          {...(filter !== "all"
            ? {
                action: (
                  <button
                    type="button"
                    onClick={() => setFilter("all")}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    Show every enquiry
                  </button>
                ),
              }
            : {})}
        >
          {filter === "new"
            ? "New ones arrive from the website's contact, bridal and callback forms."
            : "They will appear here as they come in from the website."}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {shown.map((enquiry) => (
            <EnquiryCard
              key={enquiry.id}
              enquiry={enquiry}
              busy={handled.isPending && handled.variables?.id === enquiry.id}
              onToggle={(value) => handled.mutate({ id: enquiry.id, value })}
            />
          ))}
        </ul>
      )}

      <NewsletterSubscribers />
    </>
  );
}

function EnquiryCard({
  enquiry,
  busy,
  onToggle,
}: {
  enquiry: AdminEnquiry;
  busy: boolean;
  onToggle: (value: boolean) => void;
}) {
  const wa = whatsappNumber(enquiry.phone);
  const tone = enquiry.handled ? "settled" : toneFor(enquiry.type);

  const details: [string, string | null][] = [
    [
      "Wedding date",
      enquiry.wedding_date && (ledgerDay(enquiry.wedding_date) || enquiry.wedding_date),
    ],
    ["Budget", enquiry.budget_range],
    ["Preferred time", enquiry.preferred_time],
    ["Subject", enquiry.subject],
    ["Email", enquiry.email],
    ["Product", enquiry.product_sku],
  ];

  return (
    <li>
      <Card className="relative overflow-hidden">
        {/* The colour bar is the type; it turns green once dealt with. */}
        <span className={cn("absolute inset-y-0 left-0 w-1", toneBar(tone))} aria-hidden="true" />

        <div className="p-4 pl-5 sm:p-5 sm:pl-6">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                "nums grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold",
                enquiry.handled ? "bg-settled-tint text-settled" : "bg-primary text-ivory",
              )}
              aria-hidden="true"
            >
              {initials(enquiry.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-start justify-between gap-2">
                <span className="min-w-0 pt-0.5 font-semibold break-words text-ink">
                  {enquiry.name}
                </span>
                <Chip tone={tone}>
                  {enquiry.handled
                    ? "Handled"
                    : (FILTERS.find((f) => f.key === enquiry.type)?.label ?? enquiry.type)}
                </Chip>
              </p>
              <Meta
                items={[
                  formatEnquiryDate(enquiry.created_at),
                  enquiry.city,
                  <span className="sm:hidden">{enquiry.phone}</span>,
                ]}
              />
            </div>
          </div>

          {details.some(([, v]) => v) ? (
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-ink/8 pt-4 text-sm sm:grid-cols-3">
              {details
                .filter(([, value]) => Boolean(value))
                .map(([label, value]) => (
                  <div
                    key={label}
                    className={cn("min-w-0", label === "Email" && "col-span-2 sm:col-span-1")}
                  >
                    <dt className="text-[13px] text-warmgrey">{label}</dt>
                    <dd className="nums break-words text-ink">{value}</dd>
                  </div>
                ))}
            </dl>
          ) : null}

          {enquiry.message ? (
            <div className="mt-4">
              <Words>{enquiry.message}</Words>
            </div>
          ) : null}

          {/*
            Ring them, then say it is done. The second is the one action this
            card has, so it is the one that is filled in.
          */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <ContactLinks phone={enquiry.phone} digits={wa} />
            <button
              type="button"
              disabled={busy}
              aria-pressed={enquiry.handled}
              onClick={() => onToggle(!enquiry.handled)}
              className={cn(
                buttonVariants({ variant: enquiry.handled ? "outline" : "settled" }),
                "w-full sm:ml-auto sm:w-auto",
              )}
            >
              <ButtonIcon tone={enquiry.handled ? "gold" : "ivory"}>
                {busy ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : enquiry.handled ? (
                  <Undo2 aria-hidden="true" />
                ) : (
                  <Check aria-hidden="true" />
                )}
              </ButtonIcon>
              {enquiry.handled ? "Put back on the list" : "Mark handled"}
            </button>
          </div>
        </div>
      </Card>
    </li>
  );
}
