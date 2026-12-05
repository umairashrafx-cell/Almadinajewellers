import { useEffect, type ReactNode } from "react";

import { loadUrduFont, setLang } from "@/lib/i18n";
import { useT } from "@/lib/strings/site";
import { cn } from "@/lib/utils";

/**
 * English ⇄ اردو, in the header.
 *
 * It names the other language, in that language — "اردو" on the English
 * site, "English" on the Urdu one — because the reader it is for is the one
 * who cannot yet read the page around it. The server always draws "اردو":
 * every first paint is English (see useLang), and the button settles to
 * "English" with the rest of the page for a visitor who chose Urdu.
 *
 * WHY IT FETCHES THE URDU FACE ON AN ENGLISH PAGE. These four letters are the
 * one piece of Urdu on an English page, and until this effect existed they
 * were the only text on the site drawn by whatever Arabic face the visitor's
 * device happened to carry — on Windows that is Segoe UI, whose Arabic sits
 * low and small against Inter, so the switch read as a smudge between the
 * last pill and the search icon. loadUrduFont() is the same one-file, 94 KB
 * fetch Urdu readers get, and the fetch is deferred to an idle moment so an
 * English visitor's first paint is untouched: the button draws in the
 * fallback for an instant and settles, which is what font-display: swap is
 * for. It is cached and deduplicated, so choosing Urdu afterwards costs
 * nothing.
 */
export function LangSwitch({
  className,
  icon,
  onSwitched,
}: {
  className?: string;
  icon?: ReactNode;
  onSwitched?: () => void;
}) {
  const t = useT();
  const other = t.lang === "ur" ? "en" : "ur";
  const urdu = other === "ur";

  useEffect(() => {
    if (!urdu) return;
    const idle = window.requestIdleCallback;
    /* No requestIdleCallback on Safari before 17; a timeout is the same idea
       with a worse guess at when the browser is free. */
    if (!idle) {
      const timer = window.setTimeout(() => void loadUrduFont(), 1200);
      return () => window.clearTimeout(timer);
    }
    const handle = idle(() => void loadUrduFont(), { timeout: 3000 });
    return () => window.cancelIdleCallback(handle);
  }, [urdu]);

  return (
    <button
      type="button"
      onClick={() => {
        setLang(other);
        onSwitched?.();
      }}
      lang={other}
      aria-label={t("lang.switchLabel")}
      title={t("lang.switchLabel")}
      className={
        icon
          ? className
          : cn(
              "h-11 min-w-11 place-items-center rounded-full px-2.5 text-[13px] font-semibold transition-colors duration-[250ms] hover:text-gold-mid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid",
              className,
            )
      }
    >
      {icon}
      {/*
        Naskh at the Latin size reads a size smaller even with the face's
        size-adjust, because what it is sitting beside here is thirteen-pixel
        capitals. Two pixels brings the two to the same visual weight; the
        leading is pinned so the taller line box cannot push the glyphs off
        the centre of a forty-four-pixel target.
      */}
      <span className={urdu ? "text-[15px] leading-none" : undefined}>{t("lang.switchTo")}</span>
    </button>
  );
}
