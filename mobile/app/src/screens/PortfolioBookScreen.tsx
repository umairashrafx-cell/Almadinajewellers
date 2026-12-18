import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { DateRangeInput, type DateRangeInputProps } from "@astryxdesign/core/DateRangeInput";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { MetadataList, MetadataListItem } from "@astryxdesign/core/MetadataList";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import { FileText, History, ImageDown, Pencil, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { formatLedgerPKR } from "@/lib/customers";
import { ledgerDay, pktDay, pktTime } from "@/lib/pkt";
import type { PortfolioEntry } from "@/lib/portfolio";
import { AUDIT_LIMIT, deletePortfolioEntry, fetchMyPortfolioAudit } from "@/lib/portfolio-account";
import {
  auditChanges,
  auditSubject,
  auditTrail,
  findEntries,
  isFiltered,
  type AuditedField,
  type AuditRow,
} from "@/lib/portfolio-book";
import { EARLIEST_DAY, shortfallAfter } from "@/lib/portfolio-entry";
import { TOLA_IN_GRAMS, type RateSnapshot } from "@/lib/rates";
import { renderPortfolioCard, renderPortfolioPdf } from "@/lib/share-card";
import { portfolioFileName } from "@/lib/share";
import { SITE } from "@/lib/site";
import { ledgerDayUrdu, ledgerProblem } from "@/lib/strings/ledger";

import { AstryxFrame, ScreenHeader } from "../components/AstryxFrame";
import { shareImage } from "../lib/share";
import { useT } from "../lib/strings";

/*
 * My Gold Portfolio's inner pages, past the dashboard: the whole book, one
 * entry, and what has been changed. Loaded together and only when one of them
 * is opened, like the entry form, because all three are Astryx.
 *
 * Every figure is the library's (src/lib/portfolio-book.ts, ./portfolio,
 * ./portfolio-entry). These screens choose what to show and in which words,
 * and do no arithmetic of their own.
 */

type T = ReturnType<typeof useT>;

/** A day in the book, with its year, in the screen's language. */
function day(t: T, iso: string): string {
  return t.lang === "ur" ? ledgerDayUrdu(iso) : ledgerDay(iso);
}

function grams(t: T, g: number): string {
  return `${Number.isFinite(g) ? g.toFixed(3) : "—"} ${t.lang === "ur" ? "گرام" : "g"}`;
}

function tola(t: T, g: number): string {
  const value = g / TOLA_IN_GRAMS;
  return `${Number.isFinite(value) ? value.toFixed(3) : "—"} ${t.lang === "ur" ? "تولہ" : "tola"}`;
}

/** Who the gold came from or went to, under the day and weight in a book row.
 *  A line of its own: a shop's name is usually Latin letters, and run on in an
 *  Urdu line it broke at "Al-" and took the figures beside it into its own
 *  direction. */
function Counterparty({ name }: { name: string | null }) {
  const trimmed = name?.trim();
  return trimmed ? (
    <span className="block truncate">
      <bdi>{trimmed}</bdi>
    </span>
  ) : null;
}

/** What changed hands: all a purchase cost, making included, or what a sale
 *  brought in. The dashboard's recent list and the statement say the same. */
function handed(entry: PortfolioEntry): number {
  return Number(entry.kind === "sale" ? entry.amount_paid_pkr : entry.total_cost_pkr);
}

/** "Purchase · 22K · 11.664 g · Rs. 3,58,500", to name one entry in a line. */
function oneLine(t: T, entry: PortfolioEntry): string {
  return [
    t(entry.kind === "sale" ? "pfd.sale" : "pfd.purchase"),
    entry.purity,
    grams(t, Number(entry.weight_g)),
    formatLedgerPKR(handed(entry)),
  ].join(" · ");
}

// ---------------------------------------------------------------------------
// The whole book
// ---------------------------------------------------------------------------

type Range = NonNullable<DateRangeInputProps["value"]>;

export function PortfolioBookScreen(props: {
  entries: readonly PortfolioEntry[];
  board: RateSnapshot | undefined;
  notice: string | null;
  onOpen: (id: string) => void;
  onChanges: () => void;
  onBack: () => void;
}) {
  return (
    <AstryxFrame>
      <Book {...props} />
    </AstryxFrame>
  );
}

/**
 * Every entry, newest first, with a search over who it was with and the
 * notes, and a range of dates. A row opens the entry.
 *
 * The statement is made from the whole book whatever is filtered: it carries
 * the totals, and totals from a filtered list would be figures for a portfolio
 * nobody owns.
 */
function Book({
  entries,
  board,
  notice,
  onOpen,
  onChanges,
  onBack,
}: Parameters<typeof PortfolioBookScreen>[0]) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [range, setRange] = useState<Range | null>(null);

  const filter = { query, from: range?.start ?? null, to: range?.end ?? null };
  const found = findEntries(entries, filter);
  const narrowed = isFiltered(filter);

  return (
    <VStack gap={5}>
      <ScreenHeader title={t("pf.allEntries")} onBack={onBack} />

      {notice ? <Banner status="success" title={notice} /> : null}

      <VStack gap={3}>
        <TextInput
          type="search"
          label={t("pfb.search")}
          placeholder={t("pfb.searchHint")}
          value={query}
          onChange={setQuery}
          startIcon={<Icon icon={Search} />}
          hasClear
          autoComplete="off"
          enterKeyHint="search"
        />
        <DateRangeInput
          label={t("pfb.dates")}
          value={range}
          onChange={setRange}
          min={EARLIEST_DAY as Range["start"]}
          max={pktDay(new Date()) as Range["end"]}
          presentation="adaptive-bottom-sheet"
          hasClear
        />
      </VStack>

      <Text type="supporting" color="secondary" hasTabularNumbers>
        {narrowed
          ? t("pfb.countOf", { n: found.length, total: entries.length })
          : t("pfb.count", { n: entries.length })}
      </Text>

      {found.length === 0 ? (
        <EmptyState
          title={t("pfb.none")}
          isCompact
          actions={
            narrowed ? (
              <Button
                label={t("pfb.clear")}
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setRange(null);
                }}
              />
            ) : undefined
          }
        />
      ) : (
        <List hasDividers density="balanced">
          {found.map((entry) => (
            <ListItem
              key={entry.id}
              itemKey={entry.id}
              label={`${t(entry.kind === "sale" ? "pf.sold" : "pf.bought")} · ${entry.purity}`}
              description={
                <>
                  {day(t, entry.happened_on)} · {grams(t, Number(entry.weight_g))}
                  <Counterparty name={entry.counterparty} />
                </>
              }
              endContent={
                <Text
                  type="body"
                  weight="medium"
                  hasTabularNumbers
                  color={entry.kind === "sale" ? "accent" : "primary"}
                >
                  <bdi dir="ltr">{formatLedgerPKR(handed(entry))}</bdi>
                </Text>
              }
              onClick={() => onOpen(entry.id)}
            />
          ))}
        </List>
      )}

      <Statement entries={entries} board={board} />

      <Button
        label={t("pfb.changes")}
        variant="ghost"
        icon={<Icon icon={History} />}
        width="100%"
        onClick={onChanges}
      />
    </VStack>
  );
}

/** The whole book as a picture or a one-page PDF, through the share sheet. */
function Statement({
  entries,
  board,
}: {
  entries: readonly PortfolioEntry[];
  board: RateSnapshot | undefined;
}) {
  const t = useT();
  const [busy, setBusy] = useState<"jpg" | "pdf" | null>(null);
  const [fault, setFault] = useState<string | null>(null);

  if (entries.length === 0) return null;

  async function send(kind: "jpg" | "pdf") {
    setBusy(kind);
    setFault(null);
    const at = new Date();
    try {
      const card = { entries, board, at };
      const blob =
        kind === "jpg" ? await renderPortfolioCard(card) : await renderPortfolioPdf(card);
      await shareImage({
        blob,
        filename: portfolioFileName(at, kind),
        title: t("pfb.statement"),
        // No figures in the caption: they are all in the file.
        text: SITE.name,
      });
    } catch {
      setFault(t("pfb.sendFailed"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <VStack gap={2}>
      <HStack gap={2}>
        <Button
          label={busy === "jpg" ? t("pfb.making") : t("pfb.picture")}
          variant="secondary"
          icon={<Icon icon={ImageDown} />}
          width="100%"
          isLoading={busy === "jpg"}
          isDisabled={busy !== null}
          onClick={() => void send("jpg")}
        />
        <Button
          label={busy === "pdf" ? t("pfb.making") : t("pfb.pdf")}
          variant="secondary"
          icon={<Icon icon={FileText} />}
          width="100%"
          isLoading={busy === "pdf"}
          isDisabled={busy !== null}
          onClick={() => void send("pdf")}
        />
      </HStack>
      {fault ? <Banner status="error" title={fault} /> : null}
    </VStack>
  );
}

// ---------------------------------------------------------------------------
// One entry
// ---------------------------------------------------------------------------

export function PortfolioEntryDetail(props: {
  /** Undefined when the entry has gone from the book since it was opened. */
  entry: PortfolioEntry | undefined;
  entries: readonly PortfolioEntry[];
  notice: string | null;
  onEdit: () => void;
  onDeleted: () => void;
  onBack: () => void;
}) {
  return (
    <AstryxFrame>
      <Detail {...props} />
    </AstryxFrame>
  );
}

/**
 * One entry, every box of it, with the way to correct it and the way to
 * remove it.
 *
 * Removing asks first, and the question says the figure and that the entry
 * stays in the changes -- the plan's words. A purchase that a later sale came
 * out of cannot be removed, and the screen says so before the button is
 * pressed rather than after a refusal.
 */
function Detail({
  entry,
  entries,
  notice,
  onEdit,
  onDeleted,
  onBack,
}: Parameters<typeof PortfolioEntryDetail>[0]) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState<string | null>(null);

  if (!entry) {
    return (
      <VStack gap={6}>
        <ScreenHeader title={t("pf.allEntries")} onBack={onBack} />
        <Text type="body" color="secondary">
          {t("pfd.missing")}
        </Text>
      </VStack>
    );
  }

  const sale = entry.kind === "sale";
  const weight = Number(entry.weight_g);
  const making = Number(entry.making_charges_pkr);
  const other = Number(entry.other_charges_pkr);
  const blocked = !sale && shortfallAfter(entries, entry.id, null) !== null;

  const remove = async () => {
    setBusy(true);
    setFault(null);
    try {
      await deletePortfolioEntry(entry.id);
      setAsking(false);
      onDeleted();
    } catch (err) {
      setAsking(false);
      setFault(ledgerProblem(err instanceof Error ? err.message : "", t.lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <VStack gap={6}>
      <ScreenHeader title={t(sale ? "pfd.sale" : "pfd.purchase")} onBack={onBack} />

      {notice ? <Banner status="success" title={notice} /> : null}

      <MetadataList columns="single" label={{ position: "start", width: "42%" }}>
        <MetadataListItem label={t("pfe.date")}>{day(t, entry.happened_on)}</MetadataListItem>
        <MetadataListItem label={t("pfe.purity")}>
          <bdi dir="ltr">{entry.purity}</bdi>
        </MetadataListItem>
        <MetadataListItem label={t("pfe.weight")}>
          <Text type="inherit" hasTabularNumbers>
            {grams(t, weight)} · {tola(t, weight)}
          </Text>
        </MetadataListItem>
        <MetadataListItem label={t("pfe.rate")}>
          <Text type="inherit" hasTabularNumbers>
            <bdi dir="ltr">{formatLedgerPKR(Number(entry.rate_per_tola_pkr))}</bdi>{" "}
            {t("pfe.perTola")}
          </Text>
        </MetadataListItem>
        <MetadataListItem label={t(sale ? "pfe.amountReceived" : "pfe.amountPaid")}>
          <Text type="inherit" hasTabularNumbers>
            <bdi dir="ltr">{formatLedgerPKR(Number(entry.amount_paid_pkr))}</bdi>
          </Text>
        </MetadataListItem>
        {!sale && making > 0 ? (
          <MetadataListItem label={t("pfe.making")}>
            <bdi dir="ltr">{formatLedgerPKR(making)}</bdi>
          </MetadataListItem>
        ) : null}
        {other > 0 ? (
          <MetadataListItem label={t("pfe.other")}>
            <bdi dir="ltr">{formatLedgerPKR(other)}</bdi>
          </MetadataListItem>
        ) : null}
        {!sale ? (
          <MetadataListItem label={t("pf.cost")}>
            <Text type="inherit" weight="semibold" hasTabularNumbers>
              <bdi dir="ltr">{formatLedgerPKR(Number(entry.total_cost_pkr))}</bdi>
            </Text>
          </MetadataListItem>
        ) : null}
        {entry.counterparty?.trim() ? (
          <MetadataListItem label={t(sale ? "pfe.to" : "pfe.from")}>
            {entry.counterparty}
          </MetadataListItem>
        ) : null}
        {entry.notes?.trim() ? (
          <MetadataListItem label={t("pfe.notes")}>{entry.notes}</MetadataListItem>
        ) : null}
      </MetadataList>

      {fault ? <Banner status="error" title={fault} /> : null}

      <VStack gap={2}>
        <Button
          label={t("pfd.edit")}
          variant="primary"
          size="lg"
          width="100%"
          icon={<Icon icon={Pencil} />}
          onClick={onEdit}
        />
        <Button
          label={t("pfd.delete")}
          variant="ghost"
          width="100%"
          icon={<Icon icon={Trash2} />}
          isDisabled={blocked || busy}
          onClick={() => setAsking(true)}
        />
        {blocked ? (
          <Text type="supporting" color="secondary" justify="center">
            {t("pfd.soldFromIt")}
          </Text>
        ) : null}
      </VStack>

      <AlertDialog
        isOpen={asking}
        onOpenChange={(open) => {
          if (!busy) setAsking(open);
        }}
        title={t("pfd.deleteTitle")}
        description={t("pfd.deleteBody", { what: oneLine(t, entry) })}
        actionLabel={t("pfd.delete")}
        cancelLabel={t("pf.cancel")}
        isActionLoading={busy}
        onAction={() => void remove()}
      />
    </VStack>
  );
}

// ---------------------------------------------------------------------------
// What was changed
// ---------------------------------------------------------------------------

export function PortfolioChangesScreen(props: { onBack: () => void }) {
  return (
    <AstryxFrame>
      <Changes {...props} />
    </AstryxFrame>
  );
}

type AuditLoad = { kind: "loading" } | { kind: "fault" } | { kind: "ready"; rows: AuditRow[] };

const FIELD_LABEL: Record<AuditedField, Parameters<T>[0]> = {
  happened_on: "pfe.date",
  purity: "pfe.purity",
  weight_g: "pfe.weight",
  rate_per_tola_pkr: "pfe.rate",
  amount_paid_pkr: "pfd.amount",
  making_charges_pkr: "pfe.making",
  other_charges_pkr: "pfe.other",
  counterparty: "pfc.with",
  notes: "pfe.notes",
};

/** One side of a change, as the entry screen would show it. */
function fieldValue(t: T, field: AuditedField, value: string | number | null): string {
  if (value === null) return "—";
  if (typeof value === "number") {
    if (field === "weight_g") return grams(t, value);
    if (field === "rate_per_tola_pkr") return `${formatLedgerPKR(value)} ${t("pfe.perTola")}`;
    return formatLedgerPKR(value);
  }
  return field === "happened_on" ? day(t, value) : value;
}

/**
 * The audit trail: every entry added, edited or removed, newest first, and
 * for an edit, each box that changed, from what to what.
 *
 * Read fresh each time it is opened and never kept on the phone, for the
 * reason the book is not. It is the customer's own record of their own
 * changes; the shop's admins have no way to read it.
 */
function Changes({ onBack }: { onBack: () => void }) {
  const t = useT();
  const [load, setLoad] = useState<AuditLoad>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoad({ kind: "loading" });
    fetchMyPortfolioAudit()
      .then((rows) => {
        if (!cancelled) setLoad({ kind: "ready", rows });
      })
      .catch(() => {
        if (!cancelled) setLoad({ kind: "fault" });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const trail = useMemo(() => (load.kind === "ready" ? auditTrail(load.rows) : []), [load]);
  const arrow = t.lang === "ur" ? "←" : "→";

  return (
    <VStack gap={5}>
      <ScreenHeader title={t("pfc.title")} onBack={onBack} />

      {load.kind === "loading" ? (
        <Text type="supporting" color="secondary" justify="center">
          {t("pf.loading")}
        </Text>
      ) : load.kind === "fault" ? (
        <VStack gap={3}>
          <Banner status="error" title={t("pf.unreachable")} />
          <Button
            label={t("kept.checkAgain")}
            variant="secondary"
            onClick={() => setAttempt((n) => n + 1)}
          />
        </VStack>
      ) : trail.length === 0 ? (
        <EmptyState title={t("pfc.none")} isCompact />
      ) : (
        <>
          <List hasDividers density="balanced">
            {trail.map((row) => {
              const subject = auditSubject(row);
              const changes = auditChanges(row);
              const at = new Date(row.changed_at);

              return (
                <ListItem
                  key={row.id}
                  itemKey={row.id}
                  align="first-line"
                  label={[
                    t(`pfc.${row.action}` as Parameters<T>[0]),
                    subject.kind ? t(subject.kind === "sale" ? "pfd.sale" : "pfd.purchase") : null,
                    subject.purity,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  description={
                    <VStack gap={1}>
                      <Text type="supporting" color="secondary" hasTabularNumbers>
                        {[
                          subject.happenedOn ? day(t, subject.happenedOn) : null,
                          subject.weightG === null ? null : grams(t, subject.weightG),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                      {changes.map((change) => (
                        <Text key={change.field} type="supporting" hasTabularNumbers>
                          {t(FIELD_LABEL[change.field])}:{" "}
                          <bdi>{fieldValue(t, change.field, change.from)}</bdi> {arrow}{" "}
                          <bdi>{fieldValue(t, change.field, change.to)}</bdi>
                        </Text>
                      ))}
                    </VStack>
                  }
                  endContent={
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      <bdi>{day(t, pktDay(at))}</bdi>
                      <br />
                      <bdi dir="ltr">{pktTime(at)}</bdi>
                    </Text>
                  }
                />
              );
            })}
          </List>
          {load.rows.length >= AUDIT_LIMIT ? (
            <Text type="supporting" color="secondary" justify="center">
              {t("pfc.latest", { n: AUDIT_LIMIT })}
            </Text>
          ) : null}
        </>
      )}
    </VStack>
  );
}
