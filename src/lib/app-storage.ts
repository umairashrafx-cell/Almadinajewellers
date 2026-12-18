/**
 * The one store both halves of the Android app can see.
 *
 * The app is two origins in one WebView — the bundled screens on
 * https://localhost and the website on www.almadinajeweller.com — and two
 * origins cannot read each other's localStorage. Capacitor Preferences
 * belongs to the app rather than to an origin, so anything that has to agree
 * across that line is kept here as well: the wishlist, and the cart.
 *
 * This file is only the lookup. Each store decides for itself what to write
 * and which copy wins; lib/wishlist.ts carries that reasoning in full and
 * lib/cart.ts follows it.
 */

import { bareBridge, bridgedPreferences, type KeyValueStore } from "./bridge-preferences";

/**
 * What a store gets back. `bridged` is true on the website's half of the app,
 * where Preferences is reached by hand (lib/bridge-preferences.ts) -- and
 * where, until that was so, nothing this origin wrote ever reached it.
 */
export type AppPreferences = { plugin: KeyValueStore; bridged: boolean };

/**
 * Preferences, but only inside the app, and only looked up once.
 *
 * Both imports are dynamic so a browser never pays for a plugin it has no use
 * for. null covers every way of not having one — a browser, or an import that
 * failed — because they come to the same thing to a caller: localStorage is
 * all there is.
 */
async function resolvePreferences(): Promise<AppPreferences | null> {
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) return null;

    /*
     * The website inside the app: native, but without Capacitor's bridge
     * script, so the plugin below could only ever reject. Talk to the native
     * side directly instead. lib/bridge-preferences.ts has the whole story.
     */
    const bridge = bareBridge(window);
    if (bridge) return { plugin: bridgedPreferences(bridge, Capacitor), bridged: true };

    const { Preferences } = await import("@capacitor/preferences");

    /*
     * Wrapped, and that wrapper is the whole point.
     *
     * Capacitor's plugin objects are Proxies that turn any property read into
     * a call to a native method of that name. Returning one straight out of an
     * async function hands it to the promise machinery, which asks every
     * resolved value whether it is a thenable — and that read of `.then` became
     * a native call, so Android answered
     *
     *     "Preferences.then()" is not implemented on android
     *
     * and this lookup rejected. Every caller catches and carries on with
     * localStorage, so nothing broke loudly: the app simply stopped writing the
     * one store both halves can see, and the wishlist went back to being
     * per-origin without a word. It passed every test and every browser check,
     * because a browser returns null above before it ever touches the proxy,
     * and only showed up in logcat on a device.
     *
     * A plain object is not thenable, so the plugin travels inside one.
     */
    return { plugin: Preferences, bridged: false };
  } catch {
    return null;
  }
}

let resolving: ReturnType<typeof resolvePreferences> | undefined;

/** The one lookup, shared by every store and by every write after the first. */
export function preferences() {
  resolving ??= resolvePreferences();
  return resolving;
}
