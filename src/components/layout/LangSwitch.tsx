import type { ReactNode } from "react";

import { setLang } from "@/lib/i18n";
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
              "h-11 min-w-11 place-items-center rounded-full px-2 text-[13px] font-semibold transition-colors duration-[250ms] hover:text-gold-mid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-mid",
              className,
            )
      }
    >
      {icon}
      {t("lang.switchTo")}
    </button>
  );
}
