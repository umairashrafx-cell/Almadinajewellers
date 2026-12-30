import { X } from "lucide-react";
import { Link } from "@tanstack/react-router";

import type { Product } from "@/data/products";
import { ActionButton } from "@/components/ui/ActionButton";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useCompare } from "@/hooks/use-compare";
import { sizedImage } from "@/lib/images";
import { listedWeightG } from "@/lib/pricing";
import { formatGrams, formatPKR } from "@/lib/site";
import { useT } from "@/lib/strings/site";

/**
 * The bar along the bottom that holds whatever is being compared, and the
 * table it opens.
 *
 * Mounted once at the root rather than per page, because the pieces are picked
 * up on the collection grid, the bridal rail and the wishlist, and a tray that
 * emptied itself on the way between them would be worse than no tray. It
 * renders nothing at all until something is in it, so every other page pays
 * one empty component for it.
 *
 * It keeps clear of the floating WhatsApp button rather than sitting under it:
 * that circle is fixed in the bottom-end corner on every page and is the
 * shop's own telephone, so it stays on top and the tray's content stops short
 * of it.
 */
export function CompareTray() {
  const { pieces, remove, clear, max } = useCompare();
  const t = useT();

  if (pieces.length === 0) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gold/30 bg-ivory/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 pe-24 sm:gap-4 sm:px-6 sm:pe-28">
        <ul className="flex flex-1 items-center gap-2 overflow-x-auto sm:gap-3">
          {pieces.map((piece) => (
            <li key={piece.sku} className="relative shrink-0">
              <img
                src={sizedImage(piece.images[0] ?? "", 160)}
                alt={piece.name}
                width={56}
                height={56}
                loading="lazy"
                decoding="async"
                className="h-14 w-14 rounded-lg object-cover"
              />
              <button
                type="button"
                onClick={() => remove(piece.sku)}
                aria-label={t("compare.drop", { name: piece.name })}
                className="absolute -end-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full border border-gold/40 bg-ivory text-ink shadow-[var(--shadow-soft)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <p className="nums hidden text-xs text-warmgrey sm:block">
            <bdi>
              {t(pieces.length === 1 ? "compare.heldOne" : "compare.held", {
                n: String(pieces.length),
              })}
              {" / "}
              {max}
            </bdi>
          </p>

          <Dialog>
            <DialogTrigger asChild>
              <ActionButton disabled={pieces.length < 2} className="px-5">
                {t("compare.open")}
              </ActionButton>
            </DialogTrigger>
            <CompareTable pieces={pieces} onDrop={remove} />
          </Dialog>

          <button
            type="button"
            onClick={clear}
            className="min-h-11 px-2 text-sm font-medium text-warmgrey transition-colors hover:text-ink"
          >
            {t("compare.clear")}
          </button>
        </div>
      </div>

      {pieces.length < 2 ? (
        <p className="pb-2 text-center text-xs text-warmgrey sm:hidden">{t("compare.needTwo")}</p>
      ) : null}
    </div>
  );
}

/**
 * The pieces side by side.
 *
 * A table rather than a row of cards, because the whole point is reading one
 * line across: four purities, then four weights, then four prices. Row labels
 * are stuck to the start edge so they stay put while the columns scroll on a
 * phone.
 */
function CompareTable({
  pieces,
  onDrop,
}: {
  pieces: readonly Product[];
  onDrop: (sku: string) => void;
}) {
  const t = useT();

  return (
    <DialogContent className="max-w-5xl overflow-hidden border-gold/30 bg-ivory p-0 [&>button]:right-2 [&>button]:top-2 [&>button]:z-10 [&>button]:grid [&>button]:h-11 [&>button]:w-11 [&>button]:place-items-center [&>button]:bg-ivory/90 [&>button]:opacity-100">
      <DialogTitle className="type-sub border-b border-gold/25 px-5 py-4 pe-14 text-primary">
        {t("compare.title")}
      </DialogTitle>

      <div className="max-h-[75vh] overflow-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{t("compare.title")}</caption>
          <thead>
            <tr>
              <th scope="col" className="sr-only">
                {t("compare.piece")}
              </th>
              {pieces.map((piece) => (
                <th
                  key={piece.sku}
                  scope="col"
                  className="min-w-[9.5rem] border-b border-gold/20 p-3 text-start align-top font-normal"
                >
                  <Link
                    to="/products/$slug"
                    params={{ slug: piece.slug }}
                    className="block transition-colors hover:text-gold-deep"
                  >
                    <img
                      src={sizedImage(piece.images[0] ?? "", 400)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="aspect-square w-full rounded-lg object-cover"
                    />
                    <span
                      dir="auto"
                      className="clamp-2 mt-2 block text-[15px] font-medium leading-snug text-ink"
                    >
                      {piece.name}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => onDrop(piece.sku)}
                    aria-label={t("compare.drop", { name: piece.name })}
                    className="mt-1 min-h-11 text-sm font-medium text-warmgrey underline underline-offset-4 transition-colors hover:text-ink"
                  >
                    {t("compare.dropShort")}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <Line label={t("compare.karat")} pieces={pieces} read={(p) => p.karat} />
            <Line
              label={t("compare.weight")}
              pieces={pieces}
              read={(p) => formatGrams(listedWeightG(p))}
            />
            {/* A column is a row of four here, so a plain piece gets a dash
                rather than a blank the eye reads as missing data. */}
            <Line label={t("compare.stones")} pieces={pieces} read={(p) => p.stones || "—"} />
            <Line
              label={t("compare.price")}
              pieces={pieces}
              read={(p) => (p.soldAt ? t("card.sold") : formatPKR(p.salePricePkr ?? p.pricePkr))}
            />
          </tbody>
        </table>
      </div>
    </DialogContent>
  );
}

function Line({
  label,
  pieces,
  read,
}: {
  label: string;
  pieces: readonly Product[];
  read: (piece: Product) => string;
}) {
  return (
    <tr className="border-b border-gold/15 last:border-0">
      <th
        scope="row"
        className="sticky start-0 bg-ivory p-3 text-start text-sm font-normal text-warmgrey"
      >
        {label}
      </th>
      {pieces.map((piece) => (
        <td
          key={piece.sku}
          dir="auto"
          className="nums p-3 align-top text-[15px] font-medium text-ink"
        >
          {read(piece)}
        </td>
      ))}
    </tr>
  );
}
