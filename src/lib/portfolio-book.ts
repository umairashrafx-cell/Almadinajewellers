/**
 * My Gold Portfolio: the whole book, searched, and what was changed in it.
 *
 * Pure, like ./portfolio. The transactions screen hands over the rows it has
 * and what was typed in the search box; the changes screen hands over the
 * audit rows. Nothing here reaches the network.
 */

import type { PortfolioEntry, PortfolioKind } from "./portfolio";
import { sortEntries } from "./portfolio";

// ---------------------------------------------------------------------------
// Finding entries
// ---------------------------------------------------------------------------

export type BookFilter = {
  /** Matched against who it was with and the notes, case ignored. */
  query: string;
  /** "YYYY-MM-DD", inclusive, or null for no bound. */
  from: string | null;
  to: string | null;
};

export const NO_FILTER: BookFilter = { query: "", from: null, to: null };

/**
 * The entries that match, newest first.
 *
 * Newest first is the order a book is read in: the question is nearly always
 * "what did I last do", and the weighted average, which needs oldest first,
 * is worked out elsewhere from the whole book and never from a filtered one.
 *
 * The search covers the two boxes a person types in themselves -- who it was
 * with, and the notes -- which is what they will remember an entry by
 * ("the set from Lahore"). Figures are found by date, not by searching for
 * digits that may be written three ways.
 */
export function findEntries(
  entries: readonly PortfolioEntry[],
  filter: BookFilter,
): PortfolioEntry[] {
  const words = filter.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);

  return sortEntries(entries)
    .reverse()
    .filter((entry) => {
      if (filter.from && entry.happened_on < filter.from) return false;
      if (filter.to && entry.happened_on > filter.to) return false;
      if (words.length === 0) return true;

      const text = `${entry.counterparty ?? ""} ${entry.notes ?? ""}`.toLocaleLowerCase();
      return words.every((word) => text.includes(word));
    });
}

/** True when anything narrows the list, so the screen can say how many of
 *  how many it is showing, and offer to clear it. */
export function isFiltered(filter: BookFilter): boolean {
  return filter.query.trim() !== "" || filter.from !== null || filter.to !== null;
}

// ---------------------------------------------------------------------------
// The audit trail
// ---------------------------------------------------------------------------

export type AuditAction = "insert" | "update" | "delete";

/**
 * One row of gold_portfolio_audit: a change to one entry, with the whole row
 * as it was before and after. Written by a trigger and by nothing else.
 */
export type AuditRow = {
  id: number;
  transaction_id: string;
  action: AuditAction;
  old_row: Record<string, unknown> | null;
  new_row: Record<string, unknown> | null;
  changed_at: string;
};

/** The fields a person can change, in the order the form asks for them. */
export const AUDITED_FIELDS = [
  "happened_on",
  "purity",
  "weight_g",
  "rate_per_tola_pkr",
  "amount_paid_pkr",
  "making_charges_pkr",
  "other_charges_pkr",
  "counterparty",
  "notes",
] as const;

export type AuditedField = (typeof AUDITED_FIELDS)[number];

export type AuditChange = {
  field: AuditedField;
  from: string | number | null;
  to: string | number | null;
};

const NUMERIC: ReadonlySet<AuditedField> = new Set([
  "weight_g",
  "rate_per_tola_pkr",
  "amount_paid_pkr",
  "making_charges_pkr",
  "other_charges_pkr",
]);

/** A stored value, as the screen shows it: a number for the figures, text
 *  for the rest, and null for an empty box. */
function valueOf(row: Record<string, unknown> | null, field: AuditedField): string | number | null {
  const raw = row?.[field];
  if (raw === null || raw === undefined) return null;

  if (NUMERIC.has(field)) {
    const n = typeof raw === "string" ? Number(raw.trim()) : typeof raw === "number" ? raw : NaN;
    return Number.isFinite(n) ? n : null;
  }

  const text = String(raw).trim();
  return text === "" ? null : text;
}

/**
 * What an edit changed, field by field. Empty for an insert or a delete, and
 * for an update that touched nothing a person sees -- saving a form without
 * changing it still stamps updated_at, and that is not a change worth a line.
 *
 * Figures are compared as numbers. jsonb keeps a numeric as it was written,
 * so "11.664" and "11.6640" are the same weight and must not show as an edit.
 */
export function auditChanges(row: AuditRow): AuditChange[] {
  if (row.action !== "update") return [];

  const changes: AuditChange[] = [];
  for (const field of AUDITED_FIELDS) {
    const from = valueOf(row.old_row, field);
    const to = valueOf(row.new_row, field);
    if (from !== to) changes.push({ field, from, to });
  }
  return changes;
}

/** The entry an audit row is about, enough to name it in a list: what it
 *  was, when, which gold and how much. */
export type AuditSubject = {
  kind: PortfolioKind | null;
  happenedOn: string | null;
  purity: string | null;
  weightG: number | null;
};

/**
 * The entry as it stands after the change, or as it was before a delete.
 *
 * The row is read from the audit's own copy and never looked up in the book:
 * a deleted entry is not there to look up, which is the case this trail
 * exists for.
 */
export function auditSubject(row: AuditRow): AuditSubject {
  const source = row.new_row ?? row.old_row;
  const kind = source?.["kind"];
  const day = source?.["happened_on"];
  const purity = source?.["purity"];
  const weight = valueOf(source, "weight_g");

  return {
    kind: kind === "purchase" || kind === "sale" ? kind : null,
    happenedOn: typeof day === "string" ? day : null,
    purity: typeof purity === "string" ? purity : null,
    weightG: typeof weight === "number" ? weight : null,
  };
}

/**
 * Newest first, with the rows a person would not call a change left out: an
 * update that moved nothing they can see.
 */
export function auditTrail(rows: readonly AuditRow[]): AuditRow[] {
  return [...rows]
    .filter((row) => row.action !== "update" || auditChanges(row).length > 0)
    .sort((a, b) => b.changed_at.localeCompare(a.changed_at) || b.id - a.id);
}
