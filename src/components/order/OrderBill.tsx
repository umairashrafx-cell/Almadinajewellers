import { useQuery } from "@tanstack/react-query";

import { sizedImage } from "@/lib/images";
import { RECEIVING, lineTotal, orderTotal, type OrderLine, type Receiving } from "@/lib/orders";
import { listedWeightG } from "@/lib/pricing";
import { fetchRateSnapshot, formatRateDate } from "@/lib/rates";
import { SITE, formatGrams, formatPKR } from "@/lib/site";

/**
 * The order, set out as the shop's own counter bill.
 *
 * The same head and the same two rows a piece as components/admin/PrintBill,
 * which is what the customer is handed when they buy, so the figures they
 * agree to here are laid out the way they will see them again on paper.
 */
export function OrderBill({
  lines,
  receiving,
  reference,
  photos = false,
}: {
  lines: OrderLine[];
  /** Left out on the cart, where nobody has been asked yet. */
  receiving?: Receiving;
  reference?: string;
  /** For the pages that do not already show the pieces beside the bill. */
  photos?: boolean;
}) {
  const { data: snapshot } = useQuery({
    queryKey: ["rates", "snapshot"],
    queryFn: fetchRateSnapshot,
  });

  return (
    <section
      aria-label="Order summary"
      className="rounded-lg border border-gold/40 bg-white px-5 pb-5 pt-6 text-left text-sm text-ink shadow-[var(--shadow-lift)] sm:px-6"
    >
      <header className="border-b-[3px] border-double border-primary/50 pb-4 text-center">
        <p className="font-display text-[26px] font-semibold leading-tight text-primary">
          {SITE.name}
        </p>
        <p className="mt-1 text-xs text-ink">{SITE.proprietor}</p>
        <p className="mt-0.5 text-xs text-warmgrey">Sarafa Market, Mandi Bahauddin</p>
      </header>

      <dl className="nums flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-xs">
        {reference ? (
          <div className="flex gap-1.5">
            <dt className="text-warmgrey">Order no.</dt>
            <dd className="font-semibold">{reference}</dd>
          </div>
        ) : null}
        {snapshot ? (
          <div className="flex gap-1.5">
            <dt className="text-warmgrey">Rate of</dt>
            <dd>{formatRateDate(snapshot.date)}</dd>
          </div>
        ) : null}
      </dl>

      <table className="w-full">
        <thead>
          <tr className="border-y border-ink/70 text-left text-xs">
            {photos ? (
              <th className="w-14">
                <span className="sr-only">Photo</span>
              </th>
            ) : null}
            <th className="py-1.5 font-semibold">Purity</th>
            <th className="py-1.5 font-semibold">Weight</th>
            <th className="py-1.5 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        {lines.map((line) => (
          <tbody key={line.product.sku} className="border-b border-gold/40">
            <tr>
              {photos ? (
                <td rowSpan={2} className="py-3 pr-3 align-top">
                  <img
                    src={sizedImage(line.product.images[0] ?? "", 120)}
                    alt=""
                    decoding="async"
                    className="h-12 w-12 rounded-sm object-cover"
                  />
                </td>
              ) : null}
              <td colSpan={3} className="pt-3 font-medium leading-snug">
                {line.product.name}
              </td>
            </tr>
            <tr className="nums">
              <td className="pb-3 pt-1 text-warmgrey">{line.product.karat}</td>
              <td className="pb-3 pt-1 text-warmgrey">
                {formatGrams(listedWeightG(line.product))}
              </td>
              <td className="pb-3 pt-1 text-right">{lineTotal(line).toLocaleString("en-US")}</td>
            </tr>
          </tbody>
        ))}
      </table>

      <dl className="nums">
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-warmgrey">{receiving ? RECEIVING[receiving] : "Delivery"}</dt>
          <dd className="text-right">
            {receiving === "collect" ? "Free" : "Confirmed on WhatsApp"}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-t border-ink/70 pt-3">
          <dt className="font-semibold">Total</dt>
          <dd className="text-xl font-semibold text-primary">{formatPKR(orderTotal(lines))}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-warmgrey">Final price at the rate on the day you buy.</p>
    </section>
  );
}
