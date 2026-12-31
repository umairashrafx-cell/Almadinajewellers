import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import { FacebookPictureButton } from "@/components/admin/FacebookPictureButton";
import { Banner, Card, Chip, PageHeading, blockTitle, fieldHint } from "@/components/admin/ui";
import { Button, ButtonIcon } from "@/components/ui/button";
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
const KARAT_ROWS: { karat: string; name: string; mark: string }[] = [
  ...RATE_BOARD,
  // What the shop pays for 20K jewellery brought in. Published with the rest so it
  // moves with them, but kept off the public board — see BUY_KARAT.
  { karat: BUY_KARAT, name: "We buy at", mark: "20k" },
  // Sterling is what the silver pieces are stamped, and it is kept separate
  // from the 999 the board quotes. It is not priced against the rate, but the
  // shop still records it.
  { karat: "925", name: "Sterling silver", mark: "925" },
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
        text: `Published ${drafts.length} rates for ${formatRateDate(rateDate)}.`,
      });
    } catch (e) {
      setStatus({ tone: "error", text: e instanceof Error ? e.message : "Could not publish." });
    } finally {
      setSaving(false);
    }
  }

  const live = (karat: string) => published?.rates.find((rate) => rate.karat === karat)?.perTola;
  const publishedToday = published?.date === todayIso();

  return (
    <>
      <PageHeading title="Gold rate">
        {isPending ? null : (
          <Chip tone={publishedToday ? "settled" : "bridal"}>
            {publishedToday ? "Published today" : "Not published today"}
          </Chip>
        )}
      </PageHeading>

      <div className="grid gap-4 lg:grid-cols-[1fr_21rem] lg:gap-6">
        <Card className="h-fit p-4 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="w-full sm:w-52">
              <Label htmlFor="rate-date">Rate date</Label>
              <Input
                id="rate-date"
                type="date"
                value={rateDate}
                onChange={(e) => setRateDate(e.target.value)}
                className="nums mt-1.5"
              />
            </div>
            <Button
              variant="outline"
              onClick={copyPublished}
              disabled={!published}
              className="w-full sm:w-auto"
            >
              Start from the live rates
            </Button>
          </div>

          {/*
            One line to a metal: what it is and what it stands at now on the
            left, today's figure on the right. The two sit side by side so a
            digit too many is seen before it is published, not after.
          */}
          <p className="mt-5 text-right text-[13px] text-warmgrey sm:pr-32" aria-hidden="true">
            Rs per tola
          </p>
          <ul className="mt-1 divide-y divide-ink/8 border-y border-ink/8">
            {KARAT_ROWS.map((row) => {
              const value = Number(tola[row.karat] ?? 0);
              const filled = value > 0;
              const now = live(row.karat);
              return (
                <li key={row.karat} className="py-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_11rem_7rem]">
                    <div>
                      <Label htmlFor={`rate-${row.karat}`} className="text-base font-semibold">
                        {row.name}{" "}
                        <span className="nums font-normal text-warmgrey">{row.mark}</span>
                        <span className="sr-only"> rate per tola</span>
                      </Label>
                      <p className="nums mt-1 text-[13px] text-warmgrey">
                        {now ? `Live ${now.toLocaleString("en-US")}` : "Not published yet"}
                      </p>
                    </div>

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
                      className="nums h-12 text-right text-lg font-semibold md:text-lg"
                    />

                    <p
                      className={cn(
                        "nums col-start-2 mt-1 text-right text-[13px] sm:col-start-3 sm:mt-0",
                        filled ? "text-ink" : "text-warmgrey",
                      )}
                    >
                      {filled
                        ? `${perGramFromTola(value).toLocaleString("en-US")} a gram`
                        : "\u00a0"}
                    </p>
                  </div>

                  {/* Under the one figure it works from. */}
                  {row.karat === "24K" ? (
                    <Button
                      variant="outline"
                      onClick={deriveFrom24k}
                      disabled={!filled}
                      className="mt-3 w-full sm:w-auto"
                    >
                      Fill the rest from Piece
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <Button
            onClick={() => void onPublish()}
            disabled={saving}
            className="mt-5 w-full sm:w-auto"
          >
            {saving ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            Publish rates
          </Button>

          {status ? (
            <div className="mt-4">
              <Banner tone={status.tone}>{status.text}</Banner>
            </div>
          ) : (
            <p className={fieldHint}>A line left blank keeps the rate it has now.</p>
          )}
        </Card>

        <Card className="h-fit p-4 sm:p-6">
          <h2 className={blockTitle}>Currently live</h2>
          {isPending ? (
            <p className="mt-3 text-sm text-warmgrey">Loading…</p>
          ) : !published ? (
            <p className="mt-3 text-sm text-warmgrey">Nothing published yet.</p>
          ) : (
            <>
              <p className="nums mt-0.5 text-[13px] text-warmgrey">
                {formatRateDate(published.date)}, per tola
              </p>
              <dl className="mt-3 divide-y divide-ink/8 text-sm">
                {published.rates.map((rate) => {
                  const row = KARAT_ROWS.find((r) => r.karat === rate.karat);
                  return (
                    <div key={rate.karat} className="flex justify-between gap-4 py-2">
                      <dt className="nums text-ink/75">
                        {row ? `${row.name} ${row.mark}` : rate.karat}
                      </dt>
                      <dd className="nums font-semibold text-ink">{formatPKR(rate.perTola)}</dd>
                    </div>
                  );
                })}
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
 * The three ways the public rate page offers and Facebook, built by the same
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
  const drawCard = () => renderRateCard(snapshot);
  const filename = `al-madina-gold-rate-${snapshot.date}.jpg`;

  return (
    <div className="mt-3 border-t border-ink/8 pt-5">
      <h3 className={blockTitle}>Share today&rsquo;s rate</h3>
      <div className="mt-3 flex flex-col gap-2 [&>*]:w-full">
        <ShareCardButton
          render={drawCard}
          title="Today's Gold Rate"
          // The caption is the address only: every figure is in the picture.
          text={`${SITE.origin}/gold-rate-in-mandi-bahauddin-today`}
          filename={filename}
          shape="pill"
          className="w-full"
        />
        <Button variant="outline" asChild>
          <a href={shareOnWhatsApp(text)} target="_blank" rel="noopener noreferrer">
            <ButtonIcon tone="whatsapp">
              <WhatsAppIcon className="h-4 w-4" />
            </ButtonIcon>
            Send as message
          </a>
        </Button>
        <FacebookPictureButton render={drawCard} filename={filename} />
        <CopyTextButton text={text} label="Copy rates" shape="pill" />
      </div>
    </div>
  );
}
