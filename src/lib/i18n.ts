import { Fragment, createElement, useSyncExternalStore, type ReactNode } from "react";

/**
 * English or Urdu, for the website and the app alike.
 *
 * Hand-rolled rather than a library, and deliberately this small. What the
 * shop needs is two languages, a string looked up by id, a placeholder or two
 * dropped into it, and the page turned right-to-left — no plural engine (Urdu
 * does not inflect a label by count the way the screens would need), no
 * runtime message compiler, no locale negotiation. Every i18n package that
 * does those things costs the app's bundle more than all of the strings do,
 * on phones that are cheap and often on one bar of signal.
 *
 * Strings live in dictionaries keyed by id, one per product, so neither
 * bundle carries the other's words: src/lib/strings/shared.ts for the pieces
 * both render (the rate board, the calculator), src/lib/strings/site.ts for the
 * website, mobile/app/src/lib/strings.ts for the app. Every id holds its
 * English and its Urdu side by side, so one cannot be added without the other.
 *
 * The choice is remembered in localStorage under one key on each origin, and
 * defaults to English. The website renders English on the server whatever the
 * visitor chose — the crawler and the CDN see one page — and turns to Urdu
 * after hydration; see LANG_BOOT_SCRIPT for how the switch is kept from
 * flashing.
 */

export type Lang = "en" | "ur";

export const LANGS: readonly Lang[] = ["en", "ur"];

export const LANG_KEY = "amj:lang";

function read(): Lang {
  try {
    return localStorage.getItem(LANG_KEY) === "ur" ? "ur" : "en";
  } catch {
    return "en";
  }
}

let current: Lang | undefined;
const listeners = new Set<() => void>();

/**
 * The admin panel is English whatever the visitor chose: it is the owner's
 * working tool, written and tested in English, and it renders some of the
 * same components the shop front does (the rate board, the calculator).
 * Read per call rather than cached, so moving between the panel and the shop
 * front in one visit switches with it.
 */
function onAdmin(): boolean {
  return typeof location !== "undefined" && location.pathname.startsWith("/admin");
}

function snapshot(): Lang {
  current ??= read();
  return onAdmin() ? "en" : current;
}

/** What the server renders, and what the first client render must match. */
function serverSnapshot(): Lang {
  return "en";
}

function onStorage(event: StorageEvent) {
  if (event.key !== LANG_KEY) return;
  current = read();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function getLang(): Lang {
  return typeof window === "undefined" ? "en" : snapshot();
}

export function setLang(next: Lang): void {
  current = next;
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {
    // Storage switched off: the choice holds for this visit and no longer.
  }
  listeners.forEach((listener) => listener());
}

/** The chosen language. English on the server and in the hydrating render. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

/** The writing direction a language is laid out in. */
export function dirOf(lang: Lang): "ltr" | "rtl" {
  return lang === "ur" ? "rtl" : "ltr";
}

/**
 * The locale dates and times are written in, digits kept Western.
 *
 * "ur-PK" alone already writes 4 دسمبر with a Latin 4 in current ICU, but the
 * -u-nu-latn says so outright: the shop's figures are Western digits in both
 * languages, the way they are on its bills and its rate board.
 */
export function dateLocale(lang: Lang): string {
  return lang === "ur" ? "ur-PK-u-nu-latn" : "en-GB";
}

/**
 * A run of Latin text or figures, kept left-to-right inside Urdu.
 *
 * Unicode's isolates (LRI … PDI), not markup, so it works in a string as well
 * as a page — a WhatsApp message, an aria-label, a canvas line. Without it,
 * "4:28 PM" or "-Rs 500" set inside an Urdu sentence is reordered by the bidi
 * algorithm into "PM 4:28" and "Rs 500-".
 */
export function ltr(text: string): string {
  return `\u2066${text}\u2069`;
}

let fontLoad: Promise<void> | undefined;

/**
 * The Urdu face, fetched once, and resolved only when it can actually draw.
 *
 * The stylesheet arrives by dynamic import so it is a separate chunk that an
 * English reader never downloads. Resolving after document.fonts.load matters
 * for the canvas: the share card and the statement image are drawn with
 * fillText, which does not wait for a font the way a paragraph does — it draws
 * whatever is ready, and an Urdu line drawn before the face is in comes out as
 * boxes, silently, in an image somebody then sends to their family.
 */
export function loadUrduFont(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  fontLoad ??= import("./urdu-font.css")
    .then(() =>
      Promise.all([
        document.fonts.load('400 16px "AMJ Urdu"', "اردو"),
        document.fonts.load('700 16px "AMJ Urdu"', "اردو"),
      ]),
    )
    .then(() => undefined)
    .catch(() => {
      // Offline or blocked: the phone's own Arabic face draws it instead.
      fontLoad = undefined;
    });
  return fontLoad;
}

/**
 * The document root, set for a language.
 *
 * lang and dir on <html> are the whole of the switch as far as layout is
 * concerned: every logical utility (ms-, pe-, start-, text-start) and every
 * flex row follows dir, and the :lang(ur) rules in styles.css follow lang.
 */
export function applyLang(lang: Lang): void {
  const root = document.documentElement;
  root.lang = lang === "ur" ? "ur" : "en";
  if (lang === "ur") {
    root.dir = "rtl";
    void loadUrduFont();
  } else {
    root.removeAttribute("dir");
  }
  root.removeAttribute("data-lang-pending");
}

/**
 * Run in <head> before the body is drawn, on the website only.
 *
 * The server always sends English. For a visitor who chose Urdu that page
 * would show for as long as hydration takes and then rebuild itself in the
 * other direction — on a cheap phone, a full second of the wrong language
 * jumping sideways. So when the stored choice is Urdu the body is held
 * invisible until applyLang has turned the page, with a CSS fallback in
 * styles.css that shows it anyway after a moment if the script never runs.
 * English visitors, and every crawler, have nothing stored and are untouched.
 * The admin panel stays English and is never held.
 *
 * It also takes the app's choice across. The app opens the website for the
 * catalogue, the cart and the forms, and the website's storage is not the
 * app's, so openShop() adds #lang=en or #lang=ur to the address; this stores
 * it and takes the fragment back off before the router reads the address, so
 * it is never seen, shared or bookmarked.
 */
export const LANG_BOOT_SCRIPT = `try{var m=/^#lang=(en|ur)$/.exec(location.hash);if(m){localStorage.setItem("${LANG_KEY}",m[1]);history.replaceState(history.state,"",location.pathname+location.search)}if(localStorage.getItem("${LANG_KEY}")==="ur"&&location.pathname.indexOf("/admin")!==0){document.documentElement.setAttribute("data-lang-pending","")}}catch(e){}`;

// ---------------------------------------------------------------------------
// Dictionaries
// ---------------------------------------------------------------------------

export type Vars = Record<string, string | number>;
export type RichVars = Record<string, ReactNode>;

export type Translate<K extends string> = {
  /** The string for an id, with any {placeholder} filled in. */
  (key: K, vars?: Vars): string;
  /** The same, with React nodes allowed in the placeholders. */
  rich: (key: K, vars: RichVars) => ReactNode;
  lang: Lang;
  dir: "ltr" | "rtl";
};

const PLACEHOLDER = /\{(\w+)\}/g;

export function fill(template: string, vars: Vars | undefined): string {
  if (!vars) return template;
  return template.replace(PLACEHOLDER, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}

function fillRich(template: string, vars: RichVars): ReactNode {
  const parts: ReactNode[] = [];
  let last = 0;
  let index = 0;
  for (const match of template.matchAll(PLACEHOLDER)) {
    const at = match.index ?? 0;
    if (at > last) parts.push(template.slice(last, at));
    const name = match[1] as string;
    parts.push(
      name in vars ? createElement(Fragment, { key: `v${index++}` }, vars[name]) : match[0],
    );
    last = at + match[0].length;
  }
  if (last < template.length) parts.push(template.slice(last));
  return parts;
}

/** English then Urdu, side by side, so neither can be written without the other. */
export type Strings<K extends string> = Record<K, readonly [en: string, ur: string]>;

/**
 * A dictionary, checked: every id carries both languages.
 *
 * Pairs rather than two parallel objects, because two objects drift — a
 * string added to the English one and forgotten in the Urdu one shows English
 * in the middle of an Urdu screen, and nothing says so. A pair cannot be
 * written half-done without the compiler refusing it.
 */
export function defineStrings<K extends string>(pairs: Strings<K>): Strings<K> {
  return pairs;
}

export function translator<K extends string>(dict: Strings<K>, lang: Lang): Translate<K> {
  const side = lang === "ur" ? 1 : 0;
  const lookup = (key: K): string => dict[key]?.[side] ?? key;
  const t = ((key: K, vars?: Vars) => fill(lookup(key), vars)) as Translate<K>;
  t.rich = (key, vars) => fillRich(lookup(key), vars);
  t.lang = lang;
  t.dir = dirOf(lang);
  return t;
}

/** The hook each dictionary module exports as its own useT(). */
export function makeUseT<K extends string>(dict: Strings<K>): () => Translate<K> {
  const cache: Partial<Record<Lang, Translate<K>>> = {};
  return function useT() {
    const lang = useLang();
    return (cache[lang] ??= translator(dict, lang));
  };
}
