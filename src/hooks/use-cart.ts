import { useCallback, useMemo, useSyncExternalStore } from "react";

import {
  MAX_QUANTITY,
  add,
  clear,
  keepOnly,
  remove,
  serverSnapshot,
  setQuantity,
  snapshot,
  subscribe,
} from "@/lib/cart";

/**
 * React's view of the cart.
 *
 * All of the thinking is in lib/cart.ts — where the cart is kept, and why
 * that differs inside the Android app. This is only the binding, and
 * useSyncExternalStore is what keeps the header badge, the cart page and a
 * product page's button in step with it. The server snapshot is empty, so SSR
 * and the first client render agree about a cart that only exists on the
 * device.
 */
export function useCart() {
  const { lines, ready } = useSyncExternalStore(subscribe, snapshot, serverSnapshot);

  const has = useCallback((sku: string) => lines.some((line) => line.sku === sku), [lines]);

  const count = useMemo(() => lines.reduce((n, line) => n + line.quantity, 0), [lines]);

  return {
    lines,
    ready,
    add,
    setQuantity,
    remove,
    clear,
    keepOnly,
    has,
    count,
    maxQuantity: MAX_QUANTITY,
  };
}
