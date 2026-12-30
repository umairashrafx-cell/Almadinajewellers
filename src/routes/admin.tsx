import { useState, type ComponentType, type ReactNode } from "react";
import { Outlet, createFileRoute, Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  BarChart3,
  Calculator,
  CalendarCheck,
  Coins,
  Inbox,
  LayoutGrid,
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
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/admin/ui";

import { useAdminSession } from "@/hooks/use-admin-session";
import {
  fetchAllReviews,
  fetchCustomOrders,
  fetchEnquiries,
  fetchOrders,
  signIn,
  signOut,
} from "@/lib/admin";
import { fetchAppointments } from "@/lib/appointments";
import { pktDay } from "@/lib/pkt";
import { fetchRateSnapshot } from "@/lib/rates";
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

  return <Panel email={email} />;
}

/**
 * The panel, once it is known that somebody on the staff is looking at it.
 *
 * Its own component so that the counts below are only ever asked for by a
 * signed-in administrator. Anybody else would be refused all five.
 */
function Panel({ email }: { email: string | null }) {
  const waiting = useWaiting();

  return (
    <div className="admin-page min-h-screen md:flex">
      <SideRail email={email} waiting={waiting} />
      <PhoneHeader />

      {/*
        The screens themselves. `min-w-0` because a flex child defaults to its
        content's width, and the widest tables on these screens would push the
        rail off the left of the window rather than scroll inside their own
        card. The room at the foot is for the bar pinned there on a phone.
      */}
      <main className="min-w-0 flex-1 px-4 pt-5 pb-[calc(var(--admin-nav)+2rem)] sm:px-6 md:pt-8 lg:px-8 lg:pt-10">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>

      <BottomBar email={email} waiting={waiting} />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Where the eleven screens are listed, once
 * ------------------------------------------------------------------ *
 *
 * Read twice -- by the rail down the side and by the bar along the bottom of
 * a phone -- so that adding a screen is one line rather than two that can
 * disagree.
 *
 * Customers sits between Visits and Products: the four before it are what
 * arrived overnight and who is coming in, which is how a morning starts, and
 * the counter book is read when somebody is standing there rather than at
 * opening.
 */
type Section = {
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
  /** One of the four a phone keeps a tap away. The rest are behind More. */
  daily?: boolean;
};

const NAV: readonly Section[] = [
  { to: "/admin", label: "Enquiries", icon: Inbox, tint: "text-enquiry", daily: true },
  { to: "/admin/orders", label: "Orders", icon: Package, tint: "text-piece", daily: true },
  { to: "/admin/custom-orders", label: "Custom orders", icon: Sparkles, tint: "text-bridal" },
  { to: "/admin/appointments", label: "Visits", icon: CalendarCheck, tint: "text-callback" },
  {
    to: "/admin/customers",
    label: "Customers",
    icon: Users,
    tint: "text-settled",
    daily: true,
  },
  { to: "/admin/products", label: "Products", icon: Gem, tint: "text-gold-deep" },
  { to: "/admin/reviews", label: "Reviews", icon: Star, tint: "text-caution" },
  { to: "/admin/categories", label: "Categories", icon: FolderTree, tint: "text-silver" },
  { to: "/admin/rates", label: "Gold rate", icon: Coins, tint: "text-gold-deep", daily: true },
  { to: "/admin/calculator", label: "Calculator", icon: Calculator, tint: "text-enquiry" },
  { to: "/admin/reports", label: "Reports", icon: BarChart3, tint: "text-bridal" },
];

/** Enquiries is at /admin itself, which every other screen starts with. */
const exactly = (to: string) => ({ exact: to === "/admin" });

/* ------------------------------------------------------------------ *
 * What is waiting
 * ------------------------------------------------------------------ */

/** Per screen: how many things there need somebody, or "due" where it is one
 *  job that has not been done today. Absent when there is nothing. */
type Waiting = Readonly<Record<string, number | "due" | undefined>>;

/**
 * The counts beside the names, so that knowing whether anybody has written in
 * does not take opening five screens to find out.
 *
 * Each query is the one its own screen runs, under the same key. The rows are
 * therefore already there when the screen is opened, and marking an enquiry
 * handled corrects the count here without this having to be told. A count that
 * cannot be read is left out rather than shown as nothing waiting.
 */
function useWaiting(): Waiting {
  const enquiries = useQuery({
    queryKey: ["admin", "enquiries"],
    queryFn: fetchEnquiries,
    select: (rows) => rows.filter((row) => !row.handled).length,
  });
  const orders = useQuery({
    queryKey: ["admin", "orders"],
    queryFn: fetchOrders,
    select: (rows) => rows.filter((row) => row.status === "new").length,
  });
  const custom = useQuery({
    queryKey: ["admin", "custom-orders"],
    queryFn: fetchCustomOrders,
    select: (rows) => rows.filter((row) => row.status === "new").length,
  });
  const visits = useQuery({
    queryKey: ["admin", "appointments"],
    queryFn: fetchAppointments,
    select: (rows) => rows.filter((row) => row.status === "requested").length,
  });
  const reviews = useQuery({
    queryKey: ["admin", "reviews"],
    queryFn: fetchAllReviews,
    select: (rows) => rows.filter((row) => row.status === "pending").length,
  });
  const rates = useQuery({ queryKey: ["rates", "snapshot"], queryFn: fetchRateSnapshot });

  return {
    "/admin": enquiries.data,
    "/admin/orders": orders.data,
    "/admin/custom-orders": custom.data,
    "/admin/appointments": visits.data,
    "/admin/reviews": reviews.data,
    // Every price on the site is struck from this, so a morning without one
    // is the site quoting yesterday.
    "/admin/rates": rates.data && rates.data.date !== pktDay(new Date()) ? "due" : undefined,
  };
}

/** A count, or a plain dot for a job that is due. Nothing when neither. */
function Badge({ of, className }: { of: Waiting[string]; className?: string }) {
  if (!of) return null;
  if (of === "due") {
    return (
      <span className={cn("grid h-5 w-5 place-items-center", className)}>
        <span className="h-2.5 w-2.5 rounded-full bg-bridal ring-2 ring-card" aria-hidden="true" />
        <span className="sr-only">, not published today</span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "nums grid h-5 min-w-5 place-items-center rounded-full bg-bridal px-1.5 text-xs leading-none font-semibold text-ivory ring-2 ring-card",
        className,
      )}
    >
      {of > 99 ? "99+" : of}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * The rail
 * ------------------------------------------------------------------ */

/**
 * Eleven screens down the side, from a tablet up.
 *
 * They used to be eleven tabs across the top, which needs well over a
 * thousand pixels of a window that also has to hold the page title and the
 * account controls, so they wrapped onto a second row and the chrome took a
 * fifth of the screen before a single figure was on it. Down the left they
 * cost a column and no height at all, every one of them is visible without
 * wrapping, and the labels are read rather than guessed from an icon.
 *
 * On a tablet the column is narrow and each label sits under its icon; from lg
 * there is width for the two side by side. A phone has the bar at the bottom.
 */
function SideRail({ email, waiting }: { email: string | null; waiting: Waiting }) {
  const foot =
    "flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-[10px] px-1 py-2 text-xs text-warmgrey transition-colors hover:bg-champagne/30 hover:text-primary lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm pointer-fine:lg:min-h-9 pointer-fine:lg:py-1.5";

  return (
    <aside className="admin-rail sticky top-0 hidden h-screen w-[5.5rem] shrink-0 flex-col md:flex lg:w-60">
      <div className="flex items-center justify-center gap-3 px-3 pt-5 pb-4 lg:justify-start lg:px-5">
        <Mark className="h-10 w-10 bg-primary text-gold" />
        <span className="hidden font-display text-xl leading-tight font-medium text-primary lg:block">
          Al-Madina Admin
        </span>
      </div>

      {/* Scrolls on a short window rather than pushing the account block off. */}
      <nav className="flex-1 overflow-y-auto px-2 pb-4 lg:px-3" aria-label="Admin sections">
        {NAV.map((item) => (
          <RailLink key={item.to} {...item} waiting={waiting[item.to]} />
        ))}
      </nav>

      <div className="border-t border-ink/8 px-2 py-3 lg:px-3">
        {email ? (
          <p className="hidden truncate px-3 pb-1 text-xs text-warmgrey lg:block" title={email}>
            {email}
          </p>
        ) : null}
        <a href="/" className={foot}>
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          View site
        </a>
        <button type="button" onClick={() => void signOut()} className={foot}>
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </aside>
  );
}

/**
 * One line of the rail. The screen you are on is a green pill, not a tint.
 *
 * Shorter under a mouse than under a finger: at 44px the eleven of them did not
 * fit a laptop's window, and Reports sat half hidden behind a scrollbar.
 */
function RailLink({
  to,
  label,
  icon: Icon,
  tint,
  waiting,
}: Section & { waiting: Waiting[string] }) {
  return (
    <Link
      to={to}
      activeOptions={exactly(to)}
      className="relative mb-0.5 flex min-h-11 flex-col items-center justify-center gap-1 rounded-[10px] px-1 py-2 text-center text-xs leading-tight font-medium transition-colors lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-left lg:text-sm pointer-fine:lg:min-h-9 pointer-fine:lg:py-1.5"
      /* Two sets that never meet. The label's own grey used to be in the shared
         class with ivory laid over it, and the stylesheet settled that in the
         grey's favour: the name of the screen you were on could not be read. */
      activeProps={{ className: "bg-primary text-ivory" }}
      inactiveProps={{ className: "text-ink/75 hover:bg-champagne/30 hover:text-primary" }}
    >
      {({ isActive }) => (
        <>
          <Icon
            className={cn("h-5 w-5 shrink-0 lg:h-4 lg:w-4", isActive ? "text-gold" : tint)}
            aria-hidden="true"
          />
          {label}
          <Badge of={waiting} className="absolute top-1 right-2 lg:static lg:ml-auto" />
        </>
      )}
    </Link>
  );
}

/** The diamond on its tile. */
function Mark({ className }: { className?: string }) {
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-[11px]", className)}>
      <Gem className="h-5 w-5" strokeWidth={1.4} aria-hidden="true" />
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * The phone
 * ------------------------------------------------------------------ */

/** Whose panel this is, on one line, and the way back to the website. */
function PhoneHeader() {
  return (
    <header className="flex h-14 items-center gap-2.5 bg-primary pr-1.5 pl-4 md:hidden">
      <Mark className="h-8 w-8 bg-gold/15 text-gold" />
      <span className="font-display text-lg font-medium text-ivory">Al-Madina Admin</span>
      <a
        href="/"
        className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm text-champagne transition-colors hover:text-gold"
      >
        View site
        <ExternalLink className="h-4 w-4" aria-hidden="true" />
      </a>
    </header>
  );
}

const tab =
  "flex h-full w-full flex-col items-center justify-center gap-0.5 text-xs leading-tight transition-colors";
const tabActive = "font-semibold text-primary";
const tabIdle = "font-medium text-ink/70";

/** The icon of a tab, in a green lozenge on the one you are on. */
function TabIcon({
  icon: Icon,
  active,
  waiting,
}: {
  icon: Section["icon"];
  active: boolean;
  waiting: Waiting[string];
}) {
  return (
    <span
      className={cn(
        "relative grid h-7 w-14 place-items-center rounded-full transition-colors",
        active && "bg-primary text-gold",
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
      <Badge of={waiting} className="absolute -top-1 left-9" />
    </span>
  );
}

/**
 * The sections, under the thumb.
 *
 * They were a grid of eleven tiles at the top of every screen, which was
 * three hundred pixels to scroll past to reach the work and the same three
 * hundred to scroll back up through to go anywhere else. Pinned to the foot,
 * the four that are opened every day are one tap from anywhere on any screen
 * and cost the page a single line. The other seven are a tap behind More,
 * which carries their counts so that nothing waits there unseen.
 */
function BottomBar({ email, waiting }: { email: string | null; waiting: Waiting }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  const daily = NAV.filter((item) => item.daily);
  const rest = NAV.filter((item) => !item.daily);
  const inMore = rest.some((item) => pathname.startsWith(item.to));
  const waitingInMore = rest.reduce((sum, item) => sum + (Number(waiting[item.to]) || 0), 0);

  return (
    <>
      <nav
        aria-label="Admin sections"
        className="fixed inset-x-0 bottom-0 z-30 grid h-[var(--admin-nav)] grid-cols-5 border-t border-ink/10 bg-card pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-8px_24px_-18px_oklch(0.22_0.006_80/0.5)] md:hidden"
      >
        {daily.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={exactly(item.to)}
            className={tab}
            activeProps={{ className: tabActive }}
            inactiveProps={{ className: tabIdle }}
          >
            {({ isActive }) => (
              <>
                <TabIcon icon={item.icon} active={isActive} waiting={waiting[item.to]} />
                {item.label}
              </>
            )}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(tab, inMore ? tabActive : tabIdle)}
        >
          <TabIcon icon={LayoutGrid} active={inMore} waiting={waitingInMore} />
          More
        </button>
      </nav>

      <Drawer open={open} onOpenChange={setOpen} shouldScaleBackground={false}>
        <DrawerContent className="rounded-t-[20px] border-0 bg-ivory px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:hidden">
          <DrawerTitle className="sr-only">More sections</DrawerTitle>
          <DrawerDescription className="sr-only">
            The other admin screens, the website and signing out.
          </DrawerDescription>

          <nav className="mt-4 grid grid-cols-2 gap-2" aria-label="More sections">
            {rest.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className="flex min-h-14 items-center gap-3 rounded-[12px] border px-3.5 text-sm font-medium"
                activeProps={{ className: "border-primary bg-primary text-ivory" }}
                inactiveProps={{ className: "border-ink/8 bg-card text-ink" }}
              >
                {({ isActive }) => (
                  <>
                    <item.icon
                      className={cn("h-5 w-5 shrink-0", isActive ? "text-gold" : item.tint)}
                      aria-hidden="true"
                    />
                    {item.label}
                    <Badge of={waiting[item.to]} className="ml-auto" />
                  </>
                )}
              </Link>
            ))}
          </nav>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-ink/8 pt-3">
            <p className="min-w-0 truncate text-[13px] text-warmgrey">{email}</p>
            <Button variant="outline" onClick={() => void signOut()}>
              <LogOut aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
    </>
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
function Sheet({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[18px] bg-card p-6 shadow-[var(--shadow-lift)] sm:p-8">{children}</div>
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
      <Sheet>
        <Mark className="mx-auto h-12 w-12 bg-primary text-gold" />
        <h1 className="mt-4 font-display text-3xl font-medium text-primary">Al-Madina Admin</h1>
        <p className="mt-1 text-sm text-ink/75">Staff sign-in</p>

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
      </Sheet>

      <p className="mt-6 text-sm leading-relaxed text-champagne">
        Locked out? Ask whoever looks after the website for a new password.
      </p>
    </Centred>
  );
}

function NotAdminScreen({ email, error }: { email: string | null; error: string | null }) {
  return (
    <Centred>
      <Sheet>
        <h1 className="font-display text-2xl font-medium text-primary">Not an administrator</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink/75">
          {error ??
            `${email ?? "This account"} is signed in but is not listed as staff, so there is nothing here to show.`}
        </p>
        <Button variant="outline" className="mt-6" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Sheet>
    </Centred>
  );
}
