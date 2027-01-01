import { createFileRoute } from "@tanstack/react-router";

import { GoldCalculatorPage } from "@/components/sell/GoldCalculatorPage";

import { FALLBACK_SNAPSHOT, fetchRateSnapshot } from "@/lib/rates";
import { SITE } from "@/lib/site";

const PATH = "/gold-calculator";

export const Route = createFileRoute("/gold-calculator")({
  // Server-side, so the rate is in the HTML. The fallback has no date, and the
  // calculator says the rate is not in rather than pricing anything from it.
  loader: async () => ({
    snapshot: await fetchRateSnapshot().catch(() => FALLBACK_SNAPSHOT),
  }),
  head: () => {
    const title = `Gold Calculator — Gold Price by Weight at Today's Rate · ${SITE.name}`;
    const description =
      "Work out the price of gold in Pakistani rupees by weight and purity, in grams or tola, at today's gold rate in Mandi Bahauddin. 24K, 23.65K, 22K or any karat you type.";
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
  component: GoldCalculator,
});

function GoldCalculator() {
  const { snapshot } = Route.useLoaderData();
  return <GoldCalculatorPage snapshot={snapshot} mode="gold" />;
}
