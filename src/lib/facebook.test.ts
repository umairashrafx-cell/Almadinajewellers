import { afterEach, describe, expect, it, vi } from "vitest";

import { sharePictureOnFacebook } from "@/lib/facebook";
import { SITE } from "@/lib/site";

const picture = new Blob(["jpeg"], { type: "image/jpeg" });
const png = new Blob(["png"], { type: "image/png" });

/** Stands in for the browser: which device it is, and what each call did. */
function browser({ phone, canShare = true, tab = {} as object | null }: Options) {
  const calls: string[] = [];
  const share = vi.fn(async (_data: { files: File[] }) => void calls.push("share"));
  const write = vi.fn(async (items: { data: Record<string, Promise<Blob>> }[]) => {
    await items[0]!.data["image/png"];
    calls.push("copy");
  });
  const open = vi.fn((_url: string, _target: string) => {
    calls.push("open");
    return tab;
  });

  vi.stubGlobal("navigator", { canShare: () => canShare, share, clipboard: { write } });
  vi.stubGlobal("window", { open, matchMedia: () => ({ matches: phone }) });
  vi.stubGlobal(
    "ClipboardItem",
    class {
      constructor(readonly data: Record<string, Promise<Blob>>) {}
    },
  );
  vi.stubGlobal("createImageBitmap", async () => ({ width: 1080, height: 1350, close() {} }));
  vi.stubGlobal("document", {
    createElement: () => ({
      getContext: () => ({ drawImage() {} }),
      toBlob: (done: (blob: Blob) => void) => done(png),
    }),
  });

  return { calls, share, write, open };
}
type Options = { phone: boolean; canShare?: boolean; tab?: object | null };

const send = () => sharePictureOnFacebook(async () => picture, "rate.jpg");

afterEach(() => vi.unstubAllGlobals());

describe("sharePictureOnFacebook", () => {
  it("hands a phone's share sheet the picture and nothing else", async () => {
    const { calls, share } = browser({ phone: true });

    expect(await send()).toBe("sheet");
    expect(calls).toEqual(["share"]);
    expect(Object.keys(share.mock.calls[0]![0])).toEqual(["files"]);
    expect(share.mock.calls[0]![0].files[0]).toMatchObject({
      name: "rate.jpg",
      type: "image/jpeg",
    });
  });

  it("treats a closed share sheet as finished, not failed", async () => {
    const { share } = browser({ phone: true });
    share.mockRejectedValueOnce(new DOMException("closed", "AbortError"));

    expect(await send()).toBe("sheet");
  });

  // Chrome on Windows says yes to canShare, and its sheet has no Facebook in it.
  it("copies on a computer even where the browser could share", async () => {
    const { calls, write, open } = browser({ phone: false });

    expect(await send()).toBe("copied");
    // The clipboard refuses a page that has lost focus, so the tab comes second.
    expect(calls).toEqual(["copy", "open"]);
    expect(await write.mock.calls[0]![0][0]!.data["image/png"]).toBe(png);
    expect(open).toHaveBeenCalledWith(SITE.facebook, "_blank");
  });

  it("says when the browser blocked the Facebook tab", async () => {
    browser({ phone: false, tab: null });

    expect(await send()).toBe("blocked");
  });

  it("does not open Facebook when nothing was copied", async () => {
    const { write, open } = browser({ phone: false });
    write.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"));

    await expect(send()).rejects.toThrow();
    expect(open).not.toHaveBeenCalled();
  });
});
