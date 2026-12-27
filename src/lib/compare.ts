import type { Product } from "@/data/products";

/**
 * The compare list: which pieces are being held side by side right now.
 *
 * A module-level store read through useSyncExternalStore, the same shape as
 * lib/wishlist.ts, so the card's compare button, the tray along the bottom and
 * the table all see one list without a provider around them.
 *
 * It is NOT kept anywhere. The wishlist and the cart survive a reload because
 * they are decisions — this is a glance, made and finished inside one visit to
 * the grid, and a tray that came back three days later with four pieces in it
 * would be clutter rather than a service. Nothing here touches localStorage or
 * Capacitor Preferences, which is also why it needs none of the two-origin
 * machinery the other two carry.
 *
 * It holds whole pieces rather than SKUs, which is the one place it differs
 * from the wishlist. The wishlist stores SKUs because it has to survive a
 * reload and a stored product would go stale; this list dies with the page, so
 * the card can simply hand over the piece it already has and the tray needs no
 * second trip to the catalogue to draw a thumbnail.
 */

/**
 * How many pieces fit in the table.
 *
 * Four columns of purity, weight, stones and price is what a phone can show
 * without the figures turning into a column of broken words, and more than
 * four pieces is not a comparison any more.
 */
export const MAX_COMPARE = 4;

/** The same array for the server render and the first client render. */
const BLANK: readonly Product[] = [];

let state: readonly Product[] = BLANK;
const listeners = new Set<() => void>();

function publish(next: readonly Product[]) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function snapshot(): readonly Product[] {
  return state;
}

/** Empty: a list held in memory cannot exist on a server. */
export function serverSnapshot(): readonly Product[] {
  return BLANK;
}

export function has(sku: string): boolean {
  return state.some((piece) => piece.sku === sku);
}

/**
 * Put a piece in the list, or take it out again.
 *
 * A full list refuses a fifth piece rather than dropping the oldest. Silently
 * evicting something the customer chose is the worse of the two: they tapped
 * four times and one of those taps would quietly come undone. The card reads
 * `full` and says so instead of offering the tap.
 */
export function toggle(piece: Product) {
  if (has(piece.sku)) {
    publish(state.filter((held) => held.sku !== piece.sku));
    return;
  }

  if (state.length >= MAX_COMPARE) return;
  publish([...state, piece]);
}

export function remove(sku: string) {
  if (!has(sku)) return;
  publish(state.filter((held) => held.sku !== sku));
}

export function clear() {
  if (state.length === 0) return;
  publish(BLANK);
}
