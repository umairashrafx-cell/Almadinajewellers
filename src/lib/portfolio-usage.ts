import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

/**
 * What the shop may know about My Gold Portfolio: totals, and nothing else.
 *
 * The admin panel's one window onto the feature. portfolio_usage_summary()
 * (20261217090000_gold_portfolio.sql) is the only thing an administrator can
 * read about it. It refuses anybody who is not one, and what it returns has no
 * name, no number and no per-person figure in it. Every policy on the
 * portfolio tables deliberately leaves out the `OR is_admin()` the rest of the
 * database has, so this file cannot reach further even by mistake.
 */

export type PortfolioUsage = {
  /** Sign-ins that have a portfolio at all. */
  portfolios: number;
  /** Those with at least one entry. */
  active: number;
  entries: number;
  /** Entries made in the last thirty days. */
  recentEntries: number;
  /**
   * Gold held across every portfolio together: purchases less sales, in grams.
   * Only ever one figure. A per-person one would be a portfolio by another name.
   */
  heldGrams: number;
  /** Entries per purity, highest karat first. Entries, not people. */
  purities: Array<{ purity: string; entries: number }>;
};

/** The functions are newer than the generated Database type. See portfolio-account.ts. */
const untyped = supabase as unknown as SupabaseClient;

/** A number as PostgREST sends one (numeric arrives as a string), or null. */
function figure(value: unknown): number | null {
  // Number(null) and Number("") are 0: a missing figure is not a zero.
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function count(value: unknown): number | null {
  const n = figure(value);
  return n !== null && n >= 0 ? n : null;
}

/** Where a purity sits on the karat scale, for the order the chips are in. */
function fineness(purity: string): number {
  const karat = Number.parseFloat(purity);
  return Number.isFinite(karat) ? karat : -1;
}

/**
 * The function's one row, as the screen needs it. `null` when it is not the
 * shape this file knows: a figure that cannot be read is not shown as a zero.
 */
export function readUsage(row: unknown): PortfolioUsage | null {
  if (typeof row !== "object" || row === null) return null;
  const fields = row as Record<string, unknown>;

  const portfolios = count(fields["portfolios"]);
  const active = count(fields["active_portfolios"]);
  const entries = count(fields["entries"]);
  const recentEntries = count(fields["entries_30d"]);
  // Held gold can be negative only if the oversell guard failed. It is not
  // hidden if it ever is.
  const heldGrams = figure(fields["total_grams"]);

  if (
    portfolios === null ||
    active === null ||
    entries === null ||
    recentEntries === null ||
    heldGrams === null
  ) {
    return null;
  }

  const spread = fields["purities"];
  const purities =
    typeof spread === "object" && spread !== null && !Array.isArray(spread)
      ? Object.entries(spread as Record<string, unknown>)
          .map(([purity, n]) => ({ purity, entries: count(n) ?? 0 }))
          .filter((row) => row.entries > 0)
          .sort((a, b) => fineness(b.purity) - fineness(a.purity))
      : [];

  return { portfolios, active, entries, recentEntries, heldGrams, purities };
}

/** Read the totals. Throws for anybody who is not an administrator. */
export async function fetchPortfolioUsage(): Promise<PortfolioUsage> {
  const { data, error } = await untyped.rpc("portfolio_usage_summary");
  if (error) throw new Error("Could not read the portfolio totals.");

  const usage = readUsage(Array.isArray(data) ? data[0] : data);
  if (!usage) throw new Error("The portfolio totals came back in a shape this page cannot read.");
  return usage;
}
