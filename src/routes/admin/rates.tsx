import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import { Banner, Card, PageHeading } from "@/components/admin/ui";
import { ActionLink } from "@/components/ui/ActionButton";
import { Button } from "@/components/ui/button";
import { CopyTextButton } from "@/components/ui/CopyTextButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShareCardButton } from "@/components/ui/ShareCardButton";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";

import { perGramFromTola, publishRates } from "@/lib/admin";
import {
  BUY_KARAT,
  RATE_BOARD,
  fetchRateSnapshot,
  formatRateDate,
  roundRateToHundred,
  type RateSnapshot,
} from "@/lib/rates";
import { rateShareMessage, shareOnWhatsApp } from "@/lib/share";
import { renderRateCard } from "@/lib/share-card";
import { SITE, formatPKR } from "@/lib/site";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/rates")({
  component: RatesScreen,
});

/** Every metal the catalogue prices against, in the order they are shown. */
const KARAT_ROWS: { karat: string; label: string }[] = [
  ...RATE_BOARD.map((r) => ({ karat: r.karat, label: `${r.name} — ${r.mark}` })),
  // What the shop pays for jewellery brought in. Published with the rest so it
  // moves with them, but kept off the public board — see BUY_KARAT.
  { karat: BUY_KARAT, label: "We buy at — 20k" },
  // Sterling is what the silver pieces are stamped, and it is kept separate
  // from the 999 the board quotes. It is not priced against the rate, but the
  // shop still records it.
  { karat: "925", label: "925 sterling silver" },
];

/** Local calendar date as YYYY-MM-DD. Not UTC — the shop publishes its own day. */
function todayIso(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Today's rates.
 *
 * Per tola is the figure that gets quoted in the market and the one the shop
 * actually knows each morning, so it is the only thing typed here; per gram is
 * always derived from it. That is the same direction the rate-correction
 * migration settled on, and it stops the two columns drifting apart.
 */
function RatesScreen() {
  const queryClient = useQueryClient();

  const { data: published, isPending } = useQuery({
    queryKey: ["rates", "snapshot"],
    queryFn: fetchRateSnapshot,
  });

  const [rateDate, setRateDate] = useState(todayIso);
  const [tola, setTola] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  /** Prefills the form with what is currently published, ready to be edited. */
  function copyPublished() {
    if (!published) return;
    const next: Record<string, string> = {};
    for (const rate of published.rates) next[rate.karat] = String(rate.perTola);
    setTola(next);
    setStatus(null);
  }

  /**
   * Fills Pathor and Jewellery from the Piece figure.
   *
   * Most days the shop is told one number and the rest follow from it. Silver
   * is not touched: it is a different metal with its own market, not a fraction
   * of the gold rate.
   *
   * Pathor comes off Piece by purity, at 23.65 parts of twenty-four. Jewellery
   * does not: it is eleven twelfths of the Pathor rate, which is the shop's own
   * rule and not a purity fraction of Piece. The buying rate follows Pathor
   * too, at 20 parts of twenty-four — the same basis the sell page's
   * calculator values a seller's gold on.
   *
   * Each figure is rounded down to the hundred before the next one is taken
   * from it, so Jewellery divides the Pathor rate that is actually on the
   * board. Anyone can check the board with a calculator and get the same
   * answer, which they could not if the arithmetic ran on hidden decimals.
   */
  function deriveFrom24k() {
    const anchor = Number(tola["24K"]);
    if (!anchor || anchor <= 0) {
      setStatus({ tone: "error", text: "Enter the Piece (24k) per-tola rate first." });
      return;
    }

    const pathor = roundRateToHundred((anchor * 23.65) / 24);

    setTola((current) => ({
      ...current,
      "23.65K": String(pathor),
      "22K": String(roundRateToHundred((pathor / 12) * 11)),
      [BUY_KARAT]: String(roundRateToHundred((pathor * 20) / 24)),
    }));
    setStatus(null);
  }

  async function onPublish() {
    setStatus(null);
    setSaving(true);

    try {
      const drafts = KARAT_ROWS.map((row) => ({
        karat: row.karat,
        perTola: Number(tola[row.karat] ?? 0),
      })).filter((d) => Number.isFinite(d.perTola) && d.perTola > 0);

      await publishRates(rateDate, drafts);
      // The homepage band, the rate page and the calculator all read the same
      // snapshot, so refresh everything rather than guessing at keys.
      await queryClient.invalidateQueries();
      setStatus({
        tone: "ok",
        text: `Published ${drafts.length} rates for ${formatRateDate(rateDate)}. Share them from Currently live.`,
      });
    } catch (e) {
      setStatus({ tone: "error", text: e instanceof Error ? e.message : "Could not publish." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeading
        title="Gold rate"
        hint="Type the per-tola rate. Per gram is calculated from it (1 tola = 11.6638 g). Publishing twice in one day corrects that day rather than adding a second set."
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card className="p-6">
          <div className="max-w-xs">
            <Label htmlFor="rate-date">Rate date</Label>
            <Input
              id="rate-date"
              type="date"
              value={rateDate}
              onChange={(e) => setRateDate(e.target.value)}
              className="mt-1.5"
            />
          </div>

          <div className="mt-6 space-y-3">
            {KARAT_ROWS.map((row) => {
              const value = Number(tola[row.karat] ?? 0);
              const filled = value > 0;
              return (
                <div
                  key={row.karat}
                  className={cn(
                    "flex flex-wrap items-center gap-4 rounded-lg border p-3 transition-colors",
                    filled ? "border-gold/40 bg-champagne/20" : "border-gold/15 bg-transparent",
                  )}
                >
                  <span
                    className={cn(
                      "nums grid h-11 w-14 shrink-0 place-items-center rounded-md font-display text-lg",
                      row.karat === "925"
                        ? "bg-muted text-warmgrey"
                        : "bg-gradient-to-br from-gold to-champagne text-primary",
                    )}
                    aria-hidden="true"
                  >
                    {row.karat}
                  </span>

                  <div className="min-w-[10rem] flex-1">
                    <Label htmlFor={`rate-${row.karat}`} className="text-xs text-warmgrey">
                      {row.label} — per tola
                    </Label>
                    <Input
                      id={`rate-${row.karat}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={tola[row.karat] ?? ""}
                      onChange={(e) =>
                        setTola((current) => ({ ...current, [row.karat]: e.target.value }))
                      }
                      className="nums mt-1"
                    />
                  </div>

                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-widest text-warmgrey">Per gram</p>
                    <p
                      className={cn(
                        "nums mt-1 font-display text-2xl",
                        filled ? "text-primary" : "text-warmgrey/50",
                      )}
                    >
                      {filled ? perGramFromTola(value).toLocaleString("en-US") : "—"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/*
            Publishing is what this screen is for, and the two beside it only
            fill the boxes in. On a phone it takes the width so there is no
            question which one ends the job; the helpers sit under it.
          */}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button onClick={() => void onPublish()} disabled={saving}>
              {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              Publish rates
            </Button>
            <Button variant="outline" onClick={deriveFrom24k}>
              Fill the rest from Piece
            </Button>
            <Button variant="outline" onClick={copyPublished} disabled={!published}>
              Start from published
            </Button>
          </div>

          {status ? (
            <div className="mt-4">
              <Banner tone={status.tone}>{status.text}</Banner>
            </div>
          ) : null}

          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Rows left blank are not published — the previous day's figure stands for that metal.
            Existing product prices are not recalculated; they hold the rate they were struck at
            until you edit them.
          </p>
        </Card>

        <Card className="h-fit p-6">
          <h2 className="text-sm font-medium">Currently live</h2>
          {isPending ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
          ) : !published ? (
            <p className="mt-3 text-sm text-muted-foreground">Nothing published yet.</p>
          ) : (
            <>
              <p className="mt-1 text-xs text-muted-foreground">{formatRateDate(published.date)}</p>
              <dl className="mt-3 space-y-1 text-sm">
                {published.rates.map((rate) => (
                  <div key={rate.karat} className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">{rate.karat}</dt>
                    <dd className="nums">{formatPKR(rate.perTola)} / tola</dd>
                  </div>
                ))}
              </dl>
              <ShareRates snapshot={published} />
            </>
          )}
        </Card>
      </div>
    </>
  );
}

/**
 * Sends the published rates on, the way the shop does every morning.
 *
 * The same three ways the public rate page offers, built by the same
 * functions — so what goes out from here is word for word, and pixel for
 * pixel, what a customer forwarding the page would send. That also means the
 * buying rate stays private: neither the message nor the picture carries it.
 *
 * Fed from the published snapshot, never the form. A figure typed and not yet
 * published is not the shop's rate, and must not reach a WhatsApp group as one.
 * After Publish the snapshot is refetched, so these follow at once.
 */
function ShareRates({ snapshot }: { snapshot: RateSnapshot }) {
  // One message behind WhatsApp and Copy, so the two can never differ.
  const text = rateShareMessage(snapshot);

  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-sm font-medium">Share today's rate</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        The picture is ready for a WhatsApp status or a broadcast list.
      </p>
      <div className="mt-4 flex flex-col gap-2 [&>*]:w-full">
        <ShareCardButton
          render={() => renderRateCard(snapshot)}
          title="Today's Gold Rate"
          // The caption is the address only: every figure is in the picture.
          text={`${SITE.origin}/gold-rate-in-mandi-bahauddin-today`}
          filename={`al-madina-gold-rate-${snapshot.date}.jpg`}
          // ShareCardButton draws its own shape but no colour, so a caller that
          // passes nothing gets bare text. The outline here is the one the two
          // buttons below it already wear, so the three read as one set.
          className="w-full border border-gold bg-transparent text-ink hover:bg-champagne/50"
        />
        <ActionLink
          variant="outline"
          href={shareOnWhatsApp(text)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WhatsAppIcon className="h-4 w-4" />
          Send as message
        </ActionLink>
        <CopyTextButton text={text} label="Copy rates" />
      </div>
    </div>
  );
}
