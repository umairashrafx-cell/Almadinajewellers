import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Loader2, MessageSquareQuote, Star } from "lucide-react";

import {
  Banner,
  Card,
  Chip,
  ConfirmButton,
  EmptyState,
  FilterPills,
  Flash,
  PageHeading,
  StatCard,
  toneBar,
  useFlash,
} from "@/components/admin/ui";
import { Skeleton } from "@/components/ui/skeleton";

import {
  deleteReview,
  fetchAllReviews,
  formatEnquiryDate,
  moderateReview,
  type AdminReview,
  type ReviewStatus,
} from "@/lib/admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/reviews")({
  component: ReviewsScreen,
});

const FILTERS: { key: ReviewStatus | "all"; label: string }[] = [
  { key: "pending", label: "Waiting" },
  { key: "approved", label: "Published" },
  { key: "rejected", label: "Hidden" },
  { key: "all", label: "All" },
];

function toneFor(status: string) {
  if (status === "pending") return "bridal" as const;
  if (status === "approved") return "settled" as const;
  return "neutral" as const;
}

/** The supporting actions on a review card — everything that is not Publish. */
const secondary =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-gold/40 px-4 text-sm text-ink transition-colors hover:border-gold hover:text-primary disabled:opacity-50 md:min-h-9";

function ReviewsScreen() {
  const [filter, setFilter] = useState<ReviewStatus | "all">("pending");
  const queryClient = useQueryClient();
  const { message, flash } = useFlash();

  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "reviews"],
    queryFn: fetchAllReviews,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "reviews"] });
    // The storefront reads a different, narrower query.
    void queryClient.invalidateQueries({ queryKey: ["reviews"] });
  };

  const moderate = useMutation({
    mutationFn: ({
      id,
      status,
      verified,
    }: {
      id: string;
      status: ReviewStatus;
      verified?: boolean;
    }) => moderateReview(id, status, verified),
    onSuccess: (_result, variables) => {
      flash(
        variables.verified !== undefined
          ? variables.verified
            ? "Marked as a verified purchase."
            : "No longer marked verified."
          : variables.status === "approved"
            ? "Published. It is on the website now."
            : "Hidden from the website.",
      );
      invalidate();
    },
  });

  const remove = useMutation({
    mutationFn: deleteReview,
    onSuccess: () => {
      flash("Review deleted.");
      invalidate();
    },
  });

  const all = useMemo(() => data ?? [], [data]);
  const waiting = all.filter((r) => r.status === "pending");
  const published = all.filter((r) => r.status === "approved");

  const average = useMemo(() => {
    if (published.length === 0) return "—";
    const total = published.reduce((sum, r) => sum + r.rating, 0);
    return (Math.round((total / published.length) * 10) / 10).toFixed(1);
  }, [published]);

  const shown = useMemo(
    () => (filter === "all" ? all : all.filter((r) => r.status === filter)),
    [all, filter],
  );

  return (
    <>
      <PageHeading
        title="Reviews"
        hint="Nothing appears on the website until you publish it here. Star ratings in Google are built from what you approve, so publish only what a real customer wrote."
      />

      <div className="admin-stagger mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Waiting for you"
          value={waiting.length}
          tone={waiting.length > 0 ? "bridal" : "settled"}
          hint={waiting.length > 0 ? "Not visible to anyone yet" : "Nothing to read"}
          icon={MessageSquareQuote}
        />
        <StatCard label="Published" value={published.length} tone="settled" />
        <StatCard label="Average rating" value={average} tone="contact" hint="Across published" />
      </div>

      <FilterPills
        label="Show which reviews"
        value={filter}
        onChange={setFilter}
        options={FILTERS.map((f) => ({
          key: f.key,
          label: f.label,
          count: f.key === "all" ? all.length : all.filter((r) => r.status === f.key).length,
        }))}
      />

      <Flash message={message} />
      {error ? <Banner tone="error">{(error as Error).message}</Banner> : null}
      {moderate.error ? <Banner tone="error">{(moderate.error as Error).message}</Banner> : null}
      {remove.error ? <Banner tone="error">{(remove.error as Error).message}</Banner> : null}

      {isPending ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={MessageSquareQuote}
          title={filter === "pending" ? "Nothing waiting to be read" : "Nothing here"}
          {...(filter !== "all"
            ? {
                action: (
                  <button
                    type="button"
                    onClick={() => setFilter("all")}
                    className="inline-flex min-h-11 items-center rounded-lg border border-gold/40 px-4 text-sm font-medium text-ink transition-colors hover:border-gold hover:text-primary md:min-h-9"
                  >
                    Show every review
                  </button>
                ),
              }
            : {})}
        >
          Reviews arrive as customers leave them on a product page. None of them shows on the
          website until it is published here.
        </EmptyState>
      ) : (
        <ul className="space-y-4">
          {shown.map((review) => (
            <ReviewCard
              key={review.id}
              review={review}
              busy={
                (moderate.isPending && moderate.variables?.id === review.id) ||
                (remove.isPending && remove.variables === review.id)
              }
              onModerate={(status, verified) =>
                moderate.mutate({
                  id: review.id,
                  status,
                  ...(verified !== undefined && { verified }),
                })
              }
              onDelete={() => remove.mutate(review.id)}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function ReviewCard({
  review,
  busy,
  onModerate,
  onDelete,
}: {
  review: AdminReview;
  busy: boolean;
  onModerate: (status: ReviewStatus, verified?: boolean) => void;
  onDelete: () => void;
}) {
  const tone = toneFor(review.status);

  return (
    <li>
      <Card className="relative overflow-hidden">
        <span className={cn("absolute inset-y-0 left-0 w-1", toneBar(tone))} aria-hidden="true" />

        <div className="p-5 pl-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={cn(
                        "h-4 w-4",
                        i < review.rating ? "fill-gold text-gold" : "text-gold/30",
                      )}
                      strokeWidth={1.5}
                    />
                  ))}
                </span>
                <span className="sr-only">{review.rating} out of 5</span>
                <span className="font-semibold text-primary">{review.name}</span>
                <Chip tone={tone}>{review.status}</Chip>
                {review.verified_purchase ? (
                  <Chip tone="settled">
                    <BadgeCheck className="mr-1 inline h-3 w-3" strokeWidth={2} />
                    Verified
                  </Chip>
                ) : null}
              </p>
              <p className="nums mt-1 text-xs text-warmgrey">
                {review.product_sku}
                {review.city ? ` · ${review.city}` : ""} · {formatEnquiryDate(review.created_at)}
              </p>
            </div>
          </div>

          <p className="mt-4 whitespace-pre-wrap rounded-lg bg-champagne/25 px-4 py-3 text-sm leading-relaxed text-ink">
            {review.body}
          </p>

          {review.order_reference ? (
            <p className="nums mt-3 text-xs text-warmgrey">
              Order reference given:{" "}
              <span className="font-semibold text-primary">{review.order_reference}</span> — check
              it on the Orders screen before marking this verified.
            </p>
          ) : null}

          {/*
            Publish is the decision this card is waiting on, so on a phone it
            takes the full width and nothing else is filled in. The rest are
            outlines, and Delete keeps to the far end on its own.
          */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin text-warmgrey" aria-hidden="true" />
            ) : null}

            {review.status !== "approved" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onModerate("approved")}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-settled px-4 text-sm font-medium text-ivory transition-opacity hover:opacity-90 disabled:opacity-50 sm:w-auto md:min-h-9"
              >
                Publish
              </button>
            ) : null}

            {review.status === "approved" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onModerate("rejected")}
                className={secondary}
              >
                Hide
              </button>
            ) : null}

            <button
              type="button"
              disabled={busy}
              onClick={() => onModerate(review.status, !review.verified_purchase)}
              className={secondary}
            >
              {review.verified_purchase ? "Unmark verified" : "Mark verified purchase"}
            </button>

            <ConfirmButton
              busy={busy}
              question="Delete for good?"
              onConfirm={onDelete}
              className="sm:ml-auto"
            />
          </div>
        </div>
      </Card>
    </li>
  );
}
