import { useEffect, useState, type ReactNode } from "react";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Check, ChevronRight, Loader2 } from "lucide-react";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { EnglishMain } from "@/components/page/EnglishMain";
import { ActionButton, ActionLink } from "@/components/ui/ActionButton";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { Skeleton } from "@/components/ui/skeleton";

import { useCart } from "@/hooks/use-cart";
import { useOrderLines } from "@/hooks/use-order-lines";
import { sizedImage } from "@/lib/images";
import {
  RECEIVING,
  lineTotal,
  orderSchema,
  orderTotal,
  orderWhatsAppMessage,
  placeOrder,
  type OrderDetails,
  type OrderLine,
  type Receiving,
} from "@/lib/orders";
import { listedWeightG } from "@/lib/pricing";
import { fetchRateSnapshot } from "@/lib/rates";
import { SITE, formatGrams, formatPKR, whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: `Checkout — ${SITE.name}` },
      {
        name: "description",
        content:
          "Tell Al-Madina Jewellers where to send your pieces. The order is confirmed on WhatsApp; no payment is taken on the website.",
      },
      // A per-visitor page. Nothing here belongs in a search index.
      { name: "robots", content: "noindex, follow" },
    ],
  }),
  component: CheckoutPage,
});

const RECEIVING_NOTE: Record<Receiving, string> = {
  delivery: "Free and insured, anywhere in Pakistan",
  collect: "Sarafa Market, Mandi Bahauddin",
};

const PAYMENT: Record<Receiving, { title: string; body: string }> = {
  delivery: {
    title: "Pay in full before it is posted",
    body: "First we send photographs and a video of the piece on WhatsApp and agree the price. No cash on delivery.",
  },
  collect: {
    title: "Pay at the counter",
    body: "The piece is weighed in front of you and billed at that day's rate.",
  },
};

type Placed = { reference: string; whatsapp: string };

function CheckoutPage() {
  const { orderLines, loading } = useOrderLines();
  const [placed, setPlaced] = useState<Placed | null>(null);

  if (placed) return <OrderPlaced {...placed} />;
  if (!loading && orderLines.length === 0) return <Navigate to="/cart" replace />;

  return (
    <Shell>
      <section className="mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <Breadcrumb />
        <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold-deep">
          Step 2 of 3 · Details and delivery
        </p>
        <h1 className="mt-3 font-display text-4xl font-light tracking-wide text-primary sm:text-5xl">
          Checkout
        </h1>

        {loading ? (
          <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_24rem]">
            <Skeleton className="h-96 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : (
          <CheckoutForm lines={orderLines} onPlaced={setPlaced} />
        )}
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />
      <EnglishMain>{children}</EnglishMain>
      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

function Breadcrumb() {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-widest text-warmgrey">
        <li>
          <Link to="/" className="transition-colors hover:text-gold">
            Home
          </Link>
        </li>
        <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
        <li>
          <Link to="/cart" className="transition-colors hover:text-gold">
            Cart
          </Link>
        </li>
        <ChevronRight className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
        <li aria-current="page" className="text-primary">
          Checkout
        </li>
      </ol>
    </nav>
  );
}

function CheckoutForm({
  lines,
  onPlaced,
}: {
  lines: OrderLine[];
  onPlaced: (placed: Placed) => void;
}) {
  const { clear } = useCart();
  const [failure, setFailure] = useState<string | null>(null);
  const { data: snapshot } = useQuery({
    queryKey: ["rates", "snapshot"],
    queryFn: fetchRateSnapshot,
  });

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<OrderDetails>({
    resolver: zodResolver(orderSchema),
    defaultValues: { receiving: "delivery" },
  });
  const receiving = watch("receiving");
  // The two delivery fields exist on one half of the union only.
  const deliveryErrors: FieldErrors<Extract<OrderDetails, { receiving: "delivery" }>> = errors;

  async function onSubmit(details: OrderDetails) {
    setFailure(null);

    /*
     * The tab for WhatsApp is opened now, empty, because a browser only allows
     * one in answer to the press itself; after the save it would be blocked as
     * a popup. The Android app has no tabs, and hands a wa.me address to
     * WhatsApp without leaving this page.
     */
    const inApp = document.documentElement.hasAttribute("data-in-app");
    const tab = inApp ? null : window.open("", "_blank");

    try {
      const { reference } = await placeOrder(details, lines, snapshot);
      const whatsapp = whatsappLink(orderWhatsAppMessage(reference, details, lines));

      onPlaced({ reference, whatsapp });
      clear();

      if (tab) {
        tab.opener = null;
        tab.location.replace(whatsapp);
      } else {
        window.location.assign(whatsapp);
      }
    } catch (e) {
      tab?.close();
      setFailure(e instanceof Error ? e.message : "Could not place the order.");
    }
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="mt-10 grid items-start gap-8 lg:grid-cols-[1fr_24rem]"
    >
      <div className="space-y-6">
        <Panel title="Your details">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name *" error={errors.name?.message}>
              <input {...register("name")} className={inputClass} autoComplete="name" />
            </Field>
            <Field label="WhatsApp number *" error={errors.phone?.message}>
              <input
                {...register("phone")}
                className={inputClass}
                type="tel"
                autoComplete="tel"
                placeholder="0300 0000000"
              />
            </Field>
          </div>
          <Field label="Email (optional)" error={errors.email?.message}>
            <input
              {...register("email")}
              className={inputClass}
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
            />
          </Field>
        </Panel>

        <Panel title="Delivery or pickup">
          <fieldset>
            <legend className={labelClass}>How do you want to get it?</legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {(Object.keys(RECEIVING) as Receiving[]).map((key) => (
                <label
                  key={key}
                  className={cn(
                    "cursor-pointer rounded-field border px-4 py-4 text-center transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gold",
                    receiving === key
                      ? "border-primary bg-primary text-ivory"
                      : "border-gold/40 bg-ivory text-ink hover:border-gold",
                  )}
                >
                  <input {...register("receiving")} type="radio" value={key} className="sr-only" />
                  <span className="block text-sm font-semibold">{RECEIVING[key]}</span>
                  <span className="mt-1 block text-xs opacity-80">{RECEIVING_NOTE[key]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {receiving === "delivery" ? (
            <>
              <Field label="City *" error={deliveryErrors.city?.message}>
                <input
                  {...register("city")}
                  className={inputClass}
                  autoComplete="address-level2"
                  placeholder="e.g. Lahore, Karachi, Gujrat"
                />
              </Field>
              <Field label="Full address *" error={deliveryErrors.address?.message}>
                <textarea
                  {...register("address")}
                  rows={2}
                  className={inputClass}
                  autoComplete="street-address"
                  placeholder="House, street, area"
                />
              </Field>
            </>
          ) : null}

          <Field label="Order notes (optional)" error={errors.notes?.message}>
            <textarea
              {...register("notes")}
              rows={2}
              className={inputClass}
              placeholder="Ring size, gift, a date you need it by"
            />
          </Field>
        </Panel>

        <Panel title="Payment">
          <div className="flex items-start gap-3 rounded-field border border-gold bg-champagne/30 p-4">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-ivory">
              <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-primary">{PAYMENT[receiving].title}</p>
              <p className="mt-1 text-xs leading-relaxed text-warmgrey">
                {PAYMENT[receiving].body}
              </p>
            </div>
          </div>
        </Panel>
      </div>

      <aside className="rounded-xl border border-gold/40 bg-white/70 p-6 shadow-[var(--shadow-soft)] lg:sticky lg:top-32">
        <h2 className="font-display text-2xl font-light tracking-wide text-primary">
          Order summary
        </h2>

        <ul className="mt-4 divide-y divide-gold/20">
          {lines.map((line) => (
            <li key={line.product.sku} className="flex gap-3 py-4">
              <img
                src={sizedImage(line.product.images[0] ?? "", 120)}
                alt=""
                decoding="async"
                className="h-14 w-14 shrink-0 rounded-md object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-ink">{line.product.name}</p>
                <p className="nums mt-1 text-xs text-warmgrey">
                  {line.product.karat} · {formatGrams(listedWeightG(line.product))}
                </p>
              </div>
              <p className="nums shrink-0 text-sm font-semibold text-primary">
                {formatPKR(lineTotal(line))}
              </p>
            </li>
          ))}
        </ul>

        <dl className="space-y-2 border-t border-gold/30 pt-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-warmgrey">{RECEIVING[receiving]}</dt>
            <dd className="text-ink">{receiving === "delivery" ? "Free, insured" : "Free"}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 border-t border-gold/30 pt-3">
            <dt className={labelClass}>Total</dt>
            <dd className="nums font-display text-2xl text-primary">
              {formatPKR(orderTotal(lines))}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-xs leading-relaxed text-warmgrey">
          At today's gold rate. Confirmed against the rate on the day you buy.
        </p>

        {failure ? (
          <p role="alert" className="mt-4 text-sm text-rose">
            {failure}
          </p>
        ) : null}

        <ActionButton type="submit" disabled={isSubmitting} className="mt-6 w-full px-4">
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <WhatsAppIcon className="h-4 w-4" />
          )}
          Place order via WhatsApp
          <ArrowRight className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
        </ActionButton>

        <p className="mt-4 text-center text-xs leading-relaxed text-ink">
          WhatsApp opens with your order already written. Press Send there.
        </p>
        <p className="mt-3 text-center text-xs leading-relaxed text-warmgrey">
          Your details are saved by our shop. See our{" "}
          <Link to="/privacy-policy" className="underline underline-offset-2 hover:text-gold">
            Privacy policy
          </Link>{" "}
          and{" "}
          <Link to="/policies" className="underline underline-offset-2 hover:text-gold">
            Delivery &amp; exchange
          </Link>
          .
        </p>
      </aside>
    </form>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-5 rounded-xl border border-gold/30 bg-white/70 p-5 shadow-[var(--shadow-soft)] sm:p-6">
      <h2 className="font-display text-2xl font-light tracking-wide text-primary">{title}</h2>
      {children}
    </section>
  );
}

const labelClass = "text-[11px] font-semibold uppercase tracking-widest text-primary";

// 16px on a phone: iOS zooms the page into any smaller field.
const inputClass =
  "mt-1.5 min-h-11 w-full rounded-field border border-gold/40 bg-ivory px-3 py-2.5 text-base text-ink outline-none transition-colors placeholder:text-warmgrey/70 focus:border-gold sm:text-sm";

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {children}
      {error ? (
        <span role="alert" className="mt-1 block text-xs text-rose">
          {error}
        </span>
      ) : null}
    </label>
  );
}

/**
 * The confirmation. The reference comes first, as the one thing the customer
 * needs to quote back. WhatsApp should already be open; the button is for a
 * browser that refused to open it, or a customer who closed it unsent.
 */
function OrderPlaced({ reference, whatsapp }: Placed) {
  // Same route, so the router leaves the page scrolled down at the old button.
  // Braces matter: newer Chrome returns a promise from scrollTo, and React
  // would call it as the cleanup and take the page down.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <Shell>
      <section className="section-y mx-auto max-w-2xl px-4 text-center sm:px-6 lg:px-8">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-gold/50 bg-champagne/30">
          <Check className="h-7 w-7 text-primary" strokeWidth={1.4} aria-hidden="true" />
        </span>

        <h1 className="mt-8 font-display text-4xl font-light tracking-wide text-primary">
          Order received
        </h1>
        <p className="nums mt-4 text-sm text-warmgrey">
          Your reference is{" "}
          <span className="font-semibold tracking-widest text-primary">{reference}</span>
        </p>
        <p className="mx-auto mt-6 max-w-md text-sm leading-relaxed text-ink">
          Press Send in WhatsApp so we can confirm the piece and today's rate with you.
        </p>

        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
          <ActionLink href={whatsapp} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon className="h-4 w-4" />
            Open WhatsApp
          </ActionLink>
          <ActionLink variant="outline" href="/collections">
            Continue browsing
          </ActionLink>
        </div>
      </section>
    </Shell>
  );
}
