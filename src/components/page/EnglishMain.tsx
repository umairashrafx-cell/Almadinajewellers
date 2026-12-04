import type { ComponentProps } from "react";

import { useLang, type Lang } from "@/lib/i18n";

/**
 * A page's <main>, for a page whose body is still English only.
 *
 * The Urdu switch translates the shop's frame — header, menu, footer, search
 * — and the pages people use to buy, sell and ask; the long-form pages (the
 * story, the policies, hallmarking, delivery, the FAQ, and the catalogue's
 * own descriptions) are written prose that wants a translator, not a
 * dictionary. Until they have one, their body is marked as what it is, English
 * read left to right, inside an Urdu frame: the browser lays it out and picks
 * its font correctly, and a screen reader reads it in the right voice.
 *
 * In English it is exactly the <main> it replaces, so the server's HTML does
 * not change.
 */
export function EnglishMain(props: ComponentProps<"main">) {
  const lang = useLang();
  return <main {...props} {...(lang === "ur" ? { lang: "en", dir: "ltr" } : null)} />;
}

/** The same marking for one English passage — a stored description — on a translated page. */
export function englishText(lang: Lang): { lang?: "en"; dir?: "ltr" } {
  return lang === "ur" ? { lang: "en", dir: "ltr" } : {};
}
