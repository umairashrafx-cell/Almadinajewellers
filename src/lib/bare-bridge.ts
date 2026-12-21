/**
 * Capacitor's native side, spoken to by hand from the website's half of the
 * Android app.
 *
 * Inside the app the website is a second origin in the same WebView.
 * Capacitor lets that origin talk to the native side -- capacitor.config.ts
 * puts it in allowNavigation, and that list is also who may post to
 * `androidBridge` -- but it injects its own bridge script, native-bridge.js,
 * into the app's origin only. Without that script @capacitor/core still finds
 * `androidBridge`, calls the platform "android", and then has no way to reach
 * a native plugin: every call rejects with "not implemented on android".
 *
 * Everything written for the app caught that and carried on quietly. The cart
 * and the wishlist fell back to this origin's localStorage, so a piece added
 * on the app's own piece sheet never reached the website's cart page. The
 * rate card on the website's rate page read "unsupported" and drew nothing at
 * all. Both are what their code is written to do when there is no plugin; the
 * plugin was simply there and unreachable.
 *
 * So the website speaks the bridge's own message format. It is the one
 * native-bridge.js posts (Capacitor 8, see toNative and returnResult there):
 * a JSON string of { callbackId, pluginId, methodName, options } out through
 * androidBridge.postMessage, and { callbackId, success, data, error } back on
 * androidBridge.onmessage -- or, on a WebView too old for message listeners,
 * back through window.Capacitor.fromNative, which is what the native side
 * calls there instead. A listener is the same message with methodName
 * "addListener"; the native side keeps that call open and answers it once per
 * event.
 *
 * Checked on the emulator against the live site, 18 December 2026: the
 * plugin's own get rejected with the message above, and a set, get and remove
 * spoken this way came back right.
 */

/** What Capacitor puts on `window` for an origin it allows. */
export type NativeBridge = {
  postMessage(message: string): void;
  onmessage?: ((event: { data: unknown }) => void) | null;
};

/** The global @capacitor/core sets up, where an old WebView's replies land. */
type CapacitorGlobal = { fromNative?: (reply: unknown) => void };

/** The part of Preferences the stores use. The real plugin has this shape too. */
export type KeyValueStore = {
  get(options: { key: string }): Promise<{ value: string | null }>;
  set(options: { key: string; value: string }): Promise<void>;
  remove(options: { key: string }): Promise<void>;
};

/**
 * Long enough for a native call that is merely slow, short enough that a
 * reply which never comes cannot hold up the cart's first read or stall the
 * queue of writes behind it. A call that waits on a person -- Android's
 * permission prompt -- passes its own.
 */
export const BRIDGE_TIMEOUT_MS = 4000;

/**
 * The bridge to talk to by hand, or null when there is nothing to do here.
 *
 * Null in a browser, which has no `androidBridge`. Null on the app's own
 * origin too, where native-bridge.js has already set up `nativePromise` and
 * the real plugins work: this is only for an origin the script never reached.
 */
export function bareBridge(win: unknown): NativeBridge | null {
  const w = win as {
    androidBridge?: Partial<NativeBridge>;
    Capacitor?: { nativePromise?: unknown };
  } | null;

  const bridge = w?.androidBridge;
  if (!bridge || typeof bridge.postMessage !== "function") return null;
  if (typeof w?.Capacitor?.nativePromise === "function") return null;

  return bridge as NativeBridge;
}

/** One way to the native side, shared by every plugin on the page. */
export type BridgeClient = {
  /** A method that answers once. */
  call(
    pluginId: string,
    methodName: string,
    options?: Record<string, unknown>,
    timeoutMs?: number,
  ): Promise<unknown>;
  /** An event, heard until `remove`. */
  listen(
    pluginId: string,
    eventName: string,
    onEvent: (data: unknown) => void,
  ): { remove(): Promise<void> };
};

type Reply = {
  callbackId?: unknown;
  success?: unknown;
  data?: unknown;
  error?: { message?: unknown } | null;
};

type Waiting =
  | {
      kind: "once";
      resolve: (data: unknown) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  | { kind: "event"; onEvent: (data: unknown) => void };

/**
 * One client per bridge, so there is one owner of `onmessage` however many
 * plugins the page reaches for: a second would take the replies meant for the
 * first.
 */
const clients = new WeakMap<NativeBridge, BridgeClient>();

export function bridgeClient(bridge: NativeBridge, capacitor?: unknown): BridgeClient {
  let client = clients.get(bridge);
  if (!client) {
    client = createClient(bridge, capacitor);
    clients.set(bridge, client);
  }
  return client;
}

function createClient(bridge: NativeBridge, capacitor: unknown): BridgeClient {
  const waiting = new Map<string, Waiting>();
  let count = 0;

  /** True when the reply was one of ours. */
  function settle(reply: Reply | null): boolean {
    const id = typeof reply?.callbackId === "string" ? reply.callbackId : "";
    const entry = waiting.get(id);
    if (!reply || !entry) return false;

    if (entry.kind === "event") {
      // Kept: the native side answers this same call once for every event.
      if (reply.success === true) entry.onEvent(reply.data);
      return true;
    }

    waiting.delete(id);
    clearTimeout(entry.timer);

    if (reply.success === true) {
      entry.resolve(reply.data);
    } else {
      const message = reply.error?.message;
      entry.reject(new Error(typeof message === "string" ? message : "The native call failed"));
    }
    return true;
  }

  // Nothing else on this origin listens, but a reply that is not ours is
  // handed on rather than swallowed, in case something one day does.
  const previous = bridge.onmessage;

  bridge.onmessage = (event) => {
    let reply: Reply | null = null;
    try {
      reply = JSON.parse(String(event.data)) as Reply;
    } catch {
      // Not JSON, so not ours.
    }
    if (!settle(reply)) previous?.call(bridge, event);
  };

  const cap = capacitor as CapacitorGlobal | null | undefined;
  if (cap && typeof cap.fromNative !== "function") {
    cap.fromNative = (reply) => {
      settle(reply as Reply | null);
    };
  }

  function post(callbackId: string, pluginId: string, methodName: string, options: unknown) {
    bridge.postMessage(JSON.stringify({ callbackId, pluginId, methodName, options }));
  }

  function nextId() {
    count += 1;
    return `amj-${count}`;
  }

  return {
    call(pluginId, methodName, options = {}, timeoutMs = BRIDGE_TIMEOUT_MS) {
      return new Promise((resolve, reject) => {
        const callbackId = nextId();

        const timer = setTimeout(() => {
          waiting.delete(callbackId);
          reject(new Error(`${pluginId}.${methodName} had no answer`));
        }, timeoutMs);

        waiting.set(callbackId, { kind: "once", resolve, reject, timer });

        try {
          post(callbackId, pluginId, methodName, options);
        } catch (error) {
          clearTimeout(timer);
          waiting.delete(callbackId);
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      });
    },

    listen(pluginId, eventName, onEvent) {
      const callbackId = nextId();
      waiting.set(callbackId, { kind: "event", onEvent });

      try {
        post(callbackId, pluginId, "addListener", { eventName });
      } catch {
        // Nothing will be heard. A listener that hears nothing is what the
        // caller already has to allow for: an event that never happens.
        waiting.delete(callbackId);
      }

      return {
        async remove() {
          if (!waiting.delete(callbackId)) return;
          try {
            /*
             * "-1" is how native-bridge.js sends a call nobody waits on.
             * removeListener answers nothing, so a real id would only sit in
             * the map. A navigation clears every listener on the native side
             * anyway (Bridge.reset), so this matters only within one page.
             */
            post("-1", pluginId, "removeListener", { eventName, callbackId });
          } catch {
            // Gone with the page, then, which is the same thing.
          }
        },
      };
    },
  };
}

/** Preferences over a bare bridge. */
export function bridgedPreferences(bridge: NativeBridge, capacitor?: unknown): KeyValueStore {
  const client = bridgeClient(bridge, capacitor);
  const call = (methodName: string, options: Record<string, string>) =>
    client.call("Preferences", methodName, options);

  return {
    async get({ key }) {
      const data = (await call("get", { key })) as { value?: unknown } | null | undefined;
      // The plugin answers { value: null } for a key that was never written.
      return { value: typeof data?.value === "string" ? data.value : null };
    },
    async set({ key, value }) {
      await call("set", { key, value });
    },
    async remove({ key }) {
      await call("remove", { key });
    },
  };
}
