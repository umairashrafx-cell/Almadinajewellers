import type { Product } from "@/data/products";
import { formatGrams } from "@/lib/site";
import { listedWeightG } from "@/lib/pricing";
import { cn } from "@/lib/utils";

/**
 * What a piece is, in the order the counter says it: purity, weight, stones.
 *
 * One component, so the card, the bridal rail and search all say it the same
 * way, and set apart by space rather than by dots: a piece with no stones used
 * to read "0.365 g ·" with nothing after it.
 */
export function SpecLine({ product, className }: { product: Product; className?: string }) {
  return (
    <p className={cn("nums flex flex-wrap gap-x-3 gap-y-0.5 text-[13px]", className)}>
      <bdi className="font-semibold">{product.karat}</bdi>
      <bdi>{formatGrams(listedWeightG(product))}</bdi>
      {product.stones ? <bdi>{product.stones}</bdi> : null}
    </p>
  );
}
