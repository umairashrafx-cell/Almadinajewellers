import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

import { Analytics } from "@/components/layout/Analytics";
import { PushBridge } from "@/components/app/PushBridge";
import { ServiceWorker } from "@/components/layout/ServiceWorker";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { CompareTray } from "@/components/product/CompareTray";
import { ActionLink } from "@/components/ui/ActionButton";
import { SITE, STORES, shareImageUrl, whatsappLink } from "@/lib/site";
import { LANG_BOOT_SCRIPT, applyLang, getLang, useLang } from "@/lib/i18n";
import { useT, type SiteKey } from "@/lib/strings/site";

/** Where a lost visitor is most likely to have been heading. */
const RECOVERY_LINKS: { to: string; label: SiteKey }[] = [
  { to: "/collections", label: "nf.allCollections" },
  { to: "/bridal", label: "nf.bridal" },
  { to: "/new-arrivals", label: "nf.newArrivals" },
  { to: "/gold-rate-in-mandi-bahauddin-today", label: "nf.todayRate" },
  { to: "/stores", label: "nf.visit" },
  { to: "/contact", label: "nf.contact" },
];

/**
 * A missing page in the house style, with the full navigation attached.
 *
 * Most 404s here will be a mistyped or retired product URL, so this offers the
 * catalogue and the WhatsApp handoff rather than a dead end — the visitor was
 * looking for a specific piece and someone at the shop can find it for them.
 */
function NotFoundComponent() {
  const t = useT();
  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <main>
        <section className="band-y bg-primary px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-[11px] uppercase tracking-widest text-gold">{t("nf.eyebrow")}</p>
            <h1 className="mt-6 font-display text-4xl font-light tracking-wide text-ivory sm:text-5xl">
              {t("nf.title")}
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-champagne/80">
              {t("nf.body")}
            </p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
              <ActionLink href={whatsappLink(t("nf.wa"))} target="_blank" rel="noopener noreferrer">
                {t("nf.ask")}
              </ActionLink>
              <ActionLink variant="ghostLight" href="/collections">
                {t("nf.browse")}
              </ActionLink>
            </div>
          </div>
        </section>

        <section className="section-y mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl font-light tracking-wide text-primary">
            {t("nf.start")}
          </h2>
          <div className="hairline mx-auto mt-6 max-w-24" />
          <ul className="mt-8 flex flex-wrap justify-center gap-x-8 gap-y-3 text-sm">
            {RECOVERY_LINKS.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className="text-warmgrey underline-offset-4 transition-colors hover:text-primary hover:underline"
                >
                  {t(link.label)}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-10 text-xs text-warmgrey">
            {t("shop.address")} · <span dir="ltr">{SITE.whatsappDisplay}</span>
          </p>
        </section>
      </main>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

// The router hands the boundary an unknown — anything can be thrown — so the
// props come from the router's own type rather than a hopeful Error.
function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const t = useT();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{t("err.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("err.body")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex h-11 items-center justify-center rounded-action bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("err.retry")}
          </button>
          <a
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-action border border-input bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t("err.home")}
          </a>
        </div>
      </div>
    </div>
  );
}

/**
 * Whether the page being rendered is part of the admin panel.
 *
 * The admin installs on the shop's phone as an app of its own — "Al-Madina
 * Admin", opening straight to the sign-in — rather than as the customer
 * website. Which app a browser offers to install is decided by the manifest
 * the page links, and only one may be linked: the router joins every route's
 * links together without removing duplicates, and a browser reads the first.
 * So the choice is made here, once, rather than by the admin route adding a
 * second manifest that would lose to this one.
 */
function isAdminPage(matches: ReadonlyArray<{ routeId: string }>): boolean {
  return matches.some((m) => m.routeId === "/admin" || m.routeId.startsWith("/admin/"));
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ matches }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Al-Madina Jewellers" },
      {
        name: "description",
        content: "Weighed Honestly, Made Beautifully — fine gold, diamond and silver jewellery.",
      },
      { name: "author", content: "Al-Madina Jewellers" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: SITE.name },
      { property: "og:locale", content: "en_PK" },
      // Set once here so every page has a preview. Pages with a picture of
      // their own — a product, chiefly — override it. Most links to this shop
      // are pasted into WhatsApp, where a card with no image is a bare URL.
      { property: "og:image", content: shareImageUrl() },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: `${SITE.name} — ${SITE.tagline}` },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: shareImageUrl() },
      { name: "theme-color", content: "#0B3D2E" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,600;1,300;1,400&family=Inter:wght@400;500;600&family=Montserrat:wght@500&display=swap",
      },
      // The .ico carries 16/32/48 so browser chrome picks a real size rather
      // than badly downscaling a large PNG.
      { rel: "icon", href: "/favicon.ico", sizes: "any" },
      { rel: "icon", href: "/icon-192.png", type: "image/png", sizes: "192x192" },
      // Both pairs swap together: the manifest is what Android installs from,
      // the touch icon what an iPhone puts on its home screen.
      ...(isAdminPage(matches)
        ? [
            { rel: "apple-touch-icon", href: "/admin-apple-touch-icon.png", sizes: "180x180" },
            { rel: "manifest", href: "/admin.webmanifest" },
          ]
        : [
            { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
            { rel: "manifest", href: "/site.webmanifest" },
          ]),
    ],
  }),

  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

/**
 * Who this is, sitewide.
 *
 * The individual branches describe themselves as LocalBusiness on /stores;
 * this is the organisation behind them, which is what a search engine ties a
 * knowledge panel and the social profiles to. Rendered in the shell so it is
 * present on every page, server-side, without each route repeating it.
 */
function SiteSchema() {
  const store = STORES[0];

  const graph = [
    {
      "@type": "Organization",
      "@id": `${SITE.origin}/#organization`,
      name: SITE.name,
      url: SITE.origin,
      logo: { "@type": "ImageObject", url: `${SITE.origin}/icon-512.png`, width: 512, height: 512 },
      image: shareImageUrl(),
      slogan: SITE.tagline,
      foundingDate: SITE.founded,
      founder: { "@type": "Person", name: SITE.founder },
      telephone: SITE.phones[0],
      address: {
        "@type": "PostalAddress",
        streetAddress: store?.name ?? "Sarafa Market",
        addressLocality: "Mandi Bahauddin",
        addressRegion: "Punjab",
        addressCountry: "PK",
      },
      sameAs: [SITE.instagram, SITE.facebook, SITE.tiktok],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE.origin}/#website`,
      url: SITE.origin,
      name: SITE.name,
      publisher: { "@id": `${SITE.origin}/#organization` },
      inLanguage: "en-PK",
    },
  ];

  return (
    <script
      type="application/ld+json"
      // Our own configuration, serialised. No user input reaches it.
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }),
      }}
    />
  );
}

/**
 * Marks the page as running inside the Android app, before first paint.
 *
 * Two apps to recognise, because both are in people's hands at once. The
 * Capacitor app says who it is in its user agent — "AlMadinaApp", set in
 * mobile/capacitor.config.ts — on every request it makes. The Trusted Web
 * Activity it replaces said so with a referrer of
 * android-app://com.almadinajeweller.app, on the first page only, which is why
 * that answer is remembered for the session; copies of it stay installed until
 * their owners update.
 *
 * Anything with the hide-in-app class — the staff admin link, and the buttons
 * offering to install the app — is then hidden by CSS, with no flash, because
 * this runs before the body is drawn.
 *
 * The user agent is read here rather than on the server: a page that rendered
 * differently for the app would be a page the CDN could serve to everyone.
 */
const IN_APP_SCRIPT = `try{var k="amj:in-app",a=(navigator.userAgent||"").indexOf("AlMadinaApp")>=0||document.referrer.indexOf("android-app://com.almadinajeweller.app")===0;try{if(a){sessionStorage.setItem(k,"1")}else{a=sessionStorage.getItem(k)==="1"}}catch(e){}if(a){document.documentElement.setAttribute("data-in-app","")}}catch(e){}`;

function RootShell({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the in-app script may add data-in-app to this
    // element before React hydrates it, which is intended.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: IN_APP_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: LANG_BOOT_SCRIPT }} />
        <HeadContent />
        {/*
          The server sends every revealed section at opacity 0 and JavaScript
          fades it in. With scripting off that second half never happens, so the
          page would render as a blank ivory column. Undo the reveal in that
          case rather than let a decorative animation hide the catalogue.
        */}
        <noscript>
          <style>{".reveal{opacity:1 !important;transform:none !important}"}</style>
        </noscript>
        <SiteSchema />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

/**
 * Turns the document to the chosen language once the page is live.
 *
 * The server and the hydrating render are English (see useLang), so the
 * first effect can run with "en" for a visitor who chose Urdu; acting on that
 * would show the held page in English for a frame. It waits instead for the
 * render that carries the stored choice, which comes straight after.
 */
function LangSync() {
  const lang = useLang();
  useEffect(() => {
    if (lang !== getLang()) return;
    applyLang(lang);
  }, [lang]);
  return null;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // Keyed on the pathname alone, not the full href: the collection filters and
  // the search overlay must not restart the transition as they change state.
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <div key={pathname} className="page-enter">
        <Outlet />
      </div>
      {/* Draws nothing until a piece is held for comparison. */}
      <CompareTray />
      {/* Renders nothing and loads nothing unless the tracking IDs are set. */}
      <Analytics />
      {/* Inside the Android app only: catches a tapped rate notification. */}
      <PushBridge />
      {/* Production only: the offline page for the website and the Android app. */}
      <ServiceWorker />

      <LangSync />
    </QueryClientProvider>
  );
}
