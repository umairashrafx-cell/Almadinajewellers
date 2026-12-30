import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Check, Loader2, MessageSquareQuote, Star } from "lucide-react";

import {
  Banner,
  Card,
  Chip,
  ConfirmButton,
  EmptyState,
  FilterPills,
  Flash,
  Meta,
  PageHeading,
  StatCard,
  StatRow,
  Words,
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
import { ButtonIcon, buttonVariants } from "@/components/ui/button";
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
const secondary = buttonVariants({ variant: "outline" });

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
      <PageHeading title="Reviews" />

      <StatRow>
        <StatCard
          label="Waiting"
          value={waiting.length}
          tone={waiting.length > 0 ? "bridal" : "settled"}
          hint={waiting.length > 0 ? "Not visible to anyone yet" : "Nothing to read"}
          icon={MessageSquareQuote}
        />
        <StatCard label="Published" value={published.length} tone="settled" icon={Check} />
        <StatCard
          label="Average"
          value={average}
          tone="contact"
          hint="Across published"
          icon={Star}
        />
      </StatRow>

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
            <Skeleton key={i} className="h-44 w-full rounded-[14px]" />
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
                    className={buttonVariants({ variant: "outline" })}
                  >
                    Show every review
                  </button>
                ),
              }
            : {})}
        >
          Reviews arrive from the product pages and stay hidden until you publish them.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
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

        <div className="p-4 pl-5 sm:p-5 sm:pl-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold break-words text-ink">{review.name}</p>
              <p className="mt-1.5 inline-flex items-center gap-0.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={cn(
                      "h-4 w-4",
                      i < review.rating ? "fill-gold text-gold" : "text-gold/30",
                    )}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                ))}
                <span className="sr-only">{review.rating} out of 5</span>
              </p>
              <Meta
                items={[review.product_sku, review.city, formatEnquiryDate(review.created_at)]}
              />
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <Chip tone={tone}>
                {FILTERS.find((f) => f.key === review.status)?.label ?? review.status}
              </Chip>
              {review.verified_purchase ? (
                <Chip tone="settled">
                  <BadgeCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  Verified
                </Chip>
              ) : null}
            </div>
          </div>

          <div className="mt-4">
            <Words>{review.body}</Words>
          </div>

          {review.order_reference ? (
            <p className="nums mt-3 text-[13px] text-warmgrey">
              Order given: <span className="font-semibold text-ink">{review.order_reference}</span>.
              Find it in Orders before marking this verified.
            </p>
          ) : null}

          {/*
            Publish is the decision this card is waiting on, so on a phone it
            takes the full width and nothing else is filled in. The rest are
            outlines, and Delete keeps to the far end on its own.
          */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin text-warmgrey" aria-hidden="true" />
            ) : null}

            {review.status !== "approved" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onModerate("approved")}
                className={cn(buttonVariants({ variant: "settled" }), "w-full sm:w-auto")}
              >
                <ButtonIcon tone="ivory">
                  <Check aria-hidden="true" />
                </ButtonIcon>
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
              {review.verified_purchase ? "Unmark verified" : "Mark verified"}
            </button>

            <ConfirmButton
              busy={busy}
              question="Delete for good?"
              onConfirm={onDelete}
              className="ml-auto"
            />
          </div>
        </div>
      </Card>
    </li>
  );
}
