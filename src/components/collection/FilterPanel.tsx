import type { Product } from "@/data/products";
import { formatPKR } from "@/lib/site";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import {
  countFor,
  isDirty,
  optionsFor,
  type Bounds,
  type Filters,
  type Range,
} from "@/lib/filters";
import { useT, type SiteKey } from "@/lib/strings/site";

const METAL_LABELS: Record<string, SiteKey> = {
  gold: "filter.gold",
  silver: "filter.silver",
  diamond: "filter.diamond",
};

type Props = {
  products: Product[];
  filters: Filters;
  bounds: Bounds;
  onChange: (next: Filters) => void;
  onClear: () => void;
};

/**
 * A facet's name — Metal, Purity, Price — sitting under the panel's own
 * heading, which is why these are h3 and `PanelHeading` below is h2. They were
 * both h3, so the collection page went from its h1 straight to six h3s with no
 * h2 anywhere in between.
 */
function FacetHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="font-sans text-[15px] font-semibold text-ink">{children}</h3>;
}

/** The panel itself: one of the collection page's two sections. */
function PanelHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="type-sub text-primary">{children}</h2>;
}

function CheckboxRow({
  label,
  count,
  checked,
  onToggle,
}: {
  label: string;
  count: number;
  checked: boolean;
  onToggle: () => void;
}) {
  const disabled = count === 0 && !checked;

  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-3 py-1.5 text-[15px] transition-colors pointer-coarse:min-h-11",
        disabled ? "cursor-not-allowed text-warmgrey/60" : "text-ink hover:text-primary",
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onToggle}
        className="h-4 w-4 shrink-0 accent-[var(--primary)]"
      />
      <span className="flex-1">{label}</span>
      <span className="nums text-[13px] text-warmgrey">{count}</span>
    </label>
  );
}

export function FilterPanel({ products, filters, bounds, onChange, onClear }: Props) {
  const toggle = (facet: "metals" | "karats" | "stones", value: string) => {
    const current = filters[facet];
    const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
    onChange({ ...filters, [facet]: next });
  };

  const dirty = isDirty(filters, bounds);
  const t = useT();
  const stones = optionsFor(products, "stones").filter((s) => s.trim() !== "");
  const priceStep = Math.max(1000, Math.round((bounds.price[1] - bounds.price[0]) / 100));

  return (
    <div className="space-y-7">
      <div className="flex min-h-11 items-center justify-between">
        <PanelHeading>{t("coll.refine")}</PanelHeading>
        {dirty && (
          <button
            type="button"
            onClick={onClear}
            className="min-h-11 text-sm font-medium text-primary underline decoration-gold underline-offset-4 transition-colors hover:text-gold-deep"
          >
            {t("filter.clear")}
          </button>
        )}
      </div>

      {/* Metal */}
      <div>
        <FacetHeading>{t("filter.metal")}</FacetHeading>
        <div className="mt-2">
          {optionsFor(products, "metals").map((m) => (
            <CheckboxRow
              key={m}
              label={METAL_LABELS[m] ? t(METAL_LABELS[m]) : m}
              count={countFor(products, filters, "metals", m)}
              checked={filters.metals.includes(m)}
              onToggle={() => toggle("metals", m)}
            />
          ))}
        </div>
      </div>

      <div className="h-px bg-gold/25" />

      {/* Karat / purity */}
      <div>
        <FacetHeading>{t("filter.purity")}</FacetHeading>
        <div className="mt-2">
          {optionsFor(products, "karats").map((k) => (
            <CheckboxRow
              key={k}
              label={k === "925" ? t("filter.sterling") : k}
              count={countFor(products, filters, "karats", k)}
              checked={filters.karats.includes(k)}
              onToggle={() => toggle("karats", k)}
            />
          ))}
        </div>
      </div>

      <div className="h-px bg-gold/25" />

      {/* Price */}
      <div>
        <FacetHeading>{t("filter.price")}</FacetHeading>
        <p className="nums mt-2 text-sm text-warmgrey">
          <bdi>{formatPKR(filters.price[0])}</bdi> – <bdi>{formatPKR(filters.price[1])}</bdi>
        </p>
        <Slider
          className="mt-5"
          min={bounds.price[0]}
          max={bounds.price[1]}
          step={priceStep}
          value={filters.price}
          onValueChange={(v) => onChange({ ...filters, price: [v[0], v[1]] as Range })}
          aria-label={t("filter.priceRange")}
        />
      </div>

      <div className="h-px bg-gold/25" />

      {/* Weight */}
      <div>
        <FacetHeading>{t("filter.weight")}</FacetHeading>
        <p className="nums mt-2 text-sm text-warmgrey">
          <bdi>{filters.weight[0].toFixed(0)} g</bdi> – <bdi>{filters.weight[1].toFixed(0)} g</bdi>
        </p>
        <Slider
          className="mt-5"
          min={bounds.weight[0]}
          max={bounds.weight[1]}
          step={1}
          value={filters.weight}
          onValueChange={(v) => onChange({ ...filters, weight: [v[0], v[1]] as Range })}
          aria-label={t("filter.weightRange")}
        />
      </div>

      {/* Stones. A plain gold piece has none, and is not offered as a choice
          with no name; where no piece here has any, there is nothing to ask. */}
      {stones.length > 0 ? (
        <>
          <div className="h-px bg-gold/25" />
          <div>
            <FacetHeading>{t("filter.stones")}</FacetHeading>
            <div className="mt-2">
              {stones.map((s) => (
                <CheckboxRow
                  key={s}
                  label={s}
                  count={countFor(products, filters, "stones", s)}
                  checked={filters.stones.includes(s)}
                  onToggle={() => toggle("stones", s)}
                />
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
