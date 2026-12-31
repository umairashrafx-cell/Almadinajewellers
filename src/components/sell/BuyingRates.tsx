import { SELL_PURITIES, buyingRateFor, type RateSnapshot } from "@/lib/rates";

/** What a customer brings to sell is jewellery. The calculator prices 24K. */
const PURITIES = SELL_PURITIES.filter((purity) => purity !== "24K");

const money = (n: number) => `Rs. ${n.toLocaleString("en-US")}`;

/**
 * What the shop pays today, each purity at its own rate, before kaat.
 *
 * buyingRateFor is what the sell calculator prices with, so the card and the
 * estimate under it cannot quote two figures for one purity. With nothing
 * published it says so and offers to send the figure.
 */
export function BuyingRates({ snapshot }: { snapshot: RateSnapshot }) {
  const rates = PURITIES.flatMap((purity) => buyingRateFor(snapshot, purity) ?? []);

  if (rates.length === 0) {
    return (
      <p className="mt-6 type-sub border-y border-gold/30 py-6 text-primary">
        Ask us for today&rsquo;s figure — we will send it on WhatsApp.
      </p>
    );
  }

  return (
    <>
      <table className="nums mt-6 w-full border-y border-gold/30 text-left">
        <thead className="text-sm text-ink/75">
          <tr>
            <th scope="col" className="pb-2 pt-4 font-normal">
              Purity
            </th>
            <th scope="col" className="pb-2 pt-4 text-right font-normal">
              Per tola
            </th>
            <th scope="col" className="pb-2 pt-4 text-right font-normal">
              Per gram
            </th>
          </tr>
        </thead>
        <tbody>
          {rates.map((rate) => (
            <tr key={rate.karat} className="border-t border-gold/20">
              <th scope="row" className="py-3 text-lg font-semibold text-primary">
                {rate.karat}
              </th>
              <td className="py-3 text-right text-lg font-semibold text-primary">
                {money(rate.perTola)}
              </td>
              <td className="py-3 text-right text-base text-ink">{money(rate.perGram)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm text-ink/75">
        21K and 18K are worked from today&rsquo;s pathor rate.
      </p>
    </>
  );
}
