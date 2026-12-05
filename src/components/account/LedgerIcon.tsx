import cashIcon from "@/assets/ledger-icons/cash.png";
import goldBarsIcon from "@/assets/ledger-icons/gold-bars.png";
import piecesIcon from "@/assets/ledger-icons/pieces.png";
import silverIcon from "@/assets/rate-icons/silver.png";
import type { LedgerSubject } from "@/lib/customers";
import { cn } from "@/lib/utils";

const SRC: Record<LedgerSubject, string> = {
  piece: piecesIcon,
  cash: cashIcon,
  gold: goldBarsIcon,
  // The rate board's own silver bars, so chandi looks the same everywhere.
  silver: silverIcon,
};

/**
 * The picture for what a book row, a tile or the balance is about: jewellery,
 * cash, gold or silver. Shared by the website's /account and the app's
 * Account screen so the two never drift.
 *
 * Decorative: the words beside it always say the same thing, so a screen
 * reader skips it.
 */
export function LedgerIcon({
  subject,
  className,
}: {
  subject: LedgerSubject;
  className?: string | undefined;
}) {
  return (
    <img
      src={SRC[subject]}
      alt=""
      aria-hidden="true"
      decoding="async"
      width={192}
      height={192}
      className={cn("object-contain", className)}
    />
  );
}
