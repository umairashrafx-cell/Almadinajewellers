import { SITE } from "@/lib/site";
import { getLang } from "@/lib/i18n";

/**
 * Leaving the app's own screens for the shop's website.
 *
 * The website opens in this same WebView — capacitor.config.ts allows
 * navigation to it — so it is the app that is showing the catalogue, not a
 * browser that was handed it. Android's back button then returns here, because
 * the shop is a page further on in the same history.
 *
 * location.assign, not replace: leaving a way back is the whole point.
 */
export function openShop(path = "/") {
  /*
   * The language goes with the visitor. The website is another origin with its
   * own storage, so an app set to Urdu would otherwise open the site in
   * English. A fragment rather than a query, so it never reaches the server or
   * the CDN's cache key: the site's boot script reads it, stores it, and takes
   * it back off the address bar.
   */
  const lang = path.includes("#") ? "" : `#lang=${getLang()}`;
  window.location.assign(`${SITE.origin}${path}${lang}`);
}
