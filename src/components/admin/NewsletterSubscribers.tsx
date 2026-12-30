import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Copy, Mail } from "lucide-react";

import { Banner, Card, ConfirmButton, blockTitle } from "@/components/admin/ui";
import { deleteSubscriber, fetchSubscribers, formatEnquiryDate } from "@/lib/admin";
import { ButtonIcon, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const KEY = ["admin", "newsletter"] as const;

/**
 * Everyone who signed up to the newsletter from the home page.
 *
 * Kept below the enquiry inbox rather than in a tab of its own: it is looked at
 * when there is an email to send, not every morning. The whole list copies in
 * one tap, ready to paste into the "To" or "Bcc" line of an email.
 */
export function NewsletterSubscribers() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data, isPending, error } = useQuery({ queryKey: KEY, queryFn: fetchSubscribers });
  const subscribers = data ?? [];

  const remove = useMutation({
    mutationFn: deleteSubscriber,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  async function copyAll() {
    const list = subscribers.map((s) => s.email).join(", ");
    try {
      await navigator.clipboard.writeText(list);
    } catch {
      // Older browsers and non-secure contexts: fall back to a hidden textarea.
      const area = document.createElement("textarea");
      area.value = list;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="mt-8" aria-labelledby="newsletter-heading">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-enquiry-tint text-enquiry">
            <Mail className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-[1_1_12rem]">
            <h2 id="newsletter-heading" className={blockTitle}>
              Newsletter subscribers
            </h2>
            <p className="nums text-sm text-warmgrey">
              {isPending
                ? "Loading…"
                : subscribers.length === 1
                  ? "1 person signed up"
                  : `${subscribers.length} people signed up`}
            </p>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
            <button
              type="button"
              onClick={() => void copyAll()}
              disabled={subscribers.length === 0}
              className={buttonVariants({ variant: "outline" })}
            >
              <ButtonIcon tone={copied ? "settled" : "gold"}>
                {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              </ButtonIcon>
              {copied ? "Copied" : "Copy all"}
            </button>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              disabled={subscribers.length === 0}
              className={buttonVariants({ variant: "outline" })}
            >
              {open ? "Hide list" : "Show list"}
              <ChevronDown
                className={cn("h-4 w-4 transition-transform", open && "rotate-180")}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {error ? (
          <div className="px-5 pb-5">
            <Banner tone="error">{(error as Error).message}</Banner>
          </div>
        ) : null}
        {remove.error ? (
          <div className="px-5 pb-5">
            <Banner tone="error">{(remove.error as Error).message}</Banner>
          </div>
        ) : null}

        {open && subscribers.length > 0 ? (
          <ul className="divide-y divide-ink/8 border-t border-ink/8">
            {subscribers.map((subscriber) => {
              const busy = remove.isPending && remove.variables === subscriber.id;
              return (
                <li
                  key={subscriber.id}
                  className="flex flex-wrap items-center gap-3 px-4 py-2.5 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <a
                      href={`mailto:${subscriber.email}`}
                      className="block truncate text-sm text-ink hover:text-primary"
                    >
                      {subscriber.email}
                    </a>
                    <p className="nums text-[13px] text-warmgrey">
                      {formatEnquiryDate(subscriber.created_at)}
                    </p>
                  </div>
                  <ConfirmButton
                    iconOnly
                    label={`Remove ${subscriber.email}`}
                    question="Remove them?"
                    confirmLabel="Yes, remove"
                    busy={busy}
                    onConfirm={() => remove.mutate(subscriber.id)}
                  />
                </li>
              );
            })}
          </ul>
        ) : null}
      </Card>
    </section>
  );
}
