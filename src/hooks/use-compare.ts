import { useCallback, useSyncExternalStore } from "react";

import {
  MAX_COMPARE,
  clear,
  remove,
  serverSnapshot,
  snapshot,
  subscribe,
  toggle,
} from "@/lib/compare";

/**
 * React's view of the compare list.
 *
 * All of the thinking is in lib/compare.ts, including why this one is not
 * stored anywhere and why it holds whole pieces. This is only the binding.
 */
export function useCompare() {
  const pieces = useSyncExternalStore(subscribe, snapshot, serverSnapshot);

  const has = useCallback((sku: string) => pieces.some((held) => held.sku === sku), [pieces]);

  return {
    pieces,
    has,
    toggle,
    remove,
    clear,
    full: pieces.length >= MAX_COMPARE,
    max: MAX_COMPARE,
  };
}
