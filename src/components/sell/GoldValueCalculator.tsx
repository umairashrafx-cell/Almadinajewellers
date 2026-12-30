import { useEffect, useId, useState } from "react";

import { ActionLink } from "@/components/ui/ActionButton";
import { ButtonIcon } from "@/components/ui/button";
import { CopyTextButton } from "@/components/ui/CopyTextButton";
import { ShareCardButton } from "@/components/ui/ShareCardButton";
import { TileIcon, shareTile } from "@/components/ui/ShareTile";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import {
  BUY_PURITIES,
  SELL_PURITIES,
  buyingRateFor,
  formatRateDate,
  metalValue,
  sellingRateFor,
  type RateSnapshot,
  type WeightUnit,
} from "@/lib/rates";
import { renderEstimateCard } from "@/lib/share-card";
import { shareOnWhatsApp } from "@/lib/share";
import { SITE, formatPKR, whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";
import { useSharedT } from "@/lib/strings/shared";

const UNITS: { value: WeightUnit; label: "calc.grams" | "calc.tola" }[] = [
  { value: "g", label: "calc.grams" },
  { value: "tola", label: "calc.tola" },
];

/* A radio value rather than a real karat, so it can never be priced by mistake. */
const CUSTOM_PURITY = "custom";

/**
 * Turn the contents of the Custom purity box into the same label the rate
 * helpers consume. A number input keeps the UI simple, while this still
 * protects a share link or a future caller from asking for 25K gold.
 */
function customKarat(value: string): string | undefined {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) return undefined;

  const karat = Number.parseFloat(trimmed);
  // The range the field itself advertises, so a shared link cannot smuggle in a
  // purity the box would have refused.
  if (!Number.isFinite(karat) || karat < 0.1 || karat > 24) return undefined;

  return `${karat}K`;
}

const label =
  "text-[length:max(0.75rem,var(--label-min))] leading-4 font-semibold caps tracking-[calc(0.2em*var(--caps))] text-ink/80";

/*
 * A choice drawn as a button but built as a radio. The native input keeps the
 * arrow keys, the form semantics and the screen reader's "2 of 5"; the span is
 * only what it looks like. Forty-four pixels tall, for a thumb.
 */
const segment =
  "grid h-11 cursor-pointer select-none place-items-center rounded-action border border-gold/55 bg-white text-sm font-semibold tracking-wide text-ink transition-colors hover:border-gold hover:bg-champagne/30 peer-checked:border-primary peer-checked:bg-primary peer-checked:text-ivory peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold";

const money = (n: number) => n.toLocaleString("en-US");

/**
 * Which side of the counter the estimate is for.
 *
 * "sell" is a customer selling to the shop, valued at the buying rate. "buy"
 * is a customer buying from the shop, valued at the board's own rates, for
 * the gold rate page, where a figure lower than the board above it would read
 * as a mistake.
 */
export type CalculatorSide = "sell" | "buy";

/** The page each side of the calculator lives on, for its share link. */
const PAGE_PATH: Record<CalculatorSide, string> = {
  sell: "/sell-your-gold",
  buy: "/gold-rate-in-mandi-bahauddin-today",
};

/**
 * A link that opens the calculator already filled in:
 * /gold-rate-in-mandi-bahauddin-today?purity=22K&weight=10&unit=tola#calculator
 *
 * Built on the canonical origin, never window.location, so the server and the
 * browser render the same href.
 */
function calculatorLink(side: CalculatorSide, purity: string, amount: string, unit: WeightUnit) {
  const params = new URLSearchParams({ purity, weight: amount, unit });
  return `${SITE.origin}${PAGE_PATH[side]}?${params.toString()}#calculator`;
}

/**
 * What a seller's gold is worth at today's buying rate — an estimate, and
 * labelled as one.
 *
 * The arithmetic is metalValue, the same function behind the rate page's
 * calculator, and the rate is buyingRateFor, which starts from the one buying
 * figure the shop publishes. Nothing here knows a number of its own.
 *
 * The result shows its working — weight times rate — because a customer who
 * can see how the figure was reached can check it, and one who has checked it
 * arrives at the counter expecting that figure rather than a better one.
 */
export function GoldValueCalculator({
  snapshot,
  side = "sell",
  /**
   * The Android app's, and never passed by the website: the estimate said
   * again in another currency, already formatted and marked approximate, or
   * nothing. The same arrangement as RateCard.
   */
  approx,
  /**
   * The Android app's too. Short lines instead of the paragraphs that explain
   * how the figures are reached.
   *
   * The shop's standing instruction for the app is figures, not reasons: a
   * customer who has installed a jeweller's app is not reading three sentences
   * about where 21K comes from, and on a phone those sentences cost more of
   * the screen than the answer does. The website keeps them, because there
   * they are doing a different job — a stranger arriving from a search has
   * every reason to want the working shown.
   *
   * What survives in compact form is the caution, not the explanation. That
   * the estimate is metal only is the one line a customer is worse off for
   * not having read.
   */
  compact = false,
  /** The app's share sheet; see ShareCardButton's own `share`. */
  shareCard,
}: {
  snapshot: RateSnapshot;
  side?: CalculatorSide;
  approx?: ((pkr: number) => string | null) | undefined;
  compact?: boolean;
  shareCard?:
    | ((card: { blob: Blob; filename: string; title: string; text: string }) => Promise<unknown>)
    | undefined;
}) {
  const selling = side === "sell";
  const [amount, setAmount] = useState("10");
  const [unit, setUnit] = useState<WeightUnit>("g");
  // Selling: 20K first, what jewellery is bought at, so the estimate a seller
  // sees before touching anything matches the buying rate above it. Buying:
  // 22K, jewellery, the row most customers come for.
  const [selectedPurity, setSelectedPurity] = useState<string>(selling ? "20K" : "22K");
  const [customPurity, setCustomPurity] = useState("");
  const id = useId();
  const t = useSharedT();
  const shop = t("shop.name");

  // A shared link fills the calculator in. Read after hydration, so the server
  // render (which never sees the query) and the first client render agree;
  // anything that does not name a real option is ignored.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const purities: readonly string[] = selling ? SELL_PURITIES : BUY_PURITIES;
    const sharedPurity = params.get("purity");
    const sharedUnit = params.get("unit");
    const sharedWeight = Number.parseFloat(params.get("weight") ?? "");
    if (sharedPurity && purities.includes(sharedPurity)) {
      setSelectedPurity(sharedPurity);
    } else if (sharedPurity) {
      const sharedCustom = customKarat(sharedPurity.replace(/k$/i, ""));
      if (sharedCustom) {
        setSelectedPurity(CUSTOM_PURITY);
        setCustomPurity(sharedCustom.slice(0, -1));
      }
    }
    if (sharedUnit === "g" || sharedUnit === "tola") setUnit(sharedUnit);
    if (Number.isFinite(sharedWeight) && sharedWeight > 0 && sharedWeight < 100000) {
      setAmount(String(sharedWeight));
    }
    // The router restores scroll after hydration and can land above the
    // section the #calculator in the link asked for, so go there once filled in.
    if (params.has("purity") && window.location.hash === "#calculator") {
      const frame = requestAnimationFrame(() =>
        document.getElementById("calculator")?.scrollIntoView({ block: "start" }),
      );
      return () => cancelAnimationFrame(frame);
    }
    return undefined;
  }, [selling]);

  const usingCustomPurity = selectedPurity === CUSTOM_PURITY;
  const selectedCustomKarat = customKarat(customPurity);
  const purity = usingCustomPurity ? selectedCustomKarat : selectedPurity;
  const purityName = purity ?? selectedPurity;
  const customPurityInvalid =
    usingCustomPurity && customPurity.trim().length > 0 && !selectedCustomKarat;
  /*
   * What is said under the Custom box, or nothing.
   *
   * The correction is never dropped, in either mode: a number the calculator
   * has refused has to say so. What compact drops is the invitation, which
   * describes a button sitting an inch above it next to a box already
   * labelled "Karat, e.g. 19.5".
   */
  const customPurityHelp = customPurityInvalid
    ? t("calc.customInvalid")
    : compact
      ? null
      : t("calc.customHelp");
  const rate = purity
    ? selling
      ? buyingRateFor(snapshot, purity)
      : sellingRateFor(snapshot, purity)
    : undefined;
  const weight = Number.parseFloat(amount);
  const hasWeight = Number.isFinite(weight) && weight > 0;
  const result = hasWeight && rate ? metalValue(weight, unit, rate) : null;

  const weightText = hasWeight ? weight.toLocaleString("en-US", { maximumFractionDigits: 3 }) : "";
  const unitWord =
    unit === "g" ? (weight === 1 ? t("calc.gramWord") : t("calc.gramsWord")) : t("calc.tolaWord");
  const unitShort = unit === "g" ? t("calc.g") : t("calc.tolaWord");
  const perWord = unit === "g" ? t("calc.gramWord") : t("calc.tolaWord");

  // What the customer has worked out, so the shop answers the question they
  // actually have. Nothing identifying — a CNIC number has no place in a chat.
  const message = [
    selling ? t("calc.msg.sell", { shop }) : t("calc.msg.buy", { shop }),
    purity ? t("calc.msg.purity", { purity }) : null,
    hasWeight ? t("calc.msg.weight", { weight: `${weightText} ${unitWord}` }) : null,
    result ? t("calc.msg.value", { value: formatPKR(result.value) }) : null,
    selling ? t("calc.msg.sellEnd") : t("calc.msg.buyEnd"),
  ]
    .filter(Boolean)
    .join("\n");

  const shareUrl = calculatorLink(side, purityName, hasWeight ? String(weight) : amount, unit);
  // The sum, written out the same way under the figure and on the picture.
  // The picture is drawn in English whatever the screen says; see share-card.ts.
  const workings = rate
    ? `${weightText} ${unit === "g" ? "g" : "tola"} × Rs. ${money(
        unit === "g" ? rate.perGram : rate.perTola,
      )} per ${unit === "g" ? "gram" : "tola"}`
    : "";
  // For forwarding to anyone, not the shop: what was worked out, and the link
  // that opens the calculator with the same figures in it.
  const shareMessage = [
    t("calc.share.title", { shop }),
    `${purityName} · ${weightText} ${unitWord}`,
    result
      ? t(selling ? "calc.share.atBuying" : "calc.share.at", {
          value: formatPKR(result.value),
          date: formatRateDate(snapshot.date, t.lang),
        })
      : null,
    t("calc.share.only"),
    "",
    shareUrl,
  ]
    .filter((line) => line !== null)
    .join("\n");

  return (
    <div className="mt-12 grid overflow-hidden rounded-[var(--radius-panel)] border border-gold/50 bg-ivory shadow-[var(--shadow-soft)] lg:grid-cols-[1.1fr_1fr]">
      <form
        aria-label={t("calc.aria")}
        onSubmit={(e) => e.preventDefault()}
        className="p-6 sm:p-8 lg:p-10"
      >
        <fieldset>
          <legend className={label}>{t("calc.purity")}</legend>
          <div className={cn("mt-3 grid gap-2", selling ? "grid-cols-5" : "grid-cols-3")}>
            {(selling ? SELL_PURITIES : BUY_PURITIES).map((p) => (
              <label key={p} className="relative">
                <input
                  type="radio"
                  name={`${id}-purity`}
                  value={p}
                  checked={selectedPurity === p}
                  onChange={() => setSelectedPurity(p)}
                  className="peer sr-only"
                />
                <span className={cn(segment, "nums")}>{p}</span>
              </label>
            ))}
          </div>

          {/*
            The same columns as the presets, so Custom lines up as one more
            button in the set. It takes two of the five narrow sell-side
            columns, where one is too narrow for the word on a phone.
          */}
          <div className={cn("mt-2 grid gap-2", selling ? "grid-cols-5" : "grid-cols-3")}>
            <label className={cn("relative", selling && "col-span-2")}>
              <input
                type="radio"
                name={`${id}-purity`}
                value={CUSTOM_PURITY}
                checked={usingCustomPurity}
                onChange={() => setSelectedPurity(CUSTOM_PURITY)}
                className="peer sr-only"
              />
              <span className={segment}>{t("calc.custom")}</span>
            </label>

            <div className={cn("relative", selling ? "col-span-3" : "col-span-2")}>
              <label htmlFor={`${id}-custom-purity`} className="sr-only">
                {t("calc.customLabel")}
              </label>
              {/*
                Typing here picks Custom; merely focusing does not. Someone
                tabbing through to Weight passes this box, and that should not
                quietly drop the purity they chose above.
              */}
              <input
                id={`${id}-custom-purity`}
                type="number"
                inputMode="decimal"
                min="0.1"
                max="24"
                step="0.01"
                value={customPurity}
                onChange={(event) => {
                  setCustomPurity(event.target.value);
                  setSelectedPurity(CUSTOM_PURITY);
                }}
                aria-invalid={customPurityInvalid || undefined}
                aria-describedby={customPurityHelp ? `${id}-custom-purity-help` : undefined}
                placeholder={t("calc.customPlaceholder")}
                className={cn(
                  "nums h-11 w-full rounded-field border bg-white px-4 pe-12 text-sm text-ink transition-colors placeholder:text-ink/45 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold",
                  usingCustomPurity ? "border-primary" : "border-gold/55",
                  customPurityInvalid && "border-destructive",
                )}
              />
              <span className="pointer-events-none absolute inset-y-0 end-4 grid place-items-center text-sm font-semibold text-ink/70">
                K
              </span>
            </div>
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-ink/75">
            {compact
              ? selling
                ? t("calc.sellShort")
                : t("calc.buyShort")
              : selling
                ? t("calc.sellLong")
                : t("calc.buyLong")}
          </p>
          {customPurityHelp ? (
            <p
              id={`${id}-custom-purity-help`}
              className={cn(
                "mt-2 text-[13px] leading-relaxed",
                customPurityInvalid ? "text-destructive" : "text-ink/60",
              )}
            >
              {customPurityHelp}
            </p>
          ) : null}
        </fieldset>

        <div className="mt-8 grid gap-6 sm:grid-cols-[1fr_auto]">
          <div>
            <label htmlFor={`${id}-weight`} className={label}>
              {t("calc.weight")}
            </label>
            <div className="relative mt-3">
              <input
                id={`${id}-weight`}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-describedby={`${id}-weight-unit`}
                className="nums h-12 w-full rounded-field border border-gold/60 bg-white px-4 pe-20 text-lg text-ink transition-colors focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
              />
              <span
                id={`${id}-weight-unit`}
                className="pointer-events-none absolute inset-y-0 end-4 grid place-items-center text-sm text-ink/70"
              >
                {unit === "g" ? t("calc.gramsWord") : t("calc.tolaWord")}
              </span>
            </div>
          </div>

          <fieldset>
            <legend className={label}>{t("calc.unit")}</legend>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:w-52">
              {UNITS.map((u) => (
                <label key={u.value} className="relative">
                  <input
                    type="radio"
                    name={`${id}-unit`}
                    value={u.value}
                    checked={unit === u.value}
                    onChange={() => setUnit(u.value)}
                    className="peer sr-only"
                  />
                  <span className={cn(segment, "h-12")}>{t(u.label)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </form>

      <div className="flex flex-col bg-primary p-6 text-ivory sm:p-8 lg:p-10">
        {rate ? (
          <>
            <p className="text-[length:max(0.75rem,var(--label-min))] leading-4 font-semibold caps tracking-[calc(0.2em*var(--caps))] text-gold">
              {selling ? t("calc.buyingRate") : t("calc.todaysRate")} · {purityName}
            </p>
            <p className="nums mt-3 text-xl text-ivory">
              Rs. {money(rate.perGram)}{" "}
              <span className="text-base text-champagne/85">{t("calc.perGram")}</span>
            </p>
            <p className="nums mt-1 text-sm text-champagne/85">
              {t("calc.perTola", { amount: money(rate.perTola) })}
            </p>

            <div className="mt-8 border-t border-gold/25 pt-8">
              <p className="text-[length:max(0.75rem,var(--label-min))] leading-4 font-semibold caps tracking-[calc(0.2em*var(--caps))] text-gold">
                {t("calc.estimated")}
              </p>
              {/*
                Announced politely and whole, so a screen reader hears the new
                figure once the typing stops rather than every digit of it.
              */}
              <p
                aria-live="polite"
                aria-atomic="true"
                className="nums mt-3 min-h-[1.1em] font-display text-[44px] font-normal leading-none text-rate-gold-light sm:text-[56px]"
              >
                {result ? (
                  <span key={result.value} className="value-in inline-block">
                    {formatPKR(result.value)}
                  </span>
                ) : (
                  <span className="text-3xl text-champagne/70">{t("calc.enterWeight")}</span>
                )}
              </p>
              {result && approx?.(result.value) ? (
                <p className="nums mt-3 text-base text-champagne/85">{approx(result.value)}</p>
              ) : null}
              {result ? (
                <p className="nums mt-4 text-sm text-champagne/85">
                  {t("calc.workings", {
                    weight: weightText,
                    unit: unitShort,
                    rate: money(unit === "g" ? rate.perGram : rate.perTola),
                    per: perWord,
                  })}
                </p>
              ) : null}
            </div>
          </>
        ) : (
          <p className="font-display text-2xl [font-weight:var(--display-weight)] leading-snug text-ivory">
            {usingCustomPurity && !selectedCustomKarat
              ? t("calc.enterCustom")
              : selling
                ? t("calc.noBuyingRate")
                : t("calc.noRate")}
          </p>
        )}

        <div className="mt-8 lg:mt-auto lg:pt-10">
          <ActionLink
            href={whatsappLink(message)}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full"
          >
            <ButtonIcon tone="onGold">
              <WhatsAppIcon className="h-4 w-4" />
            </ButtonIcon>
            {selling ? t("calc.quote") : t("calc.price")}
          </ActionLink>

          {result && rate ? (
            <div className="mt-8 border-t border-gold/25 pt-6">
              <p className="flex items-center gap-3 text-[length:max(10px,var(--label-min))] font-semibold caps tracking-[calc(0.25em*var(--caps))] text-gold">
                <span
                  aria-hidden="true"
                  className="h-px flex-1 bg-gradient-to-r from-transparent to-gold/45 rtl:rotate-180"
                />
                {t("calc.shareThis")}
                <span
                  aria-hidden="true"
                  className="h-px flex-1 bg-gradient-to-l from-transparent to-gold/45 rtl:rotate-180"
                />
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                <a
                  href={shareOnWhatsApp(shareMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={shareTile}
                >
                  <TileIcon>
                    <WhatsAppIcon className="h-4 w-4" />
                  </TileIcon>
                  {t("calc.asText")}
                </a>

                <ShareCardButton
                  tile
                  render={() =>
                    renderEstimateCard({
                      side,
                      karat: purityName,
                      purityLabel: purityName,
                      weightText: `${weightText} ${unitWord}`,
                      otherWeightText:
                        unit === "g"
                          ? `${result.tolas.toFixed(3)} tola`
                          : `${result.grams.toFixed(3)} grams`,
                      perTola: rate.perTola,
                      perGram: rate.perGram,
                      value: result.value,
                      workings,
                      rateDate: snapshot.date,
                    })
                  }
                  share={shareCard}
                  title={t("calc.estimateTitle")}
                  text={`${t("calc.share.text", { shop })}\n${shareUrl}`}
                  filename={`al-madina-gold-estimate-${purityName}-${snapshot.date}.jpg`}
                >
                  {t("calc.asPicture")}
                </ShareCardButton>

                <CopyTextButton
                  tile
                  text={shareUrl}
                  label={t("calc.copyLink")}
                  announce={t("calc.linkCopied")}
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
