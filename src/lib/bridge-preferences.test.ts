import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BRIDGE_TIMEOUT_MS,
  bareBridge,
  bridgedPreferences,
  type NativeBridge,
} from "./bridge-preferences";

/**
 * Preferences spoken straight to Capacitor's native side, as the website's
 * half of the Android app has to.
 *
 * The fake below answers the way the native side does: a JSON reply carrying
 * the caller's callbackId, delivered later rather than inside postMessage.
 * The message shapes are Capacitor 8's (native-bridge.js and
 * MessageHandler.java); a test reading them from this repo's source could
 * not notice them changing, so they are written out.
 */
type Sent = { callbackId: string; pluginId: string; methodName: string; options: never };

function fakeNative(store = new Map<string, string>()) {
  const sent: Sent[] = [];

  const bridge: NativeBridge = {
    onmessage: null,
    postMessage(message: string) {
      const call = JSON.parse(message) as Sent & {
        options: { key: string; value?: string };
      };
      sent.push(call);

      setTimeout(() => {
        const { key, value } = call.options;
        let data: unknown = {};
        if (call.methodName === "get") data = { value: store.has(key) ? store.get(key) : null };
        if (call.methodName === "set") store.set(key, value ?? "");
        if (call.methodName === "remove") store.delete(key);

        bridge.onmessage?.({
          data: JSON.stringify({
            callbackId: call.callbackId,
            pluginId: call.pluginId,
            methodName: call.methodName,
            success: true,
            data,
          }),
        });
      }, 0);
    },
  };

  return { bridge, sent, store };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("bareBridge", () => {
  it("finds nothing in a browser", () => {
    expect(bareBridge({})).toBeNull();
    expect(bareBridge(null)).toBeNull();
  });

  it("leaves the app's own origin to the real plugin", () => {
    // native-bridge.js was injected there, and set up nativePromise.
    const win = {
      androidBridge: { postMessage: () => {} },
      Capacitor: { nativePromise: () => Promise.resolve() },
    };
    expect(bareBridge(win)).toBeNull();
  });

  it("finds the bridge on an origin the script never reached", () => {
    const androidBridge = { postMessage: () => {} };
    expect(bareBridge({ androidBridge, Capacitor: {} })).toBe(androidBridge);
    expect(bareBridge({ androidBridge })).toBe(androidBridge);
  });

  it("ignores something that is not a bridge", () => {
    expect(bareBridge({ androidBridge: {} })).toBeNull();
  });
});

describe("bridgedPreferences", () => {
  it("sets, gets and removes, in Capacitor's own message format", async () => {
    const { bridge, sent, store } = fakeNative();
    const prefs = bridgedPreferences(bridge);

    await prefs.set({ key: "amj:cart", value: "[1]" });
    expect(store.get("amj:cart")).toBe("[1]");
    expect(await prefs.get({ key: "amj:cart" })).toEqual({ value: "[1]" });

    await prefs.remove({ key: "amj:cart" });
    expect(store.has("amj:cart")).toBe(false);

    expect(sent.map((call) => [call.pluginId, call.methodName])).toEqual([
      ["Preferences", "set"],
      ["Preferences", "get"],
      ["Preferences", "remove"],
    ]);
    expect(new Set(sent.map((call) => call.callbackId)).size).toBe(3);
  });

  it("answers null for a key that was never written", async () => {
    const prefs = bridgedPreferences(fakeNative().bridge);
    expect(await prefs.get({ key: "amj:cart" })).toEqual({ value: null });
  });

  it("keeps calls in flight together apart by callbackId", async () => {
    const store = new Map([
      ["a", "1"],
      ["b", "2"],
    ]);
    const prefs = bridgedPreferences(fakeNative(store).bridge);

    const [a, b] = await Promise.all([prefs.get({ key: "a" }), prefs.get({ key: "b" })]);
    expect([a.value, b.value]).toEqual(["1", "2"]);
  });

  it("rejects with the native side's message when the call fails", async () => {
    const bridge: NativeBridge = {
      onmessage: null,
      postMessage(message) {
        const { callbackId } = JSON.parse(message) as { callbackId: string };
        setTimeout(() =>
          bridge.onmessage?.({
            data: JSON.stringify({ callbackId, success: false, error: { message: "No space" } }),
          }),
        );
      },
    };

    await expect(bridgedPreferences(bridge).set({ key: "k", value: "v" })).rejects.toThrow(
      "No space",
    );
  });

  it("gives up on a reply that never comes, rather than holding the cart up", async () => {
    vi.useFakeTimers();
    const bridge: NativeBridge = { onmessage: null, postMessage: () => {} };

    const read = bridgedPreferences(bridge).get({ key: "amj:cart" });
    const settled = expect(read).rejects.toThrow("had no answer");
    await vi.advanceTimersByTimeAsync(BRIDGE_TIMEOUT_MS);
    await settled;
  });

  it("rejects at once when the bridge refuses the message", async () => {
    const bridge: NativeBridge = {
      onmessage: null,
      postMessage: () => {
        throw new Error("gone");
      },
    };

    await expect(bridgedPreferences(bridge).get({ key: "k" })).rejects.toThrow("gone");
  });

  it("hands on a reply that is not its own", async () => {
    const seen: unknown[] = [];
    const { bridge } = fakeNative();
    bridge.onmessage = (event) => seen.push(event.data);

    bridgedPreferences(bridge);
    bridge.onmessage?.({ data: JSON.stringify({ callbackId: "someone-else", success: true }) });
    bridge.onmessage?.({ data: "not json" });

    expect(seen).toHaveLength(2);
  });

  it("hears replies through Capacitor.fromNative on an old WebView", async () => {
    // No message listener there: the native side calls fromNative instead.
    const capacitor: { fromNative?: (reply: unknown) => void } = {};
    const bridge: NativeBridge = {
      postMessage(message) {
        const { callbackId } = JSON.parse(message) as { callbackId: string };
        setTimeout(() =>
          capacitor.fromNative?.({ callbackId, success: true, data: { value: "kept" } }),
        );
      },
    };

    const prefs = bridgedPreferences(bridge, capacitor);
    expect(await prefs.get({ key: "amj:cart" })).toEqual({ value: "kept" });
  });

  it("does not take over a fromNative that is already there", () => {
    const fromNative = () => {};
    const capacitor = { fromNative };

    bridgedPreferences(fakeNative().bridge, capacitor);
    expect(capacitor.fromNative).toBe(fromNative);
  });
});
