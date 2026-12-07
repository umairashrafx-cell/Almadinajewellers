import { useState } from "react";
import { Download, ImageDown, Loader2 } from "lucide-react";

import { ButtonIcon, buttonVariants } from "@/components/ui/button";
import { TileIcon, shareTile } from "@/components/ui/ShareTile";
import { cn } from "@/lib/utils";
import { useSharedT } from "@/lib/strings/shared";

/**
 * Makes the picture, then hands it to the phone.
 *
 * Two paths, decided by the device rather than by a setting. A phone gets the
 * native share sheet with the file attached, which is the only way the picture
 * reaches WhatsApp without a trip through the gallery. A desktop browser cannot
 * share a file, so it downloads instead and the shop attaches it themselves.
 *
 * canShare is asked with the actual file, not just for the feature: Safari
 * advertises navigator.share and then refuses payloads containing files, and
 * the difference only shows up when a real one is offered.
 */
type Props = {
  /** Draws the card. Called on click, not on render — it is not free. */
  render: () => Promise<Blob>;
  /** Sent alongside the picture where the platform takes text too. */
  text: string;
  title: string;
  /** Becomes the file name, so it wants to read well in a downloads folder. */
  filename: string;
  className?: string | undefined;
  children?: React.ReactNode;
  /** Draw as a square tile, for a row of ways to share. */
  tile?: boolean;
  /**
   * Draw as bare text, for a row of share links rather than a row of buttons.
   * Only the product page wants this; everywhere else gets a real button,
   * which is the whole point of not letting each caller invent its own.
   */
  plain?: boolean;
  /**
   * Which button this is. The shopfront's is sharp-cornered and wide-tracked;
   * the counter's -- the admin panel and the customer's own account page -- is
   * a pill. The behaviour underneath is identical; the shape is the only thing
   * that changes, and only the caller knows which screen it is standing on.
   */
  shape?: "sharp" | "pill";
  /** What is being made, for the button's own words while it makes it. */
  noun?: string;
  /**
   * The Android app's own share, and never passed by the website. The same
   * arrangement as the calculator's `approx`.
   *
   * It is not a preference. Android's WebView has no Web Share API at all, so
   * inside the app the canShare test below is always false and the download
   * that follows it reaches a WebView with no download listener — a button
   * that looks like it worked and does nothing. The app passes its own
   * shareImage, which writes the picture to the cache and opens the real
   * system sheet.
   */
  share?:
    | ((card: { blob: Blob; filename: string; title: string; text: string }) => Promise<unknown>)
    | undefined;
};

export function ShareCardButton({
  render,
  text,
  title,
  filename,
  className,
  children,
  tile = false,
  plain = false,
  shape = "sharp",
  noun,
  share,
}: Props) {
  const t = useSharedT();
  const label = children ?? t("share.asPicture");
  const thing = noun ?? t("share.picture");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);

  async function onClick() {
    setBusy(true);
    setFailure(null);
    setDownloaded(false);

    try {
      const blob = await render();

      // The app's sheet where there is one; everything below is the browser.
      if (share) {
        await share({ blob, filename, title, text });
        return;
      }

      /*
       * The blob's own type, not a guess: this button also carries the
       * statement PDF, and a file handed to the share sheet as image/jpeg
       * arrives somewhere that will try to decode it as one.
       */
      const file = new File([blob], filename, { type: blob.type || "image/jpeg" });

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text, title });
          return;
        } catch (e) {
          // Dismissing the share sheet is not a failure worth reporting.
          if (e instanceof DOMException && e.name === "AbortError") return;
          // Anything else falls through to the download, which always works.
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Revoked on the next tick: Safari cancels the download if it goes early.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setDownloaded(true);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : t("share.failed", { noun: thing }));
    } finally {
      setBusy(false);
    }
  }

  const glyph = busy ? (
    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
  ) : downloaded ? (
    <Download className="h-4 w-4" aria-hidden="true" />
  ) : (
    <ImageDown className="h-4 w-4" aria-hidden="true" />
  );

  /*
   * Three shapes, and the caller picks one rather than describing it. Every
   * call site used to hand this button its own border, background and padding
   * because the button drew shape and no colour -- which is how five statement
   * buttons ended up five different sizes.
   */
  const icon = tile ? (
    <TileIcon>{glyph}</TileIcon>
  ) : plain ? (
    glyph
  ) : (
    <ButtonIcon>{glyph}</ButtonIcon>
  );

  const sharp =
    "btn-surface inline-flex h-11 items-center justify-center gap-2.5 rounded-action border border-gold px-7 text-[12px] font-semibold uppercase tracking-widest text-ink hover:-translate-y-px hover:bg-champagne/50 active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:pointer-events-none disabled:opacity-55";

  return (
    <span className={cn("inline-flex flex-col items-start gap-1", tile && "w-full items-stretch")}>
      <button
        type="button"
        onClick={() => void onClick()}
        disabled={busy}
        className={cn(
          tile
            ? shareTile
            : plain
              ? "inline-flex min-h-11 items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-ink transition-colors hover:text-gold disabled:opacity-70"
              : shape === "pill"
                ? buttonVariants({ variant: "outline" })
                : sharp,
          className,
        )}
      >
        {icon}
        {tile
          ? busy
            ? t("share.making")
            : downloaded
              ? t("share.saved")
              : label
          : busy
            ? t("share.makingNoun", { noun: thing })
            : downloaded
              ? t("share.savedDevice")
              : label}
      </button>

      {failure ? (
        <span role="status" className="text-xs text-destructive">
          {failure}
        </span>
      ) : null}
    </span>
  );
}
