import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";

import { BreadcrumbSchema, type Crumb } from "@/components/seo/BreadcrumbSchema";
import { cn } from "@/lib/utils";

/** The trail back up the site. Its last entry is the current page. */
export function Crumbs({
  trail,
  home = "Home",
  className,
}: {
  trail: Crumb[];
  /** The word for Home, where the page is read in Urdu. */
  home?: string;
  className?: string;
}) {
  const crumbs = [{ name: home, path: "/" }, ...trail];

  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-warmgrey">
        {crumbs.map((crumb, i) => (
          <li key={crumb.path} className="flex items-center gap-1.5">
            {i > 0 ? (
              <ChevronRight
                className="h-3 w-3 shrink-0 opacity-60 rtl:-scale-x-100"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            ) : null}
            {i === crumbs.length - 1 ? (
              <span aria-current="page" className="text-ink">
                {crumb.name}
              </span>
            ) : (
              <Link to={crumb.path} className="transition-colors hover:text-gold-deep">
                {crumb.name}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The top of an inner page: trail, title, and a short introduction set beside
 * the title on a wide screen.
 *
 * On the page's own ivory. Every inner page used to open with a dark green
 * band, three hundred pixels of it, before the first piece or the first
 * answer; the green is kept now for the bands that have earned it.
 *
 * The breadcrumb's structured data comes with it, so a page that shows the
 * trail always describes it too. `trail` is everything after Home.
 */
export function PageHero({
  title,
  intro,
  trail,
  home,
  children,
  className,
}: {
  title: ReactNode;
  intro?: ReactNode;
  trail: Crumb[];
  home?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-b border-gold/25", className)}>
      <BreadcrumbSchema trail={trail} />
      <div className="rise-in mx-auto max-w-7xl px-4 pb-9 pt-6 sm:px-6 lg:px-8 lg:pb-14">
        <Crumbs trail={trail} {...(home ? { home } : {})} />
        <div className="mt-7 grid gap-x-16 gap-y-4 lg:mt-12 lg:grid-cols-12 lg:items-end">
          <h1 className="type-title text-primary lg:col-span-7">{title}</h1>
          {intro ? (
            <p className="max-w-[58ch] text-base leading-relaxed text-ink/75 lg:col-span-5">
              {intro}
            </p>
          ) : null}
        </div>
        {children ? <div className="mt-7">{children}</div> : null}
      </div>
    </section>
  );
}
