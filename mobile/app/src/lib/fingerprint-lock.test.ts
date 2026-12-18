import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Mera hisaab's fingerprint lock.
 *
 * The plugin mock is a Proxy that throws on any read it does not implement,
 * like a real Capacitor plugin on Android, `then` included: a plugin returned
 * bare from an async function is read for `then`, and on a phone that lookup
 * rejects. With this mock the same mistake in lib/fingerprint-lock.ts makes
 * every check answer "unavailable" and the tests below fail. Please don't
 * simplify it to a plain object.
 */

let native = true;
let available = true;
let refusal: { code: string } | null = null;
let during: (() => void) | null = null;
let prompts: Array<Record<string, unknown>> = [];

function asPlugin<T extends object>(implemented: T): T {
  return new Proxy(implemented, {
    get(target, prop, receiver) {
      if (prop in target) return Reflect.get(target, prop, receiver);
      throw new Error(`"NativeBiometric.${String(prop)}()" is not implemented on android`);
    },
  });
}

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => native },
}));

vi.mock("@capgo/capacitor-native-biometric", () => ({
  NativeBiometric: asPlugin({
    isAvailable: async () => ({ isAvailable: available, biometryType: 3 }),
    verifyIdentity: async (options: Record<string, unknown>) => {
      prompts.push(options);
      during?.();
      if (refusal) throw Object.assign(new Error("refused"), refusal);
    },
  }),
}));

const auth = {
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
};

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));

// A browser's two globals, as much of them as the module touches. The choice
// is already stored before the module loads, as on a phone that set it last week.
const stored = new Map<string, string>([["amj:ledger-lock", "on"]]);
vi.stubGlobal("localStorage", {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, String(value)),
  removeItem: (key: string) => void stored.delete(key),
});
const page = Object.assign(new EventTarget(), { hidden: false });
vi.stubGlobal("document", page);

const lock = await import("./fingerprint-lock");
const {
  AWAY_MS,
  LOCK_KEY,
  answerOf,
  cameBack,
  checkFingerprint,
  confirmPin,
  fingerprintReady,
  openBook,
  readLock,
  setLockWanted,
  shutBook,
  wentAway,
} = lock;

const PROMPT = { title: "Mera hisaab kholein", cancel: "PIN se kholein" };

beforeEach(() => {
  native = true;
  available = true;
  refusal = null;
  during = null;
  prompts = [];
  auth.getSession.mockReset();
  auth.signInWithPassword.mockReset();
});

describe("the mock", () => {
  it("throws on the read the promise machinery makes, as a real plugin does", async () => {
    const { NativeBiometric } = await import("@capgo/capacitor-native-biometric");
    expect(() => (NativeBiometric as unknown as { then: unknown }).then).toThrow(/not implemented/);
  });
});

describe("loading", () => {
  it("remembers a lock turned on before, and starts with the book shut", () => {
    expect(readLock()).toEqual({ wanted: true, open: false });
  });
});

describe("fingerprintReady", () => {
  it("is true on a phone with a finger enrolled", async () => {
    expect(await fingerprintReady()).toBe(true);
  });

  it("is false where there is no sensor or nothing enrolled", async () => {
    available = false;
    expect(await fingerprintReady()).toBe(false);
  });

  it("is false in a browser, without touching the plugin", async () => {
    native = false;
    expect(await fingerprintReady()).toBe(false);
  });
});

describe("checkFingerprint", () => {
  it("says ok when Android accepts the finger, and shows the prompt's words", async () => {
    expect(await checkFingerprint(PROMPT)).toBe("ok");
    expect(prompts).toEqual([
      { title: PROMPT.title, negativeButtonText: PROMPT.cancel, maxAttempts: 5 },
    ]);
  });

  it.each([
    ["16", "cancelled"],
    ["15", "cancelled"],
    ["4", "locked-out"],
    ["2", "locked-out"],
    ["3", "unavailable"],
    ["1", "unavailable"],
    ["10", "failed"],
  ] as const)("reads code %s as %s", async (code, answer) => {
    refusal = { code };
    expect(await checkFingerprint(PROMPT)).toBe(answer);
  });

  it("is unavailable in a browser", async () => {
    native = false;
    expect(await checkFingerprint(PROMPT)).toBe("unavailable");
    expect(prompts).toEqual([]);
  });

  it("reads a refusal with no code as a failed finger", () => {
    expect(answerOf(undefined)).toBe("failed");
  });
});

describe("confirmPin", () => {
  const session = { data: { session: { user: { email: "03001234567@customers.example" } } } };

  it("signs the same account in again, by the session's own address", async () => {
    auth.getSession.mockResolvedValue(session);
    auth.signInWithPassword.mockResolvedValue({ error: null });

    expect(await confirmPin("123456")).toBe("ok");
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: "03001234567@customers.example",
      password: "123456",
    });
  });

  it("says wrong for a wrong PIN, and too-many at Auth's rate limit", async () => {
    auth.getSession.mockResolvedValue(session);
    auth.signInWithPassword.mockResolvedValueOnce({
      error: { message: "Invalid login credentials" },
    });
    expect(await confirmPin("000000")).toBe("wrong");

    auth.signInWithPassword.mockResolvedValueOnce({
      error: { message: "Request rate limit reached" },
    });
    expect(await confirmPin("000000")).toBe("too-many");
  });

  it("tries nothing without a session", async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    expect(await confirmPin("123456")).toBe("signed-out");
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
});

describe("the lock", () => {
  it("turned on, is stored and leaves the book open for whoever turned it on", () => {
    setLockWanted(false);
    shutBook();
    setLockWanted(true);
    expect(stored.get(LOCK_KEY)).toBe("on");
    expect(readLock()).toEqual({ wanted: true, open: true });
  });

  it("turned off, forgets the choice", () => {
    setLockWanted(false);
    expect(stored.has(LOCK_KEY)).toBe(false);
    expect(readLock().wanted).toBe(false);
  });

  it("shuts after the app has been away for AWAY_MS, and not before", () => {
    openBook();
    wentAway(0);
    cameBack(AWAY_MS - 1);
    expect(readLock().open).toBe(true);

    wentAway(0);
    cameBack(AWAY_MS);
    expect(readLock().open).toBe(false);
  });

  it("does not count the time spent in Android's own prompt as away", async () => {
    openBook();
    during = () => wentAway(0);
    await checkFingerprint(PROMPT);
    cameBack(AWAY_MS * 10);
    expect(readLock().open).toBe(true);
  });

  it("listens to the page being hidden and shown", () => {
    vi.useFakeTimers();
    try {
      openBook();
      page.hidden = true;
      page.dispatchEvent(new Event("visibilitychange"));
      vi.advanceTimersByTime(AWAY_MS);
      page.hidden = false;
      page.dispatchEvent(new Event("visibilitychange"));
      expect(readLock().open).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("listens to Capacitor's pause and resume", () => {
    vi.useFakeTimers();
    try {
      openBook();
      page.dispatchEvent(new Event("pause"));
      vi.advanceTimersByTime(AWAY_MS);
      page.dispatchEvent(new Event("resume"));
      expect(readLock().open).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
