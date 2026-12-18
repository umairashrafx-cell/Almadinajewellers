/**
 * Capacitor Preferences for the website's half of the Android app, spoken
 * straight to the native side.
 *
 * Inside the app the website is a second origin in the same WebView.
 * Capacitor lets that origin talk to the native side -- capacitor.config.ts
 * puts it in allowNavigation, and that list is also who may post to
 * `androidBridge` -- but it injects its own bridge script, native-bridge.js,
 * into the app's origin only. Without that script @capacitor/core still finds
 * `androidBridge`, calls the platform "android", and then has no way to reach
 * a native plugin: every Preferences call rejected with "not implemented on
 * android". cart.ts and wishlist.ts caught that and carried on with this
 * origin's localStorage, as they are written to, so nothing failed loudly. A
 * piece added on the app's own piece sheet simply never reached the website's
 * cart page, which is the only page in the app that can place the order.
 *
 * So, for the three calls the stores make, the website speaks the bridge's
 * own message format. It is the one native-bridge.js posts (Capacitor 8, see
 * toNative and returnResult there): a JSON string of
 * { callbackId, pluginId, methodName, options } out through
 * androidBridge.postMessage, and { callbackId, success, data, error } back on
 * androidBridge.onmessage -- or, on a WebView too old for message listeners,
 * back through window.Capacitor.fromNative, which is what the native side
 * calls there instead.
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
 * queue of writes behind it.
 */
export const BRIDGE_TIMEOUT_MS = 4000;

/**
 * The bridge to talk to by hand, or null when there is nothing to do here.
 *
 * Null in a browser, which has no `androidBridge`. Null on the app's own
 * origin too, where native-bridge.js has already set up `nativePromise` and
 * the real plugin works: this is only for an origin the script never reached.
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

type Reply = {
  callbackId?: unknown;
  success?: unknown;
  data?: unknown;
  error?: { message?: unknown } | null;
};

type Pending = {
  resolve: (data: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

/**
 * Preferences over a bare bridge. Make one per page: it takes over
 * `onmessage`, and `fromNative` where nothing has claimed it.
 */
export function bridgedPreferences(bridge: NativeBridge, capacitor?: unknown): KeyValueStore {
  const pending = new Map<string, Pending>();
  let count = 0;

  /** True when the reply was one of ours. */
  function settle(reply: Reply | null): boolean {
    const id = typeof reply?.callbackId === "string" ? reply.callbackId : "";
    const call = pending.get(id);
    if (!reply || !call) return false;

    pending.delete(id);
    clearTimeout(call.timer);

    if (reply.success === true) {
      call.resolve(reply.data);
    } else {
      const message = reply.error?.message;
      call.reject(new Error(typeof message === "string" ? message : "The native call failed"));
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

  function call(methodName: string, options: Record<string, string>): Promise<unknown> {
    return new Promise((resolve, reject) => {
      count += 1;
      const callbackId = `amj-${count}`;

      const timer = setTimeout(() => {
        pending.delete(callbackId);
        reject(new Error(`Preferences.${methodName} had no answer`));
      }, BRIDGE_TIMEOUT_MS);

      pending.set(callbackId, { resolve, reject, timer });

      try {
        bridge.postMessage(
          JSON.stringify({ callbackId, pluginId: "Preferences", methodName, options }),
        );
      } catch (error) {
        clearTimeout(timer);
        pending.delete(callbackId);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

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
