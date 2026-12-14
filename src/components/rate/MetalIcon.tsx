import bitcoinIcon from "@/assets/rate-icons/bitcoin.png";
import crudeIcon from "@/assets/rate-icons/crude.png";
import dollarIcon from "@/assets/rate-icons/dollar.png";
import jewelleryIcon from "@/assets/rate-icons/jewellery.png";
import pathorIcon from "@/assets/rate-icons/pathor.png";
import pieceIcon from "@/assets/rate-icons/piece.png";
import silverIcon from "@/assets/rate-icons/silver.png";

/**
 * The mark on each rate card's medallion.
 *
 * Chosen by karat rather than by position, so re-ordering the board or adding
 * a metal cannot quietly hand a row the wrong picture.
 *
 * These arrived as artwork with their own colours — yellow bullion, a coral
 * pendant, grey silver — which is why the disc behind them is cream rather
 * than the gold it was when the marks were line drawings taking the disc's own
 * colour. Yellow on gold is a smudge at forty pixels.
 */
const ICONS: Record<string, { src: string; alt: string }> = {
  "24K": { src: pieceIcon, alt: "" },
  "23.65K": { src: pathorIcon, alt: "" },
  "22K": { src: jewelleryIcon, alt: "" },
  "999": { src: silverIcon, alt: "" },
};

export function MetalIcon({ karat, className }: { karat: string; className?: string | undefined }) {
  return <RateArtwork src={(ICONS[karat] ?? ICONS["24K"]!).src} className={className} />;
}

/*
 * The marks for the three rows on the world board that are not metals.
 *
 * They were line drawings in the text gold -- and a droplet standing for crude
 * oil, which reads as water. The owner sent artwork for all three, so they now
 * sit on the cream disc on the same terms as the bullion and the silver bar:
 * a picture of the thing, in its own colours, rather than a symbol of it.
 */
const MARKET_ICONS: Record<string, string> = {
  dollarIndex: dollarIcon,
  bitcoin: bitcoinIcon,
  crude: crudeIcon,
};

export function MarketIcon({ row, className }: { row: string; className?: string | undefined }) {
  const src = MARKET_ICONS[row];
  return src ? <RateArtwork src={src} className={className} /> : null;
}

/**
 * One mark on a medallion. Decorative in every case: the row names the thing
 * in text beside it, and a screen reader announcing "gold bars" before "Gold
 * Piece" is noise.
 */
function RateArtwork({ src, className }: { src: string; className?: string | undefined }) {
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      width={192}
      height={192}
      className={className}
    />
  );
}
