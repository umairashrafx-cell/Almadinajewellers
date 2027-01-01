import { createFileRoute } from "@tanstack/react-router";

import { GoldCalculatorPage } from "@/components/sell/GoldCalculatorPage";

import { FALLBACK_SNAPSHOT, fetchRateSnapshot } from "@/lib/rates";
import { SITE } from "@/lib/site";

const PATH = "/cash-to-gold";

export const Route = createFileRoute("/cash-to-gold")({
  // Server-side, so the rate is in the HTML. The fallback has no date, and the
  // calculator says the rate is not in rather than pricing anything from it.
  loader: async () => ({
    snapshot: await fetchRateSnapshot().catch(() => FALLBACK_SNAPSHOT),
  }),
  head: () => {
    const title = `Cash to Gold Calculator — How Much Gold Your Money Buys · ${SITE.name}`;
    const description =
      "Enter an amount in rupees to see how much gold it buys, in grams and tola, at today's gold rate in Mandi Bahauddin or at a rate you enter yourself.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: `${SITE.origin}${PATH}` },
      ],
      links: [{ rel: "canonical", href: `${SITE.origin}${PATH}` }],
    };
  },
  component: CashToGold,
});

function CashToGold() {
  const { snapshot } = Route.useLoaderData();
  return <GoldCalculatorPage snapshot={snapshot} mode="cash" />;
}
