import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The cart store, exercised as the two halves of the Android app.
 *
 * The same shape as wishlist.test.ts next door, and for the same reason: the
 * app is two origins that cannot see each other's localStorage, so a piece
 * added on the app's own piece sheet has to reach the website's cart page,
 * and a line removed on one half must not be resurrected by the other half's
 * stale copy. Preferences wins, except when it has never been written.
 *
 * One rule is the cart's own: `keepOnly` does nothing until the cart is
 * ready. It prunes against the catalogue, and pruning this origin's guess
 * would write the pruned list to the store both halves read.
 *
 * The key is spelled out rather than imported, because it is a contract with
 * storage that a test reading it from the source could not notice changing.
 */
const KEY = "amj:cart";

/** Whether the code under test believes it is inside the app. */
let native = false;

/** What Capacitor Preferences holds — the app's storage, outside any origin. */
let preferences = new Map<string, string>();

/** Held open to keep a Preferences read in flight while a test adds a piece. */
let gate: Promise<void> | null = null;

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => native },
}));

/**
 * Preferences, behaving the way the real plugin does: a Proxy that turns any
 * property read into a native call, so reading something it does not
 * implement throws rather than giving back undefined. lib/app-storage.ts says
 * what that cost the wishlist before it was understood.
 */
vi.mock("@capacitor/preferences", () => {
  const implemented = {
    get: async ({ key }: { key: string }) => {
      if (gate) await gate;
      return { value: preferences.has(key) ? preferences.get(key) : null };
    },
    set: async ({ key, value }: { key: string; value: string }) => {
      preferences.set(key, value);
    },
  };

  return {
    Preferences: new Proxy(implemented, {
      get(target, prop, receiver) {
        if (prop in target) return Reflect.get(target, prop, receiver);
        throw new Error(`"Preferences.${String(prop)}()" is not implemented on android`);
      },
    }),
  };
});

type Line = { sku: string; quantity: number };

/** One origin's localStorage, replaced between loads to stand for the other. */
function origin(contents?: Line[]) {
  const map = new Map<string, string>();
  if (contents) map.set(KEY, JSON.stringify(contents));

  globalThis.localStorage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: () => null,
    length: 0,
  } as unknown as Storage;

  return map;
}

/**
 * A fresh load of the store, as a new page would get. resetModules is what
 * makes each test a separate page load: the store keeps its list, its
 * hydrated flag and its write counter at module scope.
 */
async function load() {
  vi.resetModules();
  const store = await import("./cart");
  store.subscribe(() => {});
  return store;
}

beforeEach(() => {
  native = false;
  preferences = new Map();
  gate = null;
  origin();

  globalThis.window = {
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as Window & typeof globalThis;
});

describe("in a browser", () => {
  it("reads localStorage straight away, with no waiting", async () => {
    origin([{ sku: "AMJ-1", quantity: 2 }]);
    const store = await load();

    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: 2 }]);
  });

  it("saves to localStorage and never reaches for Preferences", async () => {
    const store = await load();

    store.add("AMJ-1");

    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: 1 }]);
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify([{ sku: "AMJ-1", quantity: 1 }]));
    await vi.waitFor(() => expect(preferences.size).toBe(0));
  });

  it("adds to the quantity of a piece already in the cart", async () => {
    const store = await load();

    store.add("AMJ-1");
    store.add("AMJ-1", 2);

    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: 3 }]);
  });

  it("will not go past the typo guard", async () => {
    const store = await load();

    store.add("AMJ-1", 500);
    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: store.MAX_QUANTITY }]);

    store.setQuantity("AMJ-1", 500);
    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: store.MAX_QUANTITY }]);
  });

  it("drops a line asked for fewer than one of", async () => {
    origin([{ sku: "AMJ-1", quantity: 2 }]);
    const store = await load();

    store.setQuantity("AMJ-1", 0);

    expect(store.snapshot().lines).toEqual([]);
  });

  it("ignores rubbish in storage rather than throwing", async () => {
    const kept = origin();
    kept.set(KEY, '[{"sku":"AMJ-1","quantity":2},{"nope":true},"stray"]');

    const store = await load();

    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: 2 }]);
  });
});

describe("inside the app", () => {
  beforeEach(() => {
    native = true;
  });

  it("believes Preferences over this origin's own copy", async () => {
    origin([{ sku: "AMJ-1", quantity: 1 }]);
    preferences.set(KEY, JSON.stringify([{ sku: "AMJ-2", quantity: 3 }]));

    const store = await load();

    // The first paint guesses from localStorage, which is all it has.
    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: 1 }]);

    await vi.waitFor(() => expect(store.snapshot().ready).toBe(true));
    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-2", quantity: 3 }]);
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify([{ sku: "AMJ-2", quantity: 3 }]));
  });

  it("writes an added piece to both places", async () => {
    const store = await load();
    await vi.waitFor(() => expect(store.snapshot().ready).toBe(true));

    store.add("AMJ-1");

    expect(localStorage.getItem(KEY)).toBe(JSON.stringify([{ sku: "AMJ-1", quantity: 1 }]));
    await vi.waitFor(() =>
      expect(preferences.get(KEY)).toBe(JSON.stringify([{ sku: "AMJ-1", quantity: 1 }])),
    );
  });

  /**
   * What the whole bridge is for: a piece added on the app's own piece sheet
   * has to be in the cart the website's page shows, because that page is the
   * only one in the app that can finish an order.
   */
  it("carries a piece added on the app's screens across to the website", async () => {
    origin();
    const app = await load();
    await vi.waitFor(() => expect(app.snapshot().ready).toBe(true));
    app.add("AMJ-9", 2);
    await vi.waitFor(() =>
      expect(preferences.get(KEY)).toBe(JSON.stringify([{ sku: "AMJ-9", quantity: 2 }])),
    );

    // The website half, whose own localStorage has never heard of it.
    origin();
    const website = await load();

    await vi.waitFor(() =>
      expect(website.snapshot().lines).toEqual([{ sku: "AMJ-9", quantity: 2 }]),
    );
  });

  it("keeps a removal made on the other half", async () => {
    origin([{ sku: "AMJ-1", quantity: 1 }]);
    preferences.set(KEY, JSON.stringify([{ sku: "AMJ-1", quantity: 1 }]));

    const website = await load();
    await vi.waitFor(() => expect(website.snapshot().ready).toBe(true));
    website.remove("AMJ-1");
    await vi.waitFor(() => expect(preferences.get(KEY)).toBe("[]"));

    // The app's own screens, whose origin never saw the removal.
    origin([{ sku: "AMJ-1", quantity: 1 }]);
    const app = await load();

    await vi.waitFor(() => expect(app.snapshot().ready).toBe(true));
    expect(app.snapshot().lines).toEqual([]);
    expect(localStorage.getItem(KEY)).toBe("[]");
  });

  it("seeds Preferences from localStorage when nothing was ever written", async () => {
    origin([{ sku: "AMJ-1", quantity: 2 }]);
    const store = await load();

    await vi.waitFor(() => expect(store.snapshot().ready).toBe(true));

    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: 2 }]);
    expect(preferences.get(KEY)).toBe(JSON.stringify([{ sku: "AMJ-1", quantity: 2 }]));
  });

  it("treats an unreadable Preferences value as never written", async () => {
    origin([{ sku: "AMJ-1", quantity: 1 }]);
    preferences.set(KEY, "not json at all");

    const store = await load();
    await vi.waitFor(() => expect(store.snapshot().ready).toBe(true));

    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: 1 }]);
    expect(preferences.get(KEY)).toBe(JSON.stringify([{ sku: "AMJ-1", quantity: 1 }]));
  });

  it("does not let a slow read undo an add that beat it", async () => {
    origin();
    preferences.set(KEY, "[]");

    let open: () => void = () => {};
    gate = new Promise<void>((resolve) => {
      open = resolve;
    });

    const store = await load();

    // The read is still in flight; the piece is added anyway.
    store.add("AMJ-1");
    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: 1 }]);

    open();
    await vi.waitFor(() =>
      expect(preferences.get(KEY)).toBe(JSON.stringify([{ sku: "AMJ-1", quantity: 1 }])),
    );

    // The read answered with the cart as it was before the add. The add wins.
    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: 1 }]);
  });

  /**
   * keepOnly prunes against the catalogue. Before Preferences answers, the
   * list is this origin's guess — and the piece the other half just added is
   * not in it. Pruning then would write the guess to the shared store and
   * lose that piece.
   */
  it("prunes nothing until the cart is ready", async () => {
    origin([{ sku: "GONE", quantity: 1 }]);
    preferences.set(KEY, JSON.stringify([{ sku: "AMJ-9", quantity: 1 }]));

    let open: () => void = () => {};
    gate = new Promise<void>((resolve) => {
      open = resolve;
    });

    const store = await load();

    store.keepOnly(["AMJ-9"]);
    expect(store.snapshot().lines).toEqual([{ sku: "GONE", quantity: 1 }]);
    expect(preferences.get(KEY)).toBe(JSON.stringify([{ sku: "AMJ-9", quantity: 1 }]));

    open();
    await vi.waitFor(() => expect(store.snapshot().ready).toBe(true));
    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-9", quantity: 1 }]);
  });

  it("prunes a withdrawn piece once the cart is ready", async () => {
    origin([
      { sku: "AMJ-1", quantity: 1 },
      { sku: "GONE", quantity: 1 },
    ]);
    const store = await load();
    await vi.waitFor(() => expect(store.snapshot().ready).toBe(true));

    store.keepOnly(["AMJ-1"]);

    expect(store.snapshot().lines).toEqual([{ sku: "AMJ-1", quantity: 1 }]);
    await vi.waitFor(() =>
      expect(preferences.get(KEY)).toBe(JSON.stringify([{ sku: "AMJ-1", quantity: 1 }])),
    );
  });
});
