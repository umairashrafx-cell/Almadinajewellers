import { SITE } from "@/lib/site";

/**
 * What became of the picture: handed to the phone's share sheet, copied with
 * Facebook opened beside it, or copied but with the new tab blocked.
 */
export type FacebookShare = "sheet" | "copied" | "blocked";

/**
 * Puts a picture on its way to the shop's Facebook page.
 *
 * Facebook's own share link takes an address and nothing else, so a picture
 * cannot be sent through it. A phone has the share sheet, where Facebook is one
 * of the choices. A computer gets the picture on its clipboard and the page
 * open in a new tab, ready to be pasted into a post.
 *
 * The device decides, not canShare alone: Chrome on Windows says yes to it and
 * then opens a sheet with no Facebook in it.
 */
export async function sharePictureOnFacebook(
  render: () => Promise<Blob>,
  filename: string,
): Promise<FacebookShare> {
  if (window.matchMedia("(pointer: coarse)").matches) {
    const blob = await render();
    const files = [new File([blob], filename, { type: blob.type })];
    if (navigator.canShare?.({ files })) {
      try {
        await navigator.share({ files });
      } catch (e) {
        // Closing the sheet is not a failure worth reporting.
        if (!(e instanceof DOMException && e.name === "AbortError")) throw e;
      }
      return "sheet";
    }
  }

  // Handed over as a promise so the click still counts while it is being drawn,
  // and finished before the tab opens: a page without focus may not copy.
  await navigator.clipboard.write([new ClipboardItem({ "image/png": render().then(toPng) })]);
  return window.open(SITE.facebook, "_blank") ? "copied" : "blocked";
}

/** The clipboard takes PNG and refuses the JPEG the share cards are drawn as. */
async function toPng(picture: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(picture);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The picture could not be copied."))),
      "image/png",
    );
  });
}
