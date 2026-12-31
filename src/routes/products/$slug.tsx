import { useEffect, useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  Heart,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  ZoomIn,
} from "lucide-react";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { Crumbs } from "@/components/page/PageHero";
import { ProductCard } from "@/components/product/ProductCard";
import { SpecLine } from "@/components/product/SpecLine";
import { ActionButton, ActionLink } from "@/components/ui/ActionButton";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from "@/components/ui/carousel";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

import { fetchProductPage, type ProductDetail } from "@/lib/catalogue";
import { fetchRateSnapshot, rateFor } from "@/lib/rates";
import { pricedWeightFor } from "@/lib/pricing";
import {
  SITE,
  absoluteUrl,
  formatGrams,
  productShareImage,
  productSchemaId,
  shareImageUrl,
  formatPKR,
  productEnquiryLink,
  productUrl,
  similarPieceLink,
  whatsappLink,
} from "@/lib/site";
import { useWishlist } from "@/hooks/use-wishlist";
import { useCart } from "@/hooks/use-cart";
import { productShareMessage, shareOnWhatsApp } from "@/lib/share";
import { renderProductCard } from "@/lib/share-card";
import { ButtonIcon } from "@/components/ui/button";
import { ShareCardButton } from "@/components/ui/ShareCardButton";
import { BreadcrumbSchema } from "@/components/seo/BreadcrumbSchema";
import { Reviews } from "@/components/product/Reviews";
import { safeFetchReviews } from "@/lib/reviews";
import { cn } from "@/lib/utils";
import { responsiveImage, sizedImage } from "@/lib/images";
import { englishText } from "@/components/page/EnglishMain";
import { categoryLabel } from "@/lib/strings/page-copy";
import { ltr, type Lang } from "@/lib/i18n";
import { useT, type SiteKey } from "@/lib/strings/site";

/** The product photograph: full width on a phone, just under half on a wide screen. */
const GALLERY_WIDTHS = [600, 900, 1200];

export const Route = createFileRoute("/products/$slug")({
  // A loader rather than useQuery: the title, description and Product schema
  // have to be in the server-rendered HTML to be worth anything for SEO.
  loader: async ({ params }) => {
    const page = await fetchProductPage(params.slug);
    // No such piece. notFound() is what turns this into a 404 response rather
    // than a 500 — a withdrawn product has to leave the index, and Google keeps
    // retrying a 500 while dropping a 404.
    if (!page) throw notFound();
    // Sequential because the SKU is only known once the product is loaded.
    // The reviews query is small and indexed; the alternative is a rating that
    // exists only after hydration, which is the thing this feature is for.
    const reviews = await safeFetchReviews(page.product.sku);
    return { ...page, reviews };
  },
  head: ({ loaderData, params }) => {
    const product = loaderData?.product;
    if (!product) return { meta: [{ title: `${SITE.name}` }] };

    const sold = Boolean(product.soldAt);
    const price = formatPKR(product.salePricePkr ?? product.pricePkr);
    // May be the brand card rather than the piece, when this one has no
    // photograph of its own yet — so the alt text has to follow the image.
    const shareImage = productShareImage(product.images[0]);
    const shareAlt =
      shareImage === shareImageUrl()
        ? `${SITE.name} — ${SITE.tagline}`
        : `${product.name} — ${product.karat}`;
    const title = sold
      ? `${product.name} (Sold) — ${product.karat} · ${SITE.name}`
      : `${product.name} — ${product.karat} · ${SITE.name}`;
    // A sold piece's link still gets pasted into WhatsApp and found on Google.
    // Its preview should say it has gone and what to do instead, never quote a
    // price for something that cannot be bought.
    const description = sold
      ? `${product.name}: ${formatGrams(product.grossWeightG)} in ${product.karat}. This piece has sold — ask us on WhatsApp for something similar, or have one made.`
      : `${product.name}: ${formatGrams(product.grossWeightG)} in ${product.karat}, ${product.stones.toLowerCase()}. ${price}. Hallmarked and weighed in front of you. Enquire on WhatsApp.`;

    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        { property: "og:url", content: productUrl(params.slug) },
        // The piece itself, not the brand card. A product link pasted into
        // WhatsApp should preview the jewellery someone is being shown.
        { property: "og:image", content: shareImage },
        { property: "og:image:alt", content: shareAlt },
        { name: "twitter:image", content: shareImage },
        // Read by Facebook and Pinterest; harmless elsewhere. Left off a sold
        // piece, for the same reason as the description.
        ...(sold
          ? []
          : [
              {
                property: "product:price:amount",
                content: String(product.salePricePkr ?? product.pricePkr),
              },
              { property: "product:price:currency", content: "PKR" },
            ]),
      ],
      links: [{ rel: "canonical", href: productUrl(params.slug) }],
    };
  },
  component: ProductDetailPage,
  // A slug that does not exist, and a query that failed, are different things
  // and get different pages — but both read the same to a visitor.
  notFoundComponent: ProductMissing,
  errorComponent: ProductError,
});

const PLAIN_ACTION =
  "inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink transition-colors hover:text-gold-deep";

function ProductDetailPage() {
  const { product, categoryName, related, reviews, rateDate } = Route.useLoaderData();
  const { has, toggle } = useWishlist();

  const url = productUrl(product.slug);
  const sold = Boolean(product.soldAt);
  const onSale = !sold && typeof product.salePricePkr === "number";
  const listed = product.salePricePkr ?? product.pricePkr;
  const wished = has(product.sku);
  const t = useT();
  const category = categoryLabel(categoryName, t.lang);

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <ProductSchema product={product} url={url} rateDate={rateDate} />
      <BreadcrumbSchema
        trail={[
          { name: categoryName, path: `/collections/${product.categorySlug}` },
          { name: product.name, path: `/products/${product.slug}` },
        ]}
      />

      <main>
        <Crumbs
          home={t("crumb.home")}
          trail={[
            { name: category, path: `/collections/${product.categorySlug}` },
            { name: product.name, path: `/products/${product.slug}` },
          ]}
          className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8"
        />

        <div className="mx-auto max-w-7xl px-4 pb-16 pt-5 sm:px-6 lg:px-8 lg:pb-24 lg:pt-8">
          <div className="lg:grid lg:grid-cols-12 lg:gap-14">
            {/* The photograph stays beside the details as they are read. */}
            <div className="lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:col-span-7 lg:self-start">
              <Gallery product={product} />
            </div>

            {/* Detail column */}
            <div className="mt-7 lg:col-span-5 lg:mt-0">
              <h1 className="type-title text-primary">{product.name}</h1>
              <SpecLine product={product} className="mt-3 gap-x-4 text-[15px] text-warmgrey" />

              {sold ? (
                /*
                 * No price. Today's rate times this weight is a figure for a
                 * piece nobody can buy, and shown here it reads as an offer.
                 */
                <div className="mt-5">
                  <span className="inline-block rounded-full bg-ink px-3.5 py-1.5 text-[13px] font-semibold text-ivory">
                    {t("pp.sold")}
                  </span>
                  <p className="mt-4 max-w-md text-base leading-relaxed text-warmgrey">
                    {t("pp.soldBody")}
                  </p>
                </div>
              ) : (
                <p className="nums mt-5 flex flex-wrap items-baseline gap-x-3">
                  <bdi className="text-[1.75rem] font-semibold leading-tight text-ink">
                    {formatPKR(listed)}
                  </bdi>
                  {onSale && (
                    <bdi className="text-base font-normal text-warmgrey line-through">
                      {formatPKR(product.pricePkr)}
                    </bdi>
                  )}
                </p>
              )}
              {/* Actions */}
              {sold ? (
                /*
                 * Nothing that orders, reserves or books a viewing of the piece
                 * itself. What a visitor can usefully do is ask for one like it,
                 * have one made, or go back to what is still in stock.
                 */
                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <ActionLink
                    href={similarPieceLink(product.name, product.sku, url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sm:flex-1"
                  >
                    {t("pp.askSimilar")}
                  </ActionLink>
                  <ActionLink variant="outline" href="/custom-order">
                    {t("pp.haveMade")}
                  </ActionLink>
                  <ActionLink variant="outline" href={`/collections/${product.categorySlug}`}>
                    {t.lang === "ur" ? (
                      t("pp.browseCat", { name: category })
                    ) : (
                      <>Browse {categoryName}</>
                    )}
                  </ActionLink>
                </div>
              ) : (
                <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <AddToCart sku={product.sku} />
                  <ActionLink
                    variant="outline"
                    href={productEnquiryLink(product.name, product.sku, url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sm:h-12 sm:flex-1"
                  >
                    {t("pp.enquire")}
                  </ActionLink>
                </div>
              )}

              {/*
                Everything else a visitor may want of the piece, as quiet rows
                of a real 44px: one gold button on the page is one answer to
                "what do I press", and five of them were none.
              */}
              <div className="mt-3 flex flex-wrap items-center gap-x-6">
                <button
                  type="button"
                  onClick={() => toggle(product.sku)}
                  aria-pressed={wished}
                  className={PLAIN_ACTION}
                >
                  <Heart
                    className={cn("h-4 w-4", wished ? "fill-rose text-rose" : "text-primary")}
                    strokeWidth={1.4}
                  />
                  {wished ? t("pp.saved") : t("pp.save")}
                </button>

                {/*
                  Sharing and viewing are for a piece someone can have. Both
                  share formats carry today's price, and a viewing of a sold
                  piece is a trip to the shop for nothing.
                */}
                {sold ? null : (
                  <>
                    <a
                      href={shareOnWhatsApp(productShareMessage(product, listed))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={PLAIN_ACTION}
                    >
                      <WhatsAppIcon className="h-4 w-4 text-primary" />
                      {t("pp.share")}
                    </a>

                    {/* The piece as a picture, photograph and price together. */}
                    <ShareCardButton
                      render={() => renderProductCard(product, listed)}
                      title={product.name}
                      text={productShareMessage(product, listed)}
                      filename={`${product.slug}.jpg`}
                      plain
                    >
                      {t("pp.sharePicture")}
                    </ShareCardButton>

                    <a
                      href={whatsappLink(t("pp.viewMsg", { name: product.name, sku: product.sku }))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={PLAIN_ACTION}
                    >
                      <CalendarDays
                        className="h-4 w-4 text-primary"
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                      {t("pp.viewing")}
                    </a>

                    <a
                      href={whatsappLink(
                        t("pp.callbackMsg", { name: product.name, sku: product.sku, url }),
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={PLAIN_ACTION}
                    >
                      <Phone
                        className="h-4 w-4 text-primary"
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                      {t("pp.callback")}
                    </a>
                  </>
                )}
              </div>

              <SpecTable product={product} />
              {sold ? null : <PriceBreakdownPanel product={product} listed={listed} />}

              <Details product={product} />
            </div>
          </div>
        </div>

        <div className="border-t border-gold/25">
          <Reviews
            sku={product.sku}
            productId={productSchemaId(product.slug)}
            productName={product.name}
            initial={reviews}
          />
        </div>

        {related.length > 0 && (
          <section className="section-y border-t border-gold/25">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <h2 className="type-heading text-primary">{t("pp.related")}</h2>
              <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-4 md:grid-cols-4 lg:mt-10 lg:gap-x-6">
                {related.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

/**
 * Vertical thumbnails beside a click-to-zoom main image on desktop; a swipeable
 * carousel on mobile.
 */
function Gallery({ product }: { product: ProductDetail }) {
  const [active, setActive] = useState(0);
  const [carousel, setCarousel] = useState<CarouselApi>();
  const [slide, setSlide] = useState(0);
  const t = useT();
  const images = product.images;

  // Which photograph is on screen, for the count over the swipeable gallery.
  useEffect(() => {
    if (!carousel) return;
    const read = () => setSlide(carousel.selectedScrollSnap());
    carousel.on("select", read);
    return () => {
      carousel.off("select", read);
    };
  }, [carousel]);

  return (
    <div>
      {/* Mobile: swipe */}
      <div className="relative lg:hidden">
        <Carousel opts={{ loop: images.length > 1 }} setApi={setCarousel}>
          <CarouselContent>
            {images.map((src, i) => (
              <CarouselItem key={i}>
                {/*
                  The first photograph is what the page opens on, so it is
                  fetched first; the others wait until they are swiped near.
                */}
                <img
                  {...responsiveImage(src, GALLERY_WIDTHS, "100vw")}
                  alt={i === 0 ? product.name : `${product.name} view ${i + 1}`}
                  loading={i === 0 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "auto"}
                  decoding={i === 0 ? "auto" : "async"}
                  className="aspect-square w-full rounded-xl bg-muted object-cover"
                />
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>
        {images.length > 1 ? (
          <>
            <span
              aria-hidden="true"
              className="nums absolute bottom-3 end-3 rounded-full bg-primary-deep/70 px-3 py-1.5 text-[13px] font-medium leading-none text-ivory"
              dir="ltr"
            >
              {slide + 1} / {images.length}
            </span>
            <span className="sr-only">{t("pp.swipe")}</span>
          </>
        ) : null}
      </div>

      {/* Desktop: thumbs + zoom */}
      <div className="hidden gap-4 lg:flex">
        <div className={cn("flex w-20 shrink-0 flex-col gap-3", images.length < 2 && "hidden")}>
          {images.map((src, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActive(i)}
              aria-label={t("pp.viewImage", { n: i + 1 })}
              aria-current={i === active}
              className={cn(
                "aspect-square overflow-hidden rounded-lg border-2 transition-colors",
                i === active ? "border-gold-deep" : "border-transparent hover:border-gold/50",
              )}
            >
              <img
                src={sizedImage(src, 160)}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>

        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              className="group relative min-w-0 flex-1 cursor-zoom-in overflow-hidden rounded-xl bg-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-deep"
              aria-label={t("pp.zoom", { name: product.name })}
            >
              <img
                {...responsiveImage(
                  images[active] ?? "",
                  GALLERY_WIDTHS,
                  "(min-width: 1024px) 48vw, 100vw",
                )}
                alt={product.name}
                fetchPriority="high"
                className="aspect-square w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
              />
              <span className="absolute bottom-4 end-4 grid h-11 w-11 place-items-center rounded-full bg-ivory/90 text-primary">
                <ZoomIn className="h-5 w-5" strokeWidth={1.5} />
              </span>
            </button>
          </DialogTrigger>
          <DialogContent className="max-w-[min(56rem,92vh)] border-gold/30 bg-ivory p-2 [&>button]:right-2 [&>button]:top-2 [&>button]:z-10 [&>button]:grid [&>button]:h-11 [&>button]:w-11 [&>button]:place-items-center [&>button]:bg-ivory/90 [&>button]:opacity-100">
            <DialogTitle className="sr-only">{product.name}</DialogTitle>
            <img
              src={images[active]}
              alt={product.name}
              className="w-full rounded-lg object-contain"
            />
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

/**
 * A weight for a line of the panel. In Urdu it is isolated left-to-right:
 * "0.590 g" set in a right-to-left sentence otherwise comes out "g 0.590".
 */
function gramsIn(lang: Lang, grams: number): string {
  return lang === "ur" ? ltr(formatGrams(grams)) : formatGrams(grams);
}

function SpecTable({ product }: { product: ProductDetail }) {
  const t = useT();
  const ur = t.lang === "ur";
  const rows: Array<[string, string]> = [
    ["SKU", product.sku],
    [
      t("spec.metal"),
      product.metal === "diamond"
        ? t("spec.diamondGold")
        : ur && (product.metal === "gold" || product.metal === "silver")
          ? t(product.metal === "gold" ? "spec.gold" : "spec.silver")
          : titleCase(product.metal),
    ],
    [
      t("spec.purity"),
      product.karat === "925" ? t("spec.sterling") : t("spec.hallmarked", { karat: product.karat }),
    ],
    [t("spec.gross"), t("spec.grossNote", { weight: gramsIn(t.lang, product.grossWeightG) })],
    [t("spec.net"), gramsIn(t.lang, product.netWeightG)],
  ];
  // A plain gold piece has no stones, and says nothing rather than a blank.
  if (product.stones) rows.push([t("spec.stones"), product.stones]);

  // Metal and polish together, which is the figure the gold rate is charged on.
  const priced = pricedWeightFor(product.netWeightG, product.polishGPerTola);
  if (priced > product.netWeightG) {
    rows.splice(5, 0, [
      t("spec.charged"),
      t("spec.chargedNote", { weight: gramsIn(t.lang, priced) }),
    ]);
  }

  if (product.stoneWeightG) {
    // Spelled out beside the number, because a weight listed without a note is
    // reasonably read as something you are being charged for.
    rows.push([
      t("spec.stoneWeight"),
      t("spec.stoneNote", { weight: product.stoneWeightG.toFixed(3) }),
    ]);
  }
  if (product.dimensions) rows.push([t("spec.dimensions"), product.dimensions]);
  if (product.sizes.length > 0) rows.push([t("spec.sizes"), product.sizes.join(", ")]);

  return (
    /*
      The certificate: the gross weight, the metal weight, what the rate is
      actually charged on. These are the figures the whole shop is argued on.
    */
    <div className="mt-8 border-t border-gold/40">
      <table className="w-full text-start text-[15px]">
        <caption className="sr-only">{t("spec.caption")}</caption>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-gold/15 last:border-0">
              <th
                scope="row"
                className="w-[38%] py-3 pe-4 text-start align-top font-normal text-warmgrey"
              >
                {label}
              </th>
              <td className="nums py-3 font-medium text-ink">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The trust panel: gold value + making charges + stone value, which sum to the
 * listed price. Only shown for gold and diamond pieces — on silver the metal is
 * a small fraction of the price and the split reads as noise, not reassurance.
 */
function PriceBreakdownPanel({ product, listed }: { product: ProductDetail; listed: number }) {
  const [open, setOpen] = useState(false);
  const { breakdown } = product;
  const t = useT();

  const { data: snapshot } = useQuery({
    queryKey: ["gold-rates"],
    queryFn: fetchRateSnapshot,
    staleTime: 5 * 60 * 1000,
  });

  if (!breakdown || product.metal === "silver") return null;

  const today = rateFor(snapshot, product.karat);
  const rateMoved = today && today.perGram !== breakdown.rateBasisPkrPerG;
  // The stored parts sum to the full price; a discount is applied on top.
  const discount = product.pricePkr - listed;

  const pricedWeight = pricedWeightFor(product.netWeightG, product.polishGPerTola);

  const lines: Array<[string, string, number]> = [
    [
      t("price.gold"),
      // The rate is charged on metal plus polish, so the line has to name that
      // weight rather than the net alone — otherwise the arithmetic on the
      // panel does not check out for anyone who tries it.
      t("price.goldNote", {
        weight: gramsIn(t.lang, pricedWeight),
        rate: breakdown.rateBasisPkrPerG.toLocaleString("en-US"),
        karat: product.karat,
      }),
      breakdown.metalValuePkr,
    ],
    [t("price.making"), t("price.makingNote"), breakdown.makingChargesPkr],
  ];
  if (breakdown.stoneValuePkr > 0) {
    lines.push([t("price.stones"), product.stones, breakdown.stoneValuePkr]);
  }

  return (
    <div className="mt-6 rounded-xl bg-champagne/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-4 rounded-xl px-5 py-4 text-start focus-visible:outline-2 focus-visible:outline-gold-deep"
      >
        <span className="text-base font-semibold text-primary">{t("price.how")}</span>
        {open ? (
          <Minus className="h-5 w-5 shrink-0 text-gold-deep" strokeWidth={1.6} />
        ) : (
          <Plus className="h-5 w-5 shrink-0 text-gold-deep" strokeWidth={1.6} />
        )}
      </button>

      {open && (
        <div className="border-t border-gold/30 px-5 pb-5 pt-4">
          <dl className="space-y-3">
            {lines.map(([label, note, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4">
                <dt className="text-[15px] font-medium text-ink">
                  {label}
                  <span className="mt-0.5 block text-[13px] font-normal text-warmgrey">{note}</span>
                </dt>
                <dd className="nums shrink-0 text-[15px] text-ink">{formatPKR(value)}</dd>
              </div>
            ))}

            {discount > 0 && (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-sm text-rose">{t("price.discount")}</dt>
                <dd className="nums shrink-0 text-sm text-rose" dir="ltr">
                  − {formatPKR(discount)}
                </dd>
              </div>
            )}

            <div className="flex items-baseline justify-between gap-4 border-t border-gold/30 pt-3">
              <dt className="text-[15px] font-semibold text-primary">{t("price.listed")}</dt>
              <dd className="nums shrink-0 text-base font-semibold text-primary">
                {formatPKR(listed)}
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[13px] leading-relaxed text-warmgrey">
            {rateMoved
              ? // Only reachable when no rate is published for this karat, so the
                // price fell back to the figure it was last saved at. Say so
                // plainly rather than implying it is today's.
                t("price.rateMoved", {
                  karat: product.karat,
                  today: today.perGram.toLocaleString("en-US"),
                  basis: breakdown.rateBasisPkrPerG.toLocaleString("en-US"),
                })
              : t("price.rateLive", { karat: product.karat })}{" "}
            {product.stoneWeightG
              ? t("price.chargedStones", {
                  weight: gramsIn(t.lang, pricedWeight),
                  stones: gramsIn(t.lang, product.stoneWeightG),
                })
              : t("price.charged", { weight: gramsIn(t.lang, pricedWeight) })}
            {t("price.weigh")}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Adds the piece to the cart, then becomes the way to the checkout.
 *
 * The link replaces the button rather than sitting beside it, and carries the
 * cart's count: the most common next thought after adding something is "where
 * did it go", and this answers that without the customer hunting for the
 * header.
 */
function AddToCart({ sku }: { sku: string }) {
  const { add, has, count } = useCart();
  const inOrder = has(sku);
  const t = useT();

  if (inOrder) {
    return (
      <Link
        to="/checkout"
        className="inline-flex h-12 items-center justify-center gap-2.5 rounded-action bg-primary px-7 text-sm font-semibold text-ivory transition-colors hover:bg-primary/90 sm:flex-1"
      >
        {t("order.in", { n: count })}
        <ArrowRight className="h-4 w-4 rtl:-scale-x-100" strokeWidth={1.8} aria-hidden="true" />
      </Link>
    );
  }

  return (
    <ActionButton onClick={() => add(sku)} className="h-12 sm:flex-1">
      <ButtonIcon tone="onGold">
        <ShoppingBag strokeWidth={1.6} />
      </ButtonIcon>
      {t("order.add")}
    </ActionButton>
  );
}

function Details({ product }: { product: ProductDetail }) {
  const t = useT();
  const care = product.metal === "silver" ? t("details.careSilver") : t("details.careGold");

  const certification =
    product.metal === "silver"
      ? t("details.certSilver")
      : t("details.certGold", {
          karat: product.karat,
          diamond: product.metal === "diamond" ? t("details.certDiamond") : "",
        });

  return (
    <Accordion type="single" collapsible className="mt-6">
      <AccordionItem value="description">
        <AccordionTrigger headingLevel={2}>{t("details.description")}</AccordionTrigger>
        <AccordionContent {...englishText(t.lang)}>{describe(product)}</AccordionContent>
      </AccordionItem>
      <AccordionItem value="care">
        <AccordionTrigger headingLevel={2}>{t("details.care")}</AccordionTrigger>
        <AccordionContent>{care}</AccordionContent>
      </AccordionItem>
      <AccordionItem value="certification">
        <AccordionTrigger headingLevel={2}>{t("details.cert")}</AccordionTrigger>
        <AccordionContent>{certification}</AccordionContent>
      </AccordionItem>
      <AccordionItem value="delivery">
        <AccordionTrigger headingLevel={2}>{t("details.delivery")}</AccordionTrigger>
        <AccordionContent>
          {t.lang === "ur" ? (
            t("details.deliveryBody", { address: t("shop.address") })
          ) : (
            <>
              Insured delivery across Pakistan, confirmed on WhatsApp and posted once the piece is
              paid for in full. Bridal sets are made to order and ready within ten days. Every piece
              carries a lifetime buy-back against the day&apos;s rate — bring it back to{" "}
              {SITE.address} with the bill.
            </>
          )}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/**
 * The morning after the rate was struck, which is when this price stops holding.
 *
 * priceValidUntil is the date after which the offer no longer stands, not the
 * date it was made. Stamping it with the rate's own day would publish an offer
 * that expires the moment it is read — and on any morning the shop has not yet
 * posted a rate, a date already in the past, which reads as a stale price
 * rather than a current one.
 *
 * A price here is rebuilt from the day's rate, so it holds until the next rate
 * replaces it: the following morning. That is the honest upper bound.
 *
 * Worked in UTC from the date string alone, never the local clock, so the
 * server and the browser produce the same answer and hydration does not
 * mismatch — the same rule SITE.origin exists for.
 */
function priceHoldsUntil(rateDate: string): string | undefined {
  const day = new Date(`${rateDate}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return undefined;
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

/** JSON-LD Product schema. Rendered in the component so it is server-rendered. */
function ProductSchema({
  product,
  url,
  rateDate,
}: {
  product: ProductDetail;
  url: string;
  rateDate?: string | undefined;
}) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "Product",
    // Shared with the rating node the reviews section renders, so the two are
    // read as one piece rather than two. See productSchemaId.
    "@id": productSchemaId(product.slug),
    name: product.name,
    sku: product.sku,
    // Google will not show a product rich result without an image.
    image: product.images.map(absoluteUrl),
    description: describe(product),
    category: product.categorySlug,
    url,
    weight: { "@type": "QuantitativeValue", value: product.grossWeightG, unitCode: "GRM" },
    material: product.karat === "925" ? "925 sterling silver" : `${product.karat} gold`,
    brand: { "@type": "Brand", name: SITE.name },
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "PKR",
      price: product.salePricePkr ?? product.pricePkr,
      // SoldOut rather than dropping the offer: Google keeps the page as a
      // product it can describe, and is told plainly it cannot be bought.
      availability: product.soldAt ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      /*
       * Both, because the shop does both.
       *
       * This said OnSitePickup alone, which told a shopping engine the piece
       * could only be collected in Sarafa Market — while the announcement bar,
       * /delivery-payment and /policies all promise insured delivery anywhere
       * in Pakistan. The markup contradicted the page it sat on, and the
       * out-of-town buyer the delivery service exists for was the one it turned
       * away.
       */
      availableDeliveryMethod: [
        "https://schema.org/OnSitePickup",
        "https://schema.org/ParcelService",
      ],
      /*
       * Prices here are rebuilt from the day's gold rate, so an offer with no
       * expiry is a price that claims to stand indefinitely and stops being
       * believed. This says how long it actually holds. Omitted when the rate
       * query failed, because a guessed date is worse than none.
       */
      ...(() => {
        const until = rateDate ? priceHoldsUntil(rateDate) : undefined;
        return until ? { priceValidUntil: until } : {};
      })(),
      /*
       * shippingDetails is deliberately absent. Any delivery charge is confirmed
       * on WhatsApp, so there is no rate to state, and the 0 that used to be
       * here told Google delivery was free.
       */
      /*
       * hasMerchantReturnPolicy is deliberately absent. The shop's buy-back is
       * a purchase at the day's rate less kaat, not a refund — so every
       * returnPolicyCategory in the vocabulary would describe terms this shop
       * does not offer. Adding one to satisfy a rich-result checklist would be
       * a false claim.
       */
      seller: { "@type": "JewelryStore", name: SITE.name, telephone: SITE.phones[0] },
    },
  };

  return (
    <script
      type="application/ld+json"
      // The payload is our own data, serialised — no user input reaches it.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

/**
 * The shell both dead ends share.
 *
 * A visitor should not have to care which of the two happened, so they look
 * identical; what differs is the copy and, more importantly, the status code
 * the server already sent.
 */
function ProductDeadEnd({ title, body }: { title: SiteKey; body: SiteKey }) {
  const t = useT();
  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />
      <div className="section-y mx-auto max-w-2xl px-4 text-center">
        <h1 className="type-title text-primary">{t(title)}</h1>
        <p className="mt-4 text-base leading-relaxed text-warmgrey">{t(body)}</p>
        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
          <ActionLink href="/collections">{t("coll.browse")}</ActionLink>
          <ActionLink
            variant="outline"
            href={whatsappLink("Assalam-o-Alaikum, I was looking at a piece on your website.")}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("nf.ask")}
          </ActionLink>
        </div>
      </div>
      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

/** No piece has this slug. Served with a 404, so the URL leaves the index. */
function ProductMissing() {
  return <ProductDeadEnd title="pp.unavailable" body="pp.unavailableBody" />;
}

/**
 * Something failed while loading a piece that may well exist — a database
 * fault, most likely. Deliberately not a 404: the URL should stay indexed and
 * be retried, not dropped.
 */
function ProductError() {
  return <ProductDeadEnd title="pp.failed" body="pp.failedBody" />;
}

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Stored copy where it exists, otherwise a plain line from the specs — so the
 * Description accordion and the Product schema are never blank.
 */
function describe(product: ProductDetail) {
  if (product.description) return product.description;
  const metal = product.karat === "925" ? "925 sterling silver" : `${product.karat} gold`;
  return `${product.name} in ${metal}, ${formatGrams(product.grossWeightG)} gross, ${product.stones.toLowerCase()}.`;
}
