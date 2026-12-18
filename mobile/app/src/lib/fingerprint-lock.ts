import { Capacitor } from "@capacitor/core";
import { useSyncExternalStore } from "react";

import { supabase } from "@/integrations/supabase/client";

/**
 * Mera hisaab behind the phone's fingerprint, for the customer who asks, and
 * My Gold Portfolio with it, since the two open on one sign-in.
 *
 * A signed-in phone opens straight to somebody's balance, and a phone is
 * handed to children, left on counters and lent to cousins. With the lock on,
 * the book stays shut until the phone's own fingerprint check passes, or until
 * the customer types their PIN again. "The book" below means both screens:
 * one lock, opened once for both.
 *
 * What it is not: a second password on the account. The session stays on the
 * phone exactly as before; the lock is a door in front of one screen. The PIN
 * is always the way round it, so a cut finger or a new phone never locks
 * anybody out of their own book. Nothing about a fingerprint ever reaches the
 * app or the shop: Android checks it and answers yes or no.
 *
 * Once open, the book stays open until the app has been away for AWAY_MS, or
 * is closed and started again. Leaving and coming back to the screen is not
 * enough to lock it, because a lock that asks every few taps is one people
 * turn off.
 */

/** The choice, on this phone. localStorage, like lib/settings.ts: one origin. */
export const LOCK_KEY = "amj:ledger-lock";

/** How long the app may sit in the background before the book locks again. */
export const AWAY_MS = 30_000;

/**
 * The plugin, inside a plain object: returned bare from an async function, a
 * Capacitor plugin is read for `then` and Android rejects the lookup. See
 * lib/awake.ts and lib/review.ts for the history.
 */
async function biometric() {
  const { NativeBiometric } = await import("@capgo/capacitor-native-biometric");
  return { plugin: NativeBiometric };
}

/**
 * Whether this phone can check a fingerprint now: the app as installed, a
 * sensor, and at least one finger enrolled. Face unlock counts where Android
 * offers it. False in a browser, and false rather than an error anywhere else.
 */
export async function fingerprintReady(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const { plugin } = await biometric();
    const { isAvailable } = await plugin.isAvailable({ useFallback: false });
    return isAvailable;
  } catch {
    return false;
  }
}

export type FingerprintAnswer = "ok" | "cancelled" | "locked-out" | "unavailable" | "failed";

/**
 * What a refusal from the plugin means, by its error code.
 *
 * The codes are the plugin's own (BiometricAuthError), sent as strings:
 * 15 and 16 are the prompt dismissed or timed out, 2 and 4 Android's lockout
 * after too many wrong fingers, 1, 3 and 14 no sensor or nothing enrolled.
 * Anything else, 10 included, is a finger Android did not accept.
 */
export function answerOf(code: unknown): Exclude<FingerprintAnswer, "ok"> {
  switch (String(code)) {
    case "15":
    case "16":
      return "cancelled";
    case "2":
    case "4":
      return "locked-out";
    case "1":
    case "3":
    case "14":
      return "unavailable";
    default:
      return "failed";
  }
}

/** True while Android's prompt is up, which pauses the app underneath it. */
let asking = false;

/** Shows Android's fingerprint prompt and says how it went. Never throws. */
export async function checkFingerprint(prompt: {
  title: string;
  cancel: string;
}): Promise<FingerprintAnswer> {
  if (!Capacitor.isNativePlatform()) return "unavailable";
  asking = true;
  try {
    const { plugin } = await biometric();
    await plugin.verifyIdentity({
      title: prompt.title,
      negativeButtonText: prompt.cancel,
      maxAttempts: 5,
    });
    return "ok";
  } catch (error) {
    return answerOf((error as { code?: unknown } | null)?.code);
  } finally {
    asking = false;
    awaySince = null;
  }
}

export type PinAnswer = "ok" | "wrong" | "too-many" | "signed-out";

/**
 * The signed-in customer's PIN, checked again: the way past the lock without a
 * fingerprint.
 *
 * It signs the same account in afresh, by the address the session already
 * carries, so it needs no phone number and cannot reach anybody else's
 * account. A wrong PIN costs here what it costs at the sign-in form, Auth's
 * rate limit included, which is what stops this being a way to guess one.
 */
export async function confirmPin(pin: string): Promise<PinAnswer> {
  const { data } = await supabase.auth.getSession();
  const email = data.session?.user.email;
  if (!email) return "signed-out";

  const { error } = await supabase.auth.signInWithPassword({ email, password: pin });
  if (!error) return "ok";
  return /rate limit|too many/i.test(error.message) ? "too-many" : "wrong";
}

// ---------------------------------------------------------------------------
// The lock itself
// ---------------------------------------------------------------------------

export type LedgerLock = {
  /** The customer asked for the lock on this phone. */
  wanted: boolean;
  /** The book has been opened since the app started or last came back. */
  open: boolean;
};

function stored(): boolean {
  try {
    return localStorage.getItem(LOCK_KEY) === "on";
  } catch {
    return false;
  }
}

let state: LedgerLock = { wanted: stored(), open: false };
const listeners = new Set<() => void>();

function set(next: Partial<LedgerLock>): void {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

/**
 * Turns the lock on or off on this phone.
 *
 * Turning it on leaves the book open for now: whoever just did it is the
 * customer, and asking them for a finger straight away proves nothing. The
 * caller decides what turning it off takes.
 */
export function setLockWanted(on: boolean): void {
  try {
    if (on) localStorage.setItem(LOCK_KEY, "on");
    else localStorage.removeItem(LOCK_KEY);
  } catch {
    // Storage turned off: the choice lasts until the app is closed.
  }
  set(on ? { wanted: true, open: true } : { wanted: false });
}

/** The fingerprint or the PIN has just been given. */
export function openBook(): void {
  set({ open: true });
}

/** Shuts the book until the next fingerprint or PIN. */
export function shutBook(): void {
  set({ open: false });
}

export function readLock(): LedgerLock {
  return state;
}

export function useLedgerLock(): LedgerLock {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    readLock,
    readLock,
  );
}

/**
 * Locking again after the app has been away.
 *
 * Two signals, because neither is certain on every phone: the page's own
 * visibility, and the "pause" and "resume" events Capacitor sends when the
 * activity underneath pauses. Android's fingerprint prompt is itself an
 * activity that pauses the app, so the time spent in it is not counted —
 * otherwise a slow finger would lock the book it was opening.
 */
let awaySince: number | null = null;

export function wentAway(now = Date.now()): void {
  if (!asking && awaySince === null) awaySince = now;
}

export function cameBack(now = Date.now()): void {
  if (awaySince !== null && now - awaySince >= AWAY_MS) shutBook();
  awaySince = null;
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) wentAway();
    else cameBack();
  });
  document.addEventListener("pause", () => wentAway());
  document.addEventListener("resume", () => cameBack());
}
