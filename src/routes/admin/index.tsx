import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarHeart, Check, Inbox, Loader2, Sparkles, Undo2 } from "lucide-react";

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
  WhatsAppLink,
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
      <PageHeading
        title="Enquiries"
        hint="Everything submitted through the website. Marking one handled clears it from this list — nothing is sent to the customer."
      />

      <div className="admin-stagger mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Needs a reply"
          value={counts["new"] ?? 0}
          tone={(counts["new"] ?? 0) > 0 ? "bridal" : "settled"}
          hint={(counts["new"] ?? 0) > 0 ? "Waiting on you" : "All caught up"}
          icon={Inbox}
        />
        <StatCard
          label="Bridal bookings"
          value={counts["bridal"] ?? 0}
          tone="bridal"
          hint="Highest value enquiry"
          icon={CalendarHeart}
        />
        <StatCard label="Last 7 days" value={thisWeek} tone="contact" icon={Sparkles} />
        <StatCard label="All time" value={all.length} tone="neutral" />
      </div>

      <FilterPills
        label="Show which enquiries"
        value={filter}
        onChange={setFilter}
        options={FILTERS.map(
          (f): FilterOption<FilterKey> => ({
            key: f.key,
            label: f.label,
            count: counts[f.key] ?? 0,
            ...(f.key !== "new" && f.key !== "all" ? { tone: toneFor(f.key) as Tone } : {}),
          }),
        )}
      />

      <Flash message={message} />
      {error ? <Banner tone="error">{(error as Error).message}</Banner> : null}
      {handled.error ? <Banner tone="error">{(handled.error as Error).message}</Banner> : null}

      {isPending ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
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
                    className="inline-flex min-h-11 items-center rounded-lg border border-gold/40 px-4 text-sm font-medium text-ink transition-colors hover:border-gold hover:text-primary md:min-h-9"
                  >
                    Show every enquiry
                  </button>
                ),
              }
            : {})}
        >
          {filter === "new"
            ? "Every enquiry has been dealt with. New ones arrive from the website's contact, bridal and callback forms."
            : "They will appear here as they come in from the website."}
        </EmptyState>
      ) : (
        <ul className="space-y-4">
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
    ["City", enquiry.city],
    ["Wedding date", enquiry.wedding_date],
    ["Budget", enquiry.budget_range],
    ["Preferred time", enquiry.preferred_time],
    ["Subject", enquiry.subject],
    ["Email", enquiry.email],
    ["Product", enquiry.product_sku],
  ];

  return (
    <li>
      <Card className={cn("relative overflow-hidden", enquiry.handled && "opacity-70")}>
        {/* The colour bar is the type; it turns green once dealt with. */}
        <span className={cn("absolute inset-y-0 left-0 w-1", toneBar(tone))} aria-hidden="true" />

        <div className="p-5 pl-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "nums grid h-11 w-11 shrink-0 place-items-center rounded-full text-sm font-semibold",
                  enquiry.handled ? "bg-settled-tint text-settled" : "bg-primary text-ivory",
                )}
                aria-hidden="true"
              >
                {initials(enquiry.name)}
              </span>
              <div>
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">{enquiry.name}</span>
                  <Chip tone={tone}>{enquiry.handled ? "Handled" : enquiry.type}</Chip>
                </p>
                <p className="nums mt-1 text-xs text-warmgrey">
                  {formatEnquiryDate(enquiry.created_at)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PhoneLink phone={enquiry.phone} />
              <WhatsAppLink digits={wa} />
            </div>
          </div>

          {details.some(([, v]) => v) ? (
            <dl className="mt-4 grid gap-x-8 gap-y-2 border-t border-gold/15 pt-4 text-sm sm:grid-cols-2">
              {details
                .filter(([, value]) => Boolean(value))
                .map(([label, value]) => (
                  <div key={label} className="flex gap-2">
                    <dt className="text-warmgrey">{label}:</dt>
                    <dd className="text-ink">{value}</dd>
                  </div>
                ))}
            </dl>
          ) : null}

          {enquiry.message ? (
            <p className="mt-4 whitespace-pre-wrap rounded-lg bg-champagne/25 px-4 py-3 text-sm leading-relaxed text-ink">
              {enquiry.message}
            </p>
          ) : null}

          {/*
            The one action this card has, so it looks like one.
            It was a 16px checkbox — the smallest thing in the panel, on the
            screen staff tap the most, held in a hand behind a counter.
          */}
          <button
            type="button"
            disabled={busy}
            aria-pressed={enquiry.handled}
            onClick={() => onToggle(!enquiry.handled)}
            className={cn(
              "mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:opacity-60 sm:w-auto md:min-h-9",
              enquiry.handled
                ? "border border-gold/40 text-ink hover:border-gold hover:text-primary"
                : "bg-settled text-ivory hover:opacity-90",
            )}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : enquiry.handled ? (
              <Undo2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
            {enquiry.handled ? "Put back on the list" : "Mark handled"}
          </button>
        </div>
      </Card>
    </li>
  );
}
