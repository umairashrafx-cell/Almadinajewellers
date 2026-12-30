import { useEffect, useState, type ReactNode } from "react";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowRight,
  Check,
  Loader2,
  Mail,
  MapPin,
  NotebookPen,
  Phone,
  Store,
  Truck,
  User,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { EnglishMain } from "@/components/page/EnglishMain";
import { Assurances } from "@/components/order/Assurances";
import { OrderBill } from "@/components/order/OrderBill";
import { OrderSteps } from "@/components/order/OrderSteps";
import { ActionButton, ActionLink } from "@/components/ui/ActionButton";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { Skeleton } from "@/components/ui/skeleton";

import { useCart } from "@/hooks/use-cart";
import { useOrderLines } from "@/hooks/use-order-lines";
import { sizedImage } from "@/lib/images";
import {
  RECEIVING,
  orderSchema,
  orderTotal,
  orderWhatsAppMessage,
  placeOrder,
  type OrderDetails,
  type OrderLine,
  type Receiving,
} from "@/lib/orders";
import { fetchRateSnapshot } from "@/lib/rates";
import { SITE, formatPKR, whatsappLink } from "@/lib/site";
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

const OPTIONS: { key: Receiving; note: string; Icon: LucideIcon }[] = [
  { key: "delivery", note: "Insured, anywhere in Pakistan", Icon: Truck },
  { key: "collect", note: "Sarafa Market, Mandi Bahauddin", Icon: Store },
];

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

type Placed = {
  reference: string;
  whatsapp: string;
  lines: OrderLine[];
  receiving: Receiving;
};

function CheckoutPage() {
  const { orderLines, loading } = useOrderLines();
  const [placed, setPlaced] = useState<Placed | null>(null);

  if (placed) return <OrderPlaced {...placed} />;
  if (!loading && orderLines.length === 0) return <Navigate to="/cart" replace />;

  return (
    <Shell>
      <section className="mx-auto max-w-7xl px-4 pb-24 pt-10 sm:px-6 lg:px-8">
        <OrderSteps at={2} />
        <h1 className="mt-8 font-display text-4xl font-light tracking-wide text-primary sm:text-5xl">
          Checkout
        </h1>

        {loading ? (
          <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_24rem]">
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
    </div>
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

      onPlaced({ reference, whatsapp, lines, receiving: details.receiving });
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
      className="mt-8 grid items-start gap-10 lg:grid-cols-[1fr_24rem]"
    >
      <div className="divide-y divide-gold/30 rounded-xl border border-gold/30 bg-white px-5 sm:px-8">
        <OrderAtAGlance lines={lines} />

        <Part title="Your details">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" Icon={User} error={errors.name?.message}>
              <input
                {...register("name")}
                className={inputClass}
                aria-invalid={Boolean(errors.name)}
                autoComplete="name"
              />
            </Field>
            <Field label="WhatsApp number" Icon={Phone} error={errors.phone?.message}>
              <input
                {...register("phone")}
                className={inputClass}
                aria-invalid={Boolean(errors.phone)}
                type="tel"
                autoComplete="tel"
                placeholder="0300 0000000"
              />
            </Field>
          </div>
          <Field label="Email" optional Icon={Mail} error={errors.email?.message}>
            <input
              {...register("email")}
              className={inputClass}
              aria-invalid={Boolean(errors.email)}
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
            />
          </Field>
        </Part>

        <Part title="Delivery">
          <fieldset>
            <legend className="sr-only">How do you want to get it?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {OPTIONS.map(({ key, note, Icon }) => {
                const chosen = receiving === key;
                return (
                  <label
                    key={key}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-field border p-4 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gold",
                      chosen
                        ? "border-primary bg-primary text-ivory"
                        : "border-gold/50 text-ink hover:border-gold hover:bg-champagne/20",
                    )}
                  >
                    <input
                      {...register("receiving")}
                      type="radio"
                      value={key}
                      className="sr-only"
                    />
                    <Icon
                      className={cn("h-6 w-6 shrink-0", chosen ? "text-gold" : "text-gold-deep")}
                      strokeWidth={1.4}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{RECEIVING[key]}</span>
                      <span className="mt-0.5 block text-xs opacity-80">{note}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                        chosen ? "border-gold bg-gold text-primary" : "border-gold/60",
                      )}
                    >
                      {chosen ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {receiving === "delivery" ? (
            <>
              <Field label="City" Icon={MapPin} error={deliveryErrors.city?.message}>
                <input
                  {...register("city")}
                  className={inputClass}
                  aria-invalid={Boolean(deliveryErrors.city)}
                  autoComplete="address-level2"
                  placeholder="Lahore, Karachi, Gujrat"
                />
              </Field>
              <Field label="Full address" Icon={MapPin} error={deliveryErrors.address?.message}>
                <textarea
                  {...register("address")}
                  rows={2}
                  className={inputClass}
                  aria-invalid={Boolean(deliveryErrors.address)}
                  autoComplete="street-address"
                  placeholder="House, street, area"
                />
              </Field>
            </>
          ) : null}

          <Field label="Order notes" optional Icon={NotebookPen} error={errors.notes?.message}>
            <textarea
              {...register("notes")}
              rows={2}
              className={inputClass}
              aria-invalid={Boolean(errors.notes)}
              placeholder="Ring size, gift, a date you need it by"
            />
          </Field>
        </Part>

        <Part title="Payment">
          <div className="flex items-start gap-3">
            <Wallet
              className="mt-0.5 h-6 w-6 shrink-0 text-gold-deep"
              strokeWidth={1.4}
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-ink">{PAYMENT[receiving].title}</p>
              <p className="mt-1 max-w-prose text-sm leading-relaxed text-warmgrey">
                {PAYMENT[receiving].body}
              </p>
            </div>
          </div>
        </Part>
      </div>

      <aside className="lg:sticky lg:top-32">
        <OrderBill lines={lines} receiving={receiving} photos />

        {failure ? (
          <p role="alert" className="mt-4 text-center text-sm text-rose">
            {failure}
          </p>
        ) : null}

        <ActionButton type="submit" disabled={isSubmitting} className="mt-5 h-12 w-full px-4">
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <WhatsAppIcon className="h-4 w-4" />
          )}
          Place order via WhatsApp
          <ArrowRight className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
        </ActionButton>
        <p className="mt-3 text-center text-sm text-ink">
          Your order opens in WhatsApp. Press Send there.
        </p>

        <Assurances className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2" />
        <p className="mt-4 text-center text-xs leading-relaxed text-warmgrey">
          Your details are saved by our shop. See our{" "}
          <Link to="/privacy-policy" className="underline underline-offset-2 hover:text-gold-deep">
            privacy policy
          </Link>{" "}
          and{" "}
          <Link to="/policies" className="underline underline-offset-2 hover:text-gold-deep">
            delivery and exchange terms
          </Link>
          .
        </p>
      </aside>
    </form>
  );
}

/** On a phone the bill is a long way below the form, so the order is named first. */
function OrderAtAGlance({ lines }: { lines: OrderLine[] }) {
  const count = lines.length;
  return (
    <div className="flex items-center gap-3 py-4 lg:hidden">
      <div className="flex -space-x-3">
        {lines.slice(0, 3).map((line) => (
          <img
            key={line.product.sku}
            src={sizedImage(line.product.images[0] ?? "", 120)}
            alt=""
            decoding="async"
            className="h-11 w-11 rounded-full border-2 border-white object-cover"
          />
        ))}
      </div>
      <p className="flex-1 text-sm text-warmgrey">
        {count} {count === 1 ? "piece" : "pieces"}
      </p>
      <p className="nums text-base font-semibold text-primary">{formatPKR(orderTotal(lines))}</p>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="py-7 xl:grid xl:grid-cols-[9.5rem_1fr] xl:gap-6">
      <h2 className="font-display text-2xl leading-tight text-primary">{title}</h2>
      <div className="mt-5 space-y-5 xl:mt-0">{children}</div>
    </section>
  );
}

// 16px on a phone: iOS zooms the page into any smaller field.
const inputClass =
  "min-h-12 w-full scroll-mt-40 rounded-field border border-gold/50 bg-ivory/60 py-3 pe-3 ps-10 text-base text-ink outline-none transition-colors placeholder:text-warmgrey/70 hover:border-gold focus:border-primary focus:bg-white focus:ring-2 focus:ring-gold/30 aria-invalid:border-rose sm:text-sm";

function Field({
  label,
  optional = false,
  Icon,
  error,
  children,
}: {
  label: string;
  optional?: boolean;
  Icon: LucideIcon;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">
        {label}
        {optional ? <span className="font-normal text-warmgrey"> (optional)</span> : null}
      </span>
      <span className="relative mt-1.5 block">
        <Icon
          className="pointer-events-none absolute start-3.5 top-4 h-4 w-4 text-gold-deep"
          strokeWidth={1.6}
          aria-hidden="true"
        />
        {children}
      </span>
      {error ? (
        <span role="alert" className="mt-1 block text-sm text-rose">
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
function OrderPlaced({ reference, whatsapp, lines, receiving }: Placed) {
  // Same route, so the router leaves the page scrolled down at the old button.
  // Braces matter: newer Chrome returns a promise from scrollTo, and React
  // would call it as the cleanup and take the page down.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  return (
    <Shell>
      <section className="mx-auto grid max-w-5xl items-start gap-10 px-4 pb-24 pt-10 sm:px-6 lg:grid-cols-[1fr_24rem] lg:gap-16 lg:px-8">
        <div>
          <OrderSteps at={3} />
          <h1 className="mt-8 font-display text-4xl font-light tracking-wide text-primary sm:text-5xl">
            Order received
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-ink">
            Press Send in WhatsApp so we can confirm the piece and today's rate with you.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <ActionLink href={whatsapp} target="_blank" rel="noopener noreferrer" className="h-12">
              <WhatsAppIcon className="h-4 w-4" />
              Open WhatsApp
            </ActionLink>
            <ActionLink variant="outline" href="/collections" className="h-12">
              Continue browsing
            </ActionLink>
          </div>
        </div>

        <OrderBill lines={lines} receiving={receiving} reference={reference} photos />
      </section>
    </Shell>
  );
}
