import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Product } from "@/data/products";
import { MAX_COMPARE, clear, has, remove, snapshot, subscribe, toggle } from "@/lib/compare";

/**
 * The compare list.
 *
 * Two things here are worth pinning rather than trusting. The first is that a
 * full list refuses the next piece instead of quietly dropping the oldest one
 * — the customer tapped four times and none of those taps may come undone
 * behind their back. The second is that every change tells its subscribers,
 * because the tray, the table and three buttons on every card are all reading
 * the same store and a silent write would leave them disagreeing.
 */

function piece(sku: string): Product {
  return {
    id: sku,
    sku,
    name: `Piece ${sku}`,
    slug: `piece-${sku}`,
    category: "Rings",
    metal: "gold",
    karat: "22K",
    grossWeightG: 10,
    stones: "None",
    pricePkr: 100000,
    images: ["a.webp", "b.webp"],
  };
}

const skus = () => snapshot().map((held) => held.sku);

beforeEach(() => {
  clear();
});

describe("the compare list", () => {
  it("starts empty", () => {
    expect(snapshot()).toEqual([]);
  });

  it("holds a piece, and lets go of it when tapped again", () => {
    toggle(piece("A"));
    expect(skus()).toEqual(["A"]);
    expect(has("A")).toBe(true);

    toggle(piece("A"));
    expect(skus()).toEqual([]);
    expect(has("A")).toBe(false);
  });

  it("keeps the pieces in the order they were picked", () => {
    toggle(piece("A"));
    toggle(piece("B"));
    toggle(piece("C"));

    expect(skus()).toEqual(["A", "B", "C"]);
  });

  /*
   * The one that matters. A fifth piece is refused; it does NOT push the
   * first one out.
   */
  it("refuses a piece past the limit rather than evicting the oldest", () => {
    for (let n = 0; n < MAX_COMPARE; n += 1) toggle(piece(`P${n}`));
    expect(skus()).toHaveLength(MAX_COMPARE);

    toggle(piece("LATE"));

    expect(skus()).toHaveLength(MAX_COMPARE);
    expect(has("LATE")).toBe(false);
    expect(has("P0")).toBe(true);
  });

  it("still lets a held piece out of a full list", () => {
    for (let n = 0; n < MAX_COMPARE; n += 1) toggle(piece(`P${n}`));

    toggle(piece("P1"));

    expect(has("P1")).toBe(false);
    expect(skus()).toHaveLength(MAX_COMPARE - 1);
  });

  it("removes a piece by sku, and ignores one it is not holding", () => {
    toggle(piece("A"));
    toggle(piece("B"));

    remove("A");
    expect(skus()).toEqual(["B"]);

    remove("NOPE");
    expect(skus()).toEqual(["B"]);
  });

  it("empties on clear", () => {
    toggle(piece("A"));
    toggle(piece("B"));

    clear();

    expect(snapshot()).toEqual([]);
  });
});

describe("what the store tells React", () => {
  it("notifies on every change, and stops once unsubscribed", () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);

    toggle(piece("A"));
    expect(listener).toHaveBeenCalledTimes(1);

    remove("A");
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    toggle(piece("B"));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  /*
   * useSyncExternalStore re-renders when the snapshot is a new object, so a
   * change that changes nothing must not publish one.
   */
  it("says nothing when the call changes nothing", () => {
    const listener = vi.fn();
    const unsubscribe = subscribe(listener);

    clear();
    remove("NOPE");

    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it("hands out a new snapshot for a change and the same one otherwise", () => {
    const before = snapshot();
    remove("NOPE");
    expect(snapshot()).toBe(before);

    toggle(piece("A"));
    expect(snapshot()).not.toBe(before);
  });
});
