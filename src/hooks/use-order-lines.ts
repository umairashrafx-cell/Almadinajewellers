import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { useCart } from "@/hooks/use-cart";
import { fetchProductsBySkus } from "@/lib/catalogue";
import type { OrderLine } from "@/lib/orders";

/**
 * The cart with its pieces and today's prices, for the cart and the checkout.
 */
export function useOrderLines() {
  const { lines, ready, keepOnly } = useCart();
  const skus = useMemo(() => lines.map((l) => l.sku), [lines]);

  const { data: products, isPending } = useQuery({
    queryKey: ["cart", skus],
    queryFn: () => fetchProductsBySkus(skus),
    enabled: skus.length > 0,
  });

  /**
   * Cart lines resolved against the live catalogue. A piece withdrawn since it
   * was added simply drops out rather than ordering something that no longer
   * exists at a price nobody can honour.
   */
  const orderLines: OrderLine[] = useMemo(() => {
    if (!products) return [];
    return lines.flatMap((line) => {
      const product = products.find((p) => p.sku === line.sku);
      if (!product) return [];
      return [
        {
          product,
          quantity: line.quantity,
          unitPricePkr: product.salePricePkr ?? product.pricePkr,
        },
      ];
    });
  }, [lines, products]);

  /**
   * Once the catalogue has answered, forget anything it does not sell any more.
   * Without this the header badge keeps counting a withdrawn piece that the
   * cart itself no longer lists.
   *
   * Not before the cart is `ready`. Inside the app the list is this origin's
   * guess until Preferences answers, and pruning a guess would write the
   * pruned version to the store both halves read — see lib/cart.ts. The query
   * above is keyed on the cart's SKUs, so a cart that changes when Preferences
   * lands brings `products` round again and this runs then.
   */
  useEffect(() => {
    if (!products || !ready) return;
    keepOnly(products.map((p) => p.sku));
  }, [products, ready, keepOnly]);

  return {
    orderLines,
    /** How many pieces were chosen, before the catalogue has said which exist. */
    chosen: skus.length,
    /*
     * Not `ready` counts as loading too. Inside the app the list is this
     * origin's guess until Preferences answers, and a piece added on the app's
     * own screens is not in that guess: "your cart is empty" would flash up
     * and then be taken back.
     */
    loading: !ready || (skus.length > 0 && isPending),
  };
}
