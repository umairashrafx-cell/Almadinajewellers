import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";

import { fetchAllProducts, searchProducts } from "@/lib/catalogue";
import { formatPKR } from "@/lib/site";
import { SpecLine } from "@/components/product/SpecLine";
import { sizedImage } from "@/lib/images";
import { useT } from "@/lib/strings/site";

const TRENDING = ["Bridal set", "Kara", "Jhumka", "Ayat pendant", "Solitaire", "Silver"];

const MAX_RESULTS = 8;

/**
 * Full-screen search. The catalogue is small enough to load once and filter in
 * memory, so results appear as the visitor types with no per-keystroke request.
 */
export function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);

  // Only fetch once the overlay has been opened at least once.
  const { data: products, isPending } = useQuery({
    queryKey: ["all-products"],
    queryFn: fetchAllProducts,
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const results = useMemo(
    () => searchProducts(products ?? [], query).slice(0, MAX_RESULTS),
    [products, query],
  );

  // Escape closes; focus moves to the field on open; body scroll is locked.
  useEffect(() => {
    if (!open) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  // Clear the field between visits so a stale query is not waiting next time.
  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  if (!open) return null;

  const showEmpty = query.trim().length >= 2 && !isPending && results.length === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("search.dialog")}
      className="fixed inset-0 z-[60] bg-ivory"
    >
      <div className="mx-auto flex h-full max-w-3xl flex-col px-4 py-6 sm:px-6">
        {/* Field */}
        <div className="flex items-center gap-4 border-b border-gold pb-4">
          <Search className="h-5 w-5 shrink-0 text-gold" strokeWidth={1.5} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search.placeholder")}
            aria-label={t("nav.search")}
            className="type-sub min-w-0 flex-1 bg-transparent [&::-webkit-search-cancel-button]:hidden text-primary placeholder:text-warmgrey/60 focus-visible:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t("search.close")}
            className="shrink-0 -me-2.5 grid h-11 w-11 place-items-center rounded-full text-warmgrey transition-colors hover:bg-champagne/50 hover:text-primary focus-visible:outline-2 focus-visible:outline-gold-deep"
          >
            <X className="h-6 w-6" strokeWidth={1.4} />
          </button>
        </div>

        {/* Results */}
        <div className="mt-8 min-h-0 flex-1 overflow-y-auto">
          {query.trim().length < 2 ? (
            <div>
              <p className="text-sm text-warmgrey">{t("search.trending")}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {TRENDING.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="h-11 rounded-action border border-gold/50 px-5 text-sm text-ink transition-colors hover:border-gold hover:bg-champagne/40"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          ) : showEmpty ? (
            <div className="py-8">
              <p className="type-sub text-primary">
                {t("search.nothing", { query: query.trim() })}
              </p>
              <p className="mt-3 text-base text-warmgrey">{t("search.tryCategory")}</p>
              <Link
                to="/collections"
                onClick={onClose}
                className="mt-5 inline-flex min-h-11 items-center text-[15px] font-medium text-primary underline decoration-gold decoration-1 underline-offset-[6px] transition-colors hover:text-gold-deep"
              >
                {t("search.all")}
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-gold/20">
              {results.map((product) => (
                <li key={product.id}>
                  <Link
                    to="/products/$slug"
                    params={{ slug: product.slug }}
                    onClick={onClose}
                    className="group flex items-center gap-4 py-4"
                  >
                    <img
                      src={sizedImage(product.images[0] ?? "", 160)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-16 w-16 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium text-ink transition-colors group-hover:text-gold-deep">
                        {product.name}
                      </p>
                      <SpecLine
                        product={product}
                        className="mt-1 flex-nowrap overflow-hidden whitespace-nowrap text-warmgrey"
                      />
                    </div>
                    {product.soldAt ? (
                      <p className="shrink-0 text-sm font-medium text-warmgrey">
                        {t("search.sold")}
                      </p>
                    ) : (
                      <p className="nums shrink-0 text-sm font-semibold text-ink">
                        {formatPKR(product.salePricePkr ?? product.pricePkr)}
                      </p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
