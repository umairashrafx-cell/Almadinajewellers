import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BRIDGE_TIMEOUT_MS,
  bareBridge,
  bridgeClient,
  bridgedPreferences,
  type NativeBridge,
} from "./bare-bridge";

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

describe("bridgeClient", () => {
  it("is one client per bridge, so two plugins do not fight over onmessage", async () => {
    const { bridge } = fakeNative(new Map([["k", "v"]]));

    const client = bridgeClient(bridge);
    expect(bridgeClient(bridge)).toBe(client);

    // Preferences made afterwards still hears its replies.
    const prefs = bridgedPreferences(bridge);
    expect(await prefs.get({ key: "k" })).toEqual({ value: "v" });
  });

  it("gives a call that waits on a person its own, longer patience", async () => {
    vi.useFakeTimers();
    const sent: string[] = [];
    const bridge: NativeBridge = { onmessage: null, postMessage: (m) => void sent.push(m) };
    const client = bridgeClient(bridge);

    let answered = false;
    const asking = client.call("PushNotifications", "requestPermissions", {}, 60_000).then(() => {
      answered = true;
    });

    await vi.advanceTimersByTimeAsync(BRIDGE_TIMEOUT_MS * 2);
    const { callbackId } = JSON.parse(sent[0] ?? "{}") as { callbackId: string };
    bridge.onmessage?.({
      data: JSON.stringify({ callbackId, success: true, data: { receive: "granted" } }),
    });
    await asking;
    expect(answered).toBe(true);
  });

  it("hears an event every time it happens, until removed", async () => {
    const sent: Array<{ callbackId: string; methodName: string; options: unknown }> = [];
    const bridge: NativeBridge = {
      onmessage: null,
      postMessage: (m) => void sent.push(JSON.parse(m) as (typeof sent)[number]),
    };
    const client = bridgeClient(bridge);
    const heard: unknown[] = [];

    const handle = client.listen("PushNotifications", "registration", (data) => heard.push(data));
    expect(sent[0]).toMatchObject({
      methodName: "addListener",
      options: { eventName: "registration" },
    });

    const id = sent[0]?.callbackId;
    const event = (value: string) =>
      bridge.onmessage?.({
        data: JSON.stringify({ callbackId: id, success: true, save: true, data: { value } }),
      });

    event("one");
    event("two");
    expect(heard).toEqual([{ value: "one" }, { value: "two" }]);

    await handle.remove();
    // Fire and forget, the way native-bridge.js sends a call nobody waits on.
    expect(sent[1]).toMatchObject({
      callbackId: "-1",
      methodName: "removeListener",
      options: { eventName: "registration", callbackId: id },
    });

    event("three");
    expect(heard).toHaveLength(2);
  });
});
