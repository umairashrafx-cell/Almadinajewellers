import { preferences } from "./app-storage";

/**
 * The cart: which pieces somebody means to order, and where that list lives.
 *
 * A module-level store rather than a context, so the header count, the cart
 * page and a product page's button stay in step without a provider around
 * them. React binds to it through useSyncExternalStore in hooks/use-cart.ts;
 * nothing in this file knows about React, which is also what makes it
 * testable.
 *
 * Only the SKU and a quantity are kept. Names, weights and prices are looked
 * up from the catalogue when the cart is rendered, so a piece that was
 * re-priced, renamed or withdrawn after it was added cannot show a stale
 * figure — which matters here more than it would elsewhere, because prices
 * move with the gold rate every day.
 *
 * Where the list is kept is the wishlist's story over again, and deliberately
 * so: in a browser it is localStorage and that is all; inside the Android app
 * it is also Capacitor Preferences, and Preferences is the source of truth.
 * The app is two origins in one WebView and they cannot read each other's
 * localStorage, so without this a piece added on the app's own piece sheet
 * would be invisible on the website's cart page — which is the only page in
 * the app that can finish an order. lib/wishlist.ts carries the full
 * reasoning, including why letting Preferences win is what makes a removal
 * stick rather than merging the two lists.
 */
const KEY = "amj:cart";

/**
 * Set on the website's half of the app once its cart has been joined to the
 * app's. See the `bridged` branch in hydrate.
 */
const JOINED = "amj:cart:joined";

export type CartLine = { sku: string; quantity: number };

export type Cart = {
  lines: CartLine[];
  /**
   * Whether the list above is the real one yet.
   *
   * In a browser this is true almost at once. Inside the app the real list
   * comes from Preferences, which is asynchronous, so until it answers the
   * list is only this origin's best guess — and `keepOnly` must not prune a
   * guess, because the pruned list would be written to Preferences and could
   * drop a line the other half had just added.
   */
  ready: boolean;
};

/**
 * One of each piece, never more.
 *
 * Every SKU is one piece in the case, not a design the shop keeps in stock:
 * when it sells, the admin marks that piece sold and it leaves the site. So
 * "two of these" asks for a piece that does not exist. A line read from
 * storage with more (written before this, when the cap was 20) is read as
 * one, and the order sends one.
 *
 * The quantity stays in the line and in the order, because the orders table,
 * the shop's notification and older copies of the app all expect it.
 */
export const MAX_QUANTITY = 1;

/**
 * The same object for the server render and for the first client render, so
 * hydration compares identical snapshots.
 */
const BLANK: Cart = { lines: [], ready: false };

let state: Cart = BLANK;
let hydrated = false;
const listeners = new Set<() => void>();

/**
 * How many times the list has been written since the page loaded.
 *
 * The read of Preferences takes a moment, and a piece added inside that
 * moment would otherwise be undone by a read that began before it. The
 * hydrate notes this counter before it starts and drops its own result if the
 * number moved.
 */
let writes = 0;

function clean(value: unknown): CartLine[] | null {
  if (!Array.isArray(value)) return null;

  return value
    .filter(
      (v): v is CartLine =>
        typeof v === "object" && v !== null && typeof v.sku === "string" && v.sku.length > 0,
    )
    .map((v) => ({
      sku: v.sku,
      quantity: Math.min(MAX_QUANTITY, Math.max(1, Math.floor(Number(v.quantity) || 1))),
    }));
}

/** null for "never written" and for anything unreadable; the two are one case. */
function parse(raw: string | null): CartLine[] | null {
  if (raw === null) return null;

  try {
    return clean(JSON.parse(raw));
  } catch {
    return null;
  }
}

function joinedBefore(): boolean {
  try {
    return localStorage.getItem(JOINED) === "1";
  } catch {
    return false;
  }
}

function markJoined() {
  try {
    localStorage.setItem(JOINED, "1");
  } catch {
    // Then it is joined again next time, which adds nothing: the two agree.
  }
}

/** The app's lines first, then any this origin has that the app does not. */
export function joinLines(stored: CartLine[], local: CartLine[]): CartLine[] {
  const have = new Set(stored.map((line) => line.sku));
  return [...stored, ...local.filter((line) => !have.has(line.sku))];
}

function readLocal(): CartLine[] {
  try {
    return parse(localStorage.getItem(KEY)) ?? [];
  } catch {
    // Private-mode localStorage throws on access. An empty cart is fine.
    return [];
  }
}

function writeLocal(lines: CartLine[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    // Nothing to do; the in-memory cart still works for this session.
  }
}

/**
 * Preferences writes, queued one behind another, so that two taps in quick
 * succession land in the order they were made rather than in the order their
 * native calls happen to settle.
 */
let writing: Promise<void> = Promise.resolve();

function queueWrite(lines: CartLine[]) {
  writing = writing.then(async () => {
    try {
      const prefs = await preferences();
      if (!prefs) return;
      await prefs.plugin.set({ key: KEY, value: JSON.stringify(lines) });
    } catch {
      // Inside the app this is the copy the other half reads, so losing it
      // means the two disagree until the next change. The cart in front of
      // them is still correct, which is not worth interrupting anybody over.
    }
  });
}

function save(lines: CartLine[]) {
  writeLocal(lines);
  queueWrite(lines);
}

function same(a: CartLine[], b: CartLine[]) {
  return (
    a.length === b.length &&
    a.every((line, i) => line.sku === b[i]?.sku && line.quantity === b[i]?.quantity)
  );
}

function publish(next: Cart) {
  state = next;
  listeners.forEach((listener) => listener());
}

/** Every change goes through here: write both copies, then tell React. */
function commit(lines: CartLine[]) {
  writes += 1;
  save(lines);
  // A tap is as settled as the cart gets, whatever the hydrate is still doing.
  publish({ lines, ready: true });
}

/**
 * Read what was kept, and settle on it.
 *
 * It starts with this origin's localStorage, synchronously, so the header
 * badge is right on the first paint instead of filling in a moment later.
 * Inside the app that is only a guess — the other half may have changed the
 * cart since — so Preferences is read straight after and replaces it.
 */
function hydrate() {
  const local = readLocal();
  state = { lines: local, ready: false };

  void (async () => {
    const before = writes;
    let settled = local;

    try {
      const prefs = await preferences();

      if (prefs) {
        const { value } = await prefs.plugin.get({ key: KEY });

        // Something was added or removed while the read was in flight. That
        // is newer than a read which started before it, and has already been
        // written to both places.
        if (writes !== before) return;

        const stored = parse(value);

        if (stored === null) {
          /*
           * Never written, or written by a version of the app that kept no
           * cart. An absent key cannot mean "the cart was emptied", so
           * believing it would throw away a cart built up on the website
           * before the app had anywhere to put it. Seed it from what this
           * origin kept instead.
           */
          queueWrite(local);
        } else if (prefs.bridged && !joinedBefore()) {
          /*
           * The first time the website's half of the app has reached
           * Preferences at all. Until lib/bare-bridge.ts it never
           * could, so a piece added on the website's own pages inside the app
           * is only here. Preferences wins from now on, but not on this one
           * read, or those pieces would quietly vanish: join the two, once.
           */
          settled = joinLines(stored, local);
          if (!same(settled, stored)) queueWrite(settled);
        } else {
          settled = stored;
        }

        if (prefs.bridged) markJoined();
      }
    } catch {
      // Nothing readable. localStorage was the whole answer anyway.
    }

    if (same(settled, state.lines)) {
      publish({ lines: state.lines, ready: true });
      return;
    }

    // Put the settled list into this origin's localStorage as well, so the
    // next load's first paint guesses right and the badge does not flicker.
    writeLocal(settled);
    publish({ lines: settled, ready: true });
  })();
}

export function subscribe(listener: () => void) {
  // The first subscriber pulls the stored cart. Reading here rather than at
  // module scope keeps this file importable on the server.
  if (!hydrated) {
    hydrated = true;
    hydrate();
  }
  listeners.add(listener);

  // Another tab of the same origin changed the cart. Only the website ever
  // has two of those; inside the app each half is alone on its origin.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    publish({ lines: readLocal(), ready: state.ready });
  };
  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function snapshot(): Cart {
  return state;
}

/** Empty, and honest about not knowing yet: there is no storage on a server. */
export function serverSnapshot(): Cart {
  return BLANK;
}

export function add(sku: string, quantity = 1) {
  const existing = state.lines.find((line) => line.sku === sku);

  commit(
    existing
      ? state.lines.map((line) =>
          line.sku === sku
            ? { ...line, quantity: Math.min(MAX_QUANTITY, line.quantity + quantity) }
            : line,
        )
      : [...state.lines, { sku, quantity: Math.min(MAX_QUANTITY, Math.max(1, quantity)) }],
  );
}

export function setQuantity(sku: string, quantity: number) {
  const wanted = Math.floor(quantity);

  commit(
    wanted < 1
      ? state.lines.filter((line) => line.sku !== sku)
      : state.lines.map((line) =>
          line.sku === sku ? { ...line, quantity: Math.min(MAX_QUANTITY, wanted) } : line,
        ),
  );
}

export function remove(sku: string) {
  commit(state.lines.filter((line) => line.sku !== sku));
}

export function clear() {
  commit([]);
}

/**
 * Drops everything except the given SKUs.
 *
 * The cart page calls this once the catalogue has answered, so a piece
 * withdrawn from sale stops being counted in the header badge as well as in
 * the totals. Two rules, both of which have teeth:
 *
 * It must only be called with a *successful* catalogue response. Pruning
 * against a failed fetch would quietly empty somebody's cart.
 *
 * It does nothing until the cart is `ready`. Before that the list is this
 * origin's guess, and inside the app a pruned guess would be written to
 * Preferences — taking with it a piece the other half had just added, which
 * this origin has not heard about yet.
 */
export function keepOnly(skus: readonly string[]) {
  if (!state.ready) return;

  const keep = new Set(skus);
  // Writing unconditionally would notify subscribers on every render and spin
  // the effect that calls this.
  if (state.lines.every((line) => keep.has(line.sku))) return;

  commit(state.lines.filter((line) => keep.has(line.sku)));
}
