import type { RateCardData } from "@/lib/rates";
import { MetalIcon } from "@/components/rate/MetalIcon";
import { metalLabel, useSharedT } from "@/lib/strings/shared";

/**
 * One metal, one rate.
 *
 * The per-tola figure is the loudest thing on the card because it is the one
 * anybody came for; per gram sits under it in the same column so the two read
 * as one answer rather than two.
 *
 * The figures are ordinary selectable text — never an image — so they can be
 * copied into a calculator, read aloud by a screen reader, and indexed.
 *
 * `approx` is the Android app's, and the website never passes it. Given a
 * rupee amount it answers with the same amount in another currency, already
 * formatted and already marked as approximate, or with nothing when it has no
 * rate it trusts — and the card prints what it is given as a third line. The
 * rupee figures above it are the board; this is a gloss on them.
 */
export function RateCard({
  rate,
  approx,
}: {
  rate: RateCardData;
  approx?: ((pkr: number) => string | null) | undefined;
}) {
  const t = useSharedT();
  const inOtherMoney = approx?.(rate.perTola) ?? null;

  return (
    <li className="group grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 rounded-xl border border-rate-gold/35 bg-white/70 px-4 py-4 shadow-[0_1px_2px_rgb(22_61_52/0.04)] transition-[border-color,box-shadow,transform] duration-300 hover:-translate-y-px hover:border-rate-gold/70 hover:shadow-[0_8px_24px_rgb(22_61_52/0.10)] sm:grid-cols-[auto_1fr_auto] sm:gap-x-6 sm:px-6 sm:py-5">
      {/*
        Medallion.

        Cream with a gold ring rather than a gold face: the artwork inside
        carries its own colours, and yellow bullion on a gold disc is a smudge
        at forty pixels. The ring keeps the metal in the frame where it costs
        nothing to read.
      */}
      <span
        className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-rate-gold/60 bg-gradient-to-br from-white to-rate-ivory shadow-[inset_0_1px_0_rgb(255_255_255/0.9),0_1px_3px_rgb(22_61_52/0.10)] transition-transform duration-300 group-hover:scale-105 sm:h-14 sm:w-14"
        aria-hidden="true"
      >
        <MetalIcon karat={rate.karat} className="h-7 w-7 object-contain sm:h-8 sm:w-8" />
      </span>

      {/*
        Name and purity.

        Set heavier than the rest of the card on purpose. This column is what
        somebody scans to find their row before they read the number beside it,
        and Cormorant at a normal weight is a beautiful face that whispers.

        The name only. The purity stays light underneath at the shop's asking,
        which is right: two bold lines in one column compete, and the eye needs
        the name first and the karat as confirmation.
      */}
      <div className="min-w-0">
        <h3 className="font-display text-[22px] font-semibold leading-tight tracking-[0.01em] text-rate-emerald sm:text-[26px]">
          {metalLabel(rate.karat, rate.label, t.lang)}
        </h3>
        <p className="nums mt-1 text-sm text-rate-ink/80">{rate.purity}</p>
      </div>

      {/*
        The rule only exists where there is a row to divide. On a narrow screen
        the price sits under the name rather than beside it, and a vertical line
        across a stacked card divides nothing.
      */}
      <div className="col-span-2 flex items-center gap-4 border-t border-rate-gold/25 pt-3 sm:col-span-1 sm:border-s sm:border-t-0 sm:ps-6 sm:pt-0">
        <div className="ms-auto text-end">
          <p className="nums text-2xl font-bold leading-none tracking-tight text-rate-emerald sm:text-[32px]">
            {rate.perTola.toLocaleString("en-US")}
          </p>
          <p className="nums mt-1.5 text-xs text-rate-ink/80 sm:text-sm">
            {t("board.perGram", { amount: rate.perGram.toLocaleString("en-US") })}
          </p>
          {inOtherMoney ? (
            <p className="nums mt-1 text-xs text-rate-ink/70">
              {t("board.aTola", { amount: inOtherMoney })}
            </p>
          ) : null}
        </div>
      </div>
    </li>
  );
}
