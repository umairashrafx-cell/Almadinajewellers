import { useState, type ComponentType, type ReactNode } from "react";
import { Outlet, createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  BarChart3,
  Calculator,
  CalendarCheck,
  Coins,
  Inbox,
  Loader2,
  LogOut,
  Gem,
  ExternalLink,
  Package,
  Star,
  FolderTree,
  Sparkles,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/admin/ui";

import { useAdminSession } from "@/hooks/use-admin-session";
import { signIn, signOut } from "@/lib/admin";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: `Admin — ${SITE.name}` },
      // Staff tooling. It must never appear in a search result, and there is
      // nothing here worth following links out of.
      { name: "robots", content: "noindex, nofollow" },
      // The installed admin app's own name and status-bar colour, matching its
      // icon (public/admin.webmanifest). The root links that manifest on these
      // pages — see isAdminPage in __root.tsx. These override the site's
      // because the router keeps the deepest route's meta of the same name.
      { name: "theme-color", content: "#201E1B" },
      { name: "application-name", content: "Al-Madina Admin" },
      { name: "apple-mobile-web-app-title", content: "AMJ Admin" },
    ],
  }),
  component: AdminLayout,
});

/**
 * The admin shell.
 *
 * Deliberately plain: this is a working tool for the shop, not part of the
 * storefront's visual language, and staff use it on a phone behind the counter.
 * What it renders depends only on who is signed in — the database refuses every
 * read and write independently, so nothing here is load-bearing for security.
 */
function AdminLayout() {
  const { status, email, error, refresh } = useAdminSession();

  if (status === "loading") {
    return (
      <Centred>
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-gold" />
        <p className="mt-4 text-sm text-champagne/80">Checking your session…</p>
      </Centred>
    );
  }

  if (status === "signed-out") return <SignInScreen onSignedIn={refresh} />;
  if (status === "not-admin") return <NotAdminScreen email={email} error={error} />;

  return (
    <div className="admin-page min-h-screen lg:flex">
      <SideRail email={email} />
      <TopBar email={email} />

      {/*
        The screens themselves. `min-w-0` because a flex child defaults to its
        content's width, and the widest tables on these screens would push the
        rail off the left of the window rather than scroll inside their own
        card.
      */}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Where the eleven screens are listed, once
 * ------------------------------------------------------------------ *
 *
 * Read twice -- by the rail on a desktop and by the tile grid on a phone --
 * so that adding a screen is one line rather than two that can disagree.
 *
 * Customers sits between Visits and Products: the four before it are what
 * arrived overnight and who is coming in, which is how a morning starts, and
 * the counter book is read when somebody is standing there rather than at
 * opening.
 */
const NAV: ReadonlyArray<{
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /**
   * The colour its icon takes in the rail while it is not the screen you are
   * on. Eleven identical grey icons is a list you read; eleven coloured ones
   * is a list you reach for, and after a week the position and the colour are
   * doing the work rather than the word.
   *
   * They are the admin accents from styles.css, used for what they mean where
   * there is a meaning -- the enquiry blue on Enquiries, bronze on the
   * screens about pieces, gold on the two about the rate.
   */
  tint: string;
  exact?: boolean;
}> = [
  { to: "/admin", label: "Enquiries", icon: Inbox, tint: "text-enquiry", exact: true },
  { to: "/admin/orders", label: "Orders", icon: Package, tint: "text-piece" },
  { to: "/admin/custom-orders", label: "Custom", icon: Sparkles, tint: "text-bridal" },
  { to: "/admin/appointments", label: "Visits", icon: CalendarCheck, tint: "text-callback" },
  { to: "/admin/customers", label: "Customers", icon: Users, tint: "text-settled" },
  { to: "/admin/products", label: "Products", icon: Gem, tint: "text-gold-deep" },
  { to: "/admin/reviews", label: "Reviews", icon: Star, tint: "text-caution" },
  { to: "/admin/categories", label: "Categories", icon: FolderTree, tint: "text-silver" },
  { to: "/admin/rates", label: "Gold rate", icon: Coins, tint: "text-gold-deep" },
  { to: "/admin/calculator", label: "Calculator", icon: Calculator, tint: "text-enquiry" },
  { to: "/admin/reports", label: "Reports", icon: BarChart3, tint: "text-bridal" },
];

/* ------------------------------------------------------------------ *
 * The rail
 * ------------------------------------------------------------------ */

/**
 * Eleven screens down the side, on a desktop.
 *
 * They used to be eleven tabs across the top, which needs well over a
 * thousand pixels of a window that also has to hold the page title and the
 * account controls, so they wrapped onto a second row and the chrome took a
 * fifth of the screen before a single figure was on it. Down the left they
 * cost a column and no height at all, every one of them is visible without
 * wrapping, and the labels are read rather than guessed from an icon.
 *
 * Only from lg up. A rail on a phone is a drawer, and a drawer is a tap
 * before anything happens; behind the counter the tiles below are faster.
 */
function SideRail({ email }: { email: string | null }) {
  return (
    <aside className="admin-rail sticky top-0 hidden h-screen w-60 shrink-0 flex-col lg:flex">
      <div className="flex items-center gap-3 px-5 pt-6 pb-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-primary text-gold">
          <Gem className="h-5 w-5" strokeWidth={1.4} />
        </span>
        <span>
          <span className="block font-display text-lg leading-tight tracking-wide text-primary">
            Al-Madina
          </span>
          <span className="block text-[10px] font-semibold tracking-[0.25em] text-gold-deep uppercase">
            Admin
          </span>
        </span>
      </div>

      {/* Scrolls on a short window rather than pushing the account block off. */}
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Admin sections">
        {NAV.map((item) => (
          <RailLink key={item.to} {...item} />
        ))}
      </nav>

      <div className="border-t border-ink/8 px-3 py-4">
        {email ? (
          <p className="truncate px-2 pb-2 text-xs text-warmgrey" title={email}>
            {email}
          </p>
        ) : null}
        <a
          href="/"
          className="flex items-center gap-3 rounded-[10px] px-2 py-2 text-sm text-warmgrey transition-colors hover:bg-champagne/30 hover:text-primary"
        >
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          View site
        </a>
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-sm text-warmgrey transition-colors hover:bg-champagne/30 hover:text-primary"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </aside>
  );
}

/** One line of the rail. The screen you are on is a green pill, not a tint. */
function RailLink({
  to,
  label,
  icon: Icon,
  tint,
  exact,
}: {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  tint: string;
  exact?: boolean | undefined;
}) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: exact ?? false }}
      className="mb-0.5 flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-medium text-warmgrey transition-colors hover:bg-champagne/30 hover:text-primary"
      activeProps={{
        className:
          "bg-primary text-ivory hover:bg-primary hover:text-ivory shadow-[0_6px_16px_-10px_oklch(0.3_0.06_160/0.9)]",
      }}
    >
      {/* Asked of the link itself rather than inherited: on the green pill the
          label turns ivory, and an icon that kept its own colour there would
          be the one unreadable thing in the rail. */}
      {({ isActive }) => (
        <>
          <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-gold" : tint)} />
          {label}
        </>
      )}
    </Link>
  );
}

/* ------------------------------------------------------------------ *
 * The phone and tablet header
 * ------------------------------------------------------------------ */

/**
 * The same eleven, above the page, where there is no room for a rail.
 *
 * Deep green chrome carrying the brand into the back office, with a gold
 * hairline under it. The storefront's restraint is the right call for
 * customers; behind the counter, a screen someone looks at every morning can
 * afford to look like it belongs to this shop.
 */
function TopBar({ email }: { email: string | null }) {
  return (
    <header className="bg-gradient-to-br from-primary-deep via-primary to-primary-deep lg:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-4 px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-gold/15 text-gold">
            <Gem className="h-5 w-5" strokeWidth={1.4} />
          </span>
          <span>
            <span className="block font-display text-lg leading-tight tracking-wide text-ivory">
              Al-Madina
            </span>
            <span className="block text-[10px] font-semibold tracking-[0.25em] text-gold uppercase">
              Admin
            </span>
          </span>
        </div>

        {/*
          Eleven tabs laid out in a row need well over a thousand pixels, and a
          phone offers 343. They used to be given `flex-1` and no way to wrap,
          so each one was squeezed to a sliver of the width and the labels were
          unreadable. On a phone they become a three-up grid of stacked
          icon-and-label tiles — every tab visible without scrolling or hiding,
          and a target big enough for a thumb. Three across rather than four
          because a third of 343px is a roomier target than a quarter. From sm
          up they sit in a single row, wrapping if the screen runs out.
        */}
        <nav className="order-3 grid w-full grid-cols-3 gap-1 sm:order-none sm:flex sm:w-auto sm:flex-wrap">
          {NAV.map((item) => (
            <NavTab key={item.to} {...item} />
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-4 text-xs">
          {/*
            The site link used to disappear below sm, which is the one place
            someone is most likely to want it — checking on a phone whether an
            edit came out right. It keeps its label where there is room and
            falls back to the icon alone, still a full-sized target.
          */}
          <a
            href="/"
            title="View site"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] px-2 text-champagne/70 transition-colors hover:text-gold sm:min-h-0 sm:px-0"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">View site</span>
            <span className="sr-only sm:hidden">View site</span>
          </a>
          <span className="hidden text-champagne/60 md:inline">{email}</span>
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-gold/40 px-3 font-medium text-champagne transition-colors hover:bg-gold hover:text-primary sm:min-h-0 sm:py-1.5"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
      <div className="h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
    </header>
  );
}

function NavTab({
  to,
  exact,
  icon: Icon,
  label,
}: {
  to: string;
  exact?: boolean | undefined;
  icon: ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: exact ?? false }}
      className="inline-flex flex-col items-center justify-center gap-1 rounded-[10px] px-1 py-2.5 text-[11px] leading-tight font-medium text-champagne/70 transition-colors hover:bg-ivory/10 hover:text-ivory sm:flex-row sm:gap-2 sm:px-3 sm:py-2 sm:text-sm"
      activeProps={{ className: "bg-gold text-primary hover:bg-gold hover:text-primary" }}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {label}
    </Link>
  );
}

function Centred({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-primary-deep via-primary to-primary-deep px-4 py-10">
      <div className="w-full max-w-sm text-center">{children}</div>
    </div>
  );
}

/**
 * A light card to stand content on.
 *
 * The gradient behind it is the brand's deep green, and text placed straight
 * onto it has to be light — which is a trap, because every shared control here
 * (labels, inputs, the primary button, field errors) is built for a light
 * ground. Giving the form its own surface keeps all of those correct instead of
 * re-colouring each one and missing some.
 */
function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[18px] bg-card shadow-[var(--shadow-lift)]">
      <div className="h-1 bg-gradient-to-r from-gold via-champagne to-gold" aria-hidden="true" />
      <div className="p-8">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sign in
// ---------------------------------------------------------------------------

const signInSchema = z.object({
  email: z.string().trim().email("Please check the email address."),
  password: z.string().min(1, "Please enter your password."),
});

type SignInValues = z.infer<typeof signInSchema>;

function SignInScreen({ onSignedIn }: { onSignedIn: () => void }) {
  const [failure, setFailure] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({ resolver: zodResolver(signInSchema) });

  async function onSubmit(values: SignInValues) {
    setFailure(null);
    try {
      await signIn(values.email, values.password);
      // The auth listener picks the new session up; this covers the case where
      // it fired before the component mounted.
      onSignedIn();
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Could not sign in.");
    }
  }

  return (
    <Centred>
      <Panel>
        <h1 className="font-display text-3xl font-light tracking-wide text-primary">
          Al-Madina Admin
        </h1>
        {/* ink/70 not warmgrey: warmgrey lands at 3.96:1 on white, under AA. */}
        <p className="mt-2 text-sm text-ink/70">Staff sign-in.</p>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-4 text-left">
          <div>
            <Label htmlFor="admin-email">Email</Label>
            <Input
              id="admin-email"
              type="email"
              autoComplete="username"
              className="mt-1.5"
              {...register("email")}
            />
            <FieldError message={errors.email?.message} />
          </div>

          <div>
            <Label htmlFor="admin-password">Password</Label>
            <Input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              className="mt-1.5"
              {...register("password")}
            />
            <FieldError message={errors.password?.message} />
          </div>

          {failure ? (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          ) : null}

          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Sign in
          </Button>
        </form>
      </Panel>

      <p className="mt-6 text-xs leading-relaxed text-champagne/70">
        Accounts are created in the Supabase dashboard, not here. There is no sign-up and no
        password reset by design — ask whoever administers the project.
      </p>
    </Centred>
  );
}

function NotAdminScreen({ email, error }: { email: string | null; error: string | null }) {
  return (
    <Centred>
      <Panel>
        <h1 className="font-display text-2xl font-light tracking-wide text-primary">
          Not an administrator
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink/70">
          {error ??
            `${email ?? "This account"} is signed in but is not listed as staff, so there is nothing here to show.`}
        </p>
        <Button variant="outline" className="mt-6" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Panel>
    </Centred>
  );
}
