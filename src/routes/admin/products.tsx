import { useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Gem, Loader2, Plus, Search, Upload, X } from "lucide-react";

import {
  Banner,
  Card,
  Chip,
  ConfirmButton,
  EmptyState,
  FieldError,
  Flash,
  FormSection,
  PageHeading,
  SaveBar,
  Select,
  blockTitle,
  fieldHint,
  readable,
  useFlash,
  useFormInPlaceOfList,
} from "@/components/admin/ui";
import { Button, ButtonIcon } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

import {
  KARATS,
  METALS,
  blankProductForm,
  deleteProduct,
  fetchAdminCategories,
  fetchAdminProducts,
  grossWeightFor,
  makingChargesFor,
  productFormSchema,
  productToForm,
  removeProductImage,
  saveProduct,
  setProductSold,
  slugify,
  soldOn,
  toNumber,
  uploadProductImage,
  type AdminCategory,
  type AdminProduct,
  type ProductForm as ProductFormValues,
} from "@/lib/admin";
import { imageFor } from "@/lib/catalogue";
import { fetchRateSnapshot, rateFor } from "@/lib/rates";
import { formatPKR } from "@/lib/site";
import { pricedWeightFor, tracksMetalRate } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/products")({
  component: ProductsScreen,
});

type Editing = { mode: "new" } | { mode: "edit"; row: AdminProduct } | null;

/**
 * Which pieces the list is showing.
 *
 * "For sale" is the default because it is the catalogue as a customer sees it,
 * and that is what the shop is usually looking at. Sold pieces are not gone —
 * they are one choice away, which is the whole point of marking rather than
 * deleting.
 */
type Showing = "live" | "sold" | "all";

function ProductsScreen() {
  const [editing, setEditing] = useState<Editing>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [showing, setShowing] = useState<Showing>("live");
  const queryClient = useQueryClient();
  const { message, flash } = useFlash();
  useFormInPlaceOfList(editing !== null);

  const products = useQuery({ queryKey: ["admin", "products"], queryFn: fetchAdminProducts });
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: fetchAdminCategories });

  const liveCount = useMemo(
    () => (products.data ?? []).filter((p) => !p.sold_at).length,
    [products.data],
  );

  /** Whether an empty list is empty because of the filters or because it is. */
  const narrowed = query.trim() !== "" || category !== "" || showing !== "all";

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (products.data ?? []).filter((p) => {
      if (showing === "live" && p.sold_at) return false;
      if (showing === "sold" && !p.sold_at) return false;
      if (category && p.category_slug !== category) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    });
  }, [products.data, query, category, showing]);

  /*
   * Saving sends you back to the list, which used to happen in silence — the
   * form vanished and the list looked the way it always does. The message says
   * which piece it was, so the trip was visibly worth taking.
   */
  async function afterSave(note: string) {
    setEditing(null);
    flash(note);
    await queryClient.invalidateQueries();
  }

  if (editing) {
    return (
      <ProductForm
        key={editing.mode === "edit" ? editing.row.id : "new"}
        row={editing.mode === "edit" ? editing.row : null}
        categories={categories.data ?? []}
        onDone={(note) => void afterSave(note)}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <>
      <PageHeading title="Products" hint={`${liveCount} pieces on the website.`}>
        <Button onClick={() => setEditing({ mode: "new" })} disabled={!categories.data?.length}>
          <Plus aria-hidden="true" />
          Add product
        </Button>
      </PageHeading>

      <Flash message={message} />
      {products.error ? <Banner tone="error">{(products.error as Error).message}</Banner> : null}

      {/*
        One row on a desktop. On a phone the search has a line to itself,
        because three controls side by side left it too narrow to read a SKU
        in, and the two lists share the one under it.
      */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="relative col-span-2 sm:col-span-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-warmgrey"
            aria-hidden="true"
          />
          <Input
            type="search"
            placeholder="Search by name or SKU"
            aria-label="Search pieces by name or SKU"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="bg-card pl-10"
          />
        </div>
        <Select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter by category"
          className="sm:w-auto"
        >
          <option value="">All categories</option>
          {(categories.data ?? []).map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          value={showing}
          onChange={(e) => setShowing(e.target.value as Showing)}
          aria-label="Which pieces to show"
          className="sm:w-auto"
        >
          <option value="live">For sale</option>
          <option value="sold">Sold</option>
          <option value="all">All</option>
        </Select>
      </div>

      {products.isPending ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-[14px]" />
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-ink/8">
            {shown.map((p) => (
              <li key={p.id}>
                {/*
                  The price is at the end of the line on a desktop and under
                  the name on a phone, where it squeezed the middle until the
                  SKU and the weight — the two things anybody is scanning for —
                  were cut off mid-word.
                */}
                <button
                  type="button"
                  onClick={() => setEditing({ mode: "edit", row: p })}
                  className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-champagne/20 sm:items-center"
                >
                  <img
                    src={imageFor(p.image_keys?.[0])}
                    alt=""
                    loading="lazy"
                    className={cn(
                      "h-14 w-14 shrink-0 rounded-[8px] object-cover",
                      // A sold piece is still in the list but is no longer the
                      // shop's stock, so it reads quieter than the rest.
                      p.sold_at && "opacity-50",
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block leading-snug font-medium text-ink">{p.name}</span>
                    <span className="nums mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-warmgrey">
                      <span>{p.sku}</span>
                      <span>{p.karat}</span>
                      {p.sold_at ? null : <span>{Number(p.gross_weight_g).toFixed(3)} g</span>}
                      {p.sold_at || !p.stones ? null : (
                        <span className="hidden sm:inline">{p.stones}</span>
                      )}
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 empty:hidden sm:mt-1">
                      <Price of={p} className="sm:hidden" />
                      {p.sold_at ? <Chip>Sold {soldOn(p.sold_at)}</Chip> : null}
                      {p.is_new && !p.sold_at ? <Chip tone="settled">New</Chip> : null}
                      {p.sale_price_pkr != null && !p.sold_at ? (
                        <Chip tone="bridal">Sale</Chip>
                      ) : null}
                    </span>
                  </span>
                  <Price of={p} className="hidden shrink-0 text-right sm:block" />
                </button>
              </li>
            ))}
          </ul>

          {shown.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-champagne/40 text-gold-deep">
                <Gem className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
              </span>
              <p className="mt-4 text-lg font-semibold text-primary">
                {narrowed ? "Nothing matches that" : "No pieces yet"}
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-warmgrey">
                {narrowed
                  ? "Try a different word, or clear the filters."
                  : "Add the first piece and it appears on the website straight away."}
              </p>
              <div className="mt-6 flex justify-center">
                {narrowed ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setQuery("");
                      setCategory("");
                      setShowing("all");
                    }}
                  >
                    Clear search and filters
                  </Button>
                ) : (
                  <Button
                    onClick={() => setEditing({ mode: "new" })}
                    disabled={!categories.data?.length}
                  >
                    <Plus aria-hidden="true" />
                    Add product
                  </Button>
                )}
              </div>
            </div>
          ) : null}
        </Card>
      )}
    </>
  );
}

/** What it costs, with the price before the discount struck through beside it. */
function Price({ of: piece, className }: { of: AdminProduct; className?: string }) {
  return (
    <span className={cn("nums", className)}>
      <span className="font-semibold text-primary">
        {formatPKR(piece.sale_price_pkr ?? piece.price_pkr)}
      </span>
      {piece.sale_price_pkr != null ? (
        <span className="ml-2 text-[13px] text-warmgrey line-through sm:ml-0 sm:block">
          {formatPKR(piece.price_pkr)}
        </span>
      ) : null}
    </span>
  );
}

// ---------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------

function ProductForm({
  row,
  categories,
  onDone,
  onCancel,
}: {
  row: AdminProduct | null;
  categories: AdminCategory[];
  /** Takes the message the list should show once this form has closed. */
  onDone: (note: string) => void;
  onCancel: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [marking, setMarking] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  /**
   * Storage objects this edit has created or dropped, but which the product row
   * does not yet agree with. Nothing is deleted from the bucket until the form
   * is either saved or abandoned, so a half-finished edit can never leave a
   * live product pointing at an image that has already been removed.
   */
  const uploaded = useRef<string[]>([]);
  const dropped = useRef<string[]>([]);

  const rates = useQuery({ queryKey: ["rates", "snapshot"], queryFn: fetchRateSnapshot });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: row
      ? productToForm(row)
      : blankProductForm(categories[0]?.slug ?? "bridal-sets"),
  });

  const imageKeys = watch("imageKeys") ?? [];
  const making = makingChargesFor(watch());
  const grossWeight = grossWeightFor(watch());
  const pricedWeight = (() => {
    const net = toNumber(watch("netWeightG"));
    return net === undefined ? undefined : pricedWeightFor(net, toNumber(watch("polishGPerTola")));
  })();
  const discount = toNumber(watch("discountPkr"));
  const listedPrice = toNumber(watch("pricePkr"));

  /*
   * Whether this piece will re-price with the gold rate.
   *
   * catalogue.ts falls back to the stored price when making_charges_pkr is
   * null, and making charges are derived from this panel — so leaving it blank
   * quietly freezes the piece at whatever it was listed at, while the rest of
   * the catalogue moves every morning. That is not something anyone should
   * discover from a customer, so the form says it while there is still time to
   * act on it.
   */
  const metal = watch("metal");
  const tracksRate = tracksMetalRate(metal);
  const willTrackRate = making !== undefined && Boolean(toNumber(watch("netWeightG")));

  async function onSubmit(values: ProductFormValues) {
    setFailure(null);
    try {
      await saveProduct(values, row?.id);
      // The row now matches the form, so the images it no longer references are
      // safe to delete and the ones it does reference are safe to keep.
      await Promise.all(dropped.current.map(removeProductImage));
      dropped.current = [];
      uploaded.current = [];
      onDone(row ? `Saved “${values.name}”.` : `“${values.name}” is on the website.`);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Could not save.");
    }
  }

  /** Abandoning the edit takes the unreferenced uploads with it. */
  async function onAbandon() {
    const orphans = uploaded.current;
    uploaded.current = [];
    dropped.current = [];
    onCancel();
    await Promise.all(orphans.map(removeProductImage));
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setFailure(null);
    setUploading(true);

    try {
      const sku = getValues("sku") || getValues("slug") || "unfiled";
      const room = 4 - imageKeys.length;
      const chosen = Array.from(files).slice(0, Math.max(room, 0));

      if (chosen.length === 0) throw new Error("Four images is the maximum.");

      const paths: string[] = [];
      for (const file of chosen) paths.push(await uploadProductImage(file, sku));

      uploaded.current = [...uploaded.current, ...paths];
      setValue("imageKeys", [...imageKeys, ...paths], { shouldValidate: true });
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Could not upload that image.");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function dropImage(key: string) {
    setValue(
      "imageKeys",
      imageKeys.filter((k) => k !== key),
      { shouldValidate: true },
    );

    // Not deleted yet: until this form is saved, the stored product still
    // references this image. It stays in `uploaded` too if it came from this
    // session, so abandoning the edit cleans it up either way.
    dropped.current = [...dropped.current, key];
  }

  /**
   * Fills the price panel from the published rate for this piece's karat.
   * Making charges are whatever is left of the listed price afterwards, which
   * is the invariant the products table enforces.
   */
  function priceFromRate() {
    // getValues returns what the inputs hold, so every number is still a string.
    const values = getValues();
    const rate = rateFor(rates.data, values.karat);

    if (!rate) {
      setFailure(`No published rate for ${values.karat}. Set one on the Gold rate screen first.`);
      return;
    }

    // Metal plus polish — the same weight the storefront charges the rate on.
    const net = toNumber(values.netWeightG);
    if (!net) {
      setFailure("Enter a net metal weight first.");
      return;
    }
    const weight = pricedWeightFor(net, toNumber(values.polishGPerTola));

    setFailure(null);
    setValue("rateBasisPkrPerG", String(rate.perGram), { shouldValidate: true });
    setValue("metalValuePkr", String(Math.round(weight * rate.perGram)), { shouldValidate: true });
    // A plain gold piece has no stone value, but the panel needs all three
    // parts, so seed it rather than leaving the breakdown half-filled.
    if (toNumber(values.stoneValuePkr) === undefined) {
      setValue("stoneValuePkr", "0", { shouldValidate: true });
    }
  }

  async function onDelete() {
    if (!row) return;
    setDeleting(true);
    try {
      await deleteProduct(row.id);
      onDone(`Deleted “${row.name}”.`);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Could not delete.");
      setDeleting(false);
    }
  }

  /**
   * Marks the piece sold, or puts it back on the website.
   *
   * No confirmation, unlike delete — this one is reversible by the button
   * beside it, and asking twice for something undoable is how a panel trains
   * the shop to click through warnings.
   */
  async function onToggleSold() {
    if (!row) return;
    setMarking(true);
    try {
      await setProductSold(row.id, !row.sold_at);
      onDone(
        row.sold_at
          ? `“${row.name}” is back on the website.`
          : `“${row.name}” is marked sold and off the website.`,
      );
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Could not change that.");
      setMarking(false);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <PageHeading title={row ? row.name : "New product"} hint={row?.sku}>
        <Button type="button" variant="outline" onClick={() => void onAbandon()}>
          <ArrowLeft aria-hidden="true" />
          Back
        </Button>
      </PageHeading>

      <div className="space-y-4">
        {/* Where it stands, and the one press that changes it. At the top
            because it is the commonest reason a piece is opened at all, and
            it does not wait for Save. */}
        {row ? (
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
            <p className="nums text-sm font-medium text-ink">
              {row.sold_at ? `Sold ${soldOn(row.sold_at)}` : "On the website"}
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={marking}
              onClick={() => void onToggleSold()}
            >
              {marking ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {row.sold_at ? "Put back on the website" : "Mark as sold"}
            </Button>
          </Card>
        ) : null}

        <Section title="Identity">
          <Field label="Name" error={errors.name?.message} className="sm:col-span-2">
            <Input
              {...register("name")}
              onBlur={(e) => {
                if (!getValues("slug")) setValue("slug", slugify(e.target.value));
              }}
            />
          </Field>

          <Field
            label="Web address"
            error={errors.slug?.message}
            hint="What comes after /products/"
          >
            <Input {...register("slug")} />
          </Field>

          <Field label="SKU" error={errors.sku?.message}>
            <Input {...register("sku")} className="uppercase" />
          </Field>

          <Field
            label="Category"
            error={errors.categorySlug?.message}
            hint="The closest one. A Chokar shows under Necklace Set as well."
          >
            <Select {...register("categorySlug")}>
              {/*
                Grouped by parent so the four kinds of necklace set read as
                belonging to it, rather than as four more categories sitting
                alongside Rings.
              */}
              {categories
                .filter((c) => !c.parent_slug)
                .map((parent) => {
                  const children = categories.filter((c) => c.parent_slug === parent.slug);
                  return children.length === 0 ? (
                    <option key={parent.slug} value={parent.slug}>
                      {parent.name}
                    </option>
                  ) : (
                    <optgroup key={parent.slug} label={parent.name}>
                      <option value={parent.slug}>{parent.name} — unsorted</option>
                      {children.map((child) => (
                        <option key={child.slug} value={child.slug}>
                          {child.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
            </Select>
          </Field>

          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-ink sm:self-center">
            <input
              type="checkbox"
              {...register("isNew")}
              className="h-5 w-5 shrink-0 accent-primary"
            />
            Show in New Arrivals
          </label>
        </Section>

        <Section title="Specification">
          <Field label="Metal" error={errors.metal?.message}>
            <Select {...register("metal")}>
              {METALS.map((m) => (
                <option key={m} value={m}>
                  {readable(m)}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Karat" error={errors.karat?.message}>
            <Select {...register("karat")}>
              {KARATS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Net metal weight (g)"
            error={errors.netWeightG?.message}
            hint="Before polish and stones."
          >
            <Input
              type="number"
              inputMode="decimal"
              step="0.001"
              {...register("netWeightG")}
              className="nums"
            />
          </Field>

          <Field
            label="Polish (g per tola)"
            error={errors.polishGPerTola?.message}
            hint="Blank for none."
          >
            <Input
              type="number"
              inputMode="decimal"
              step="0.01"
              {...register("polishGPerTola")}
              className="nums"
            />
          </Field>

          <Worked
            rows={[
              ["Gross weight", grossWeight === undefined ? "—" : `${grossWeight.toFixed(3)} g`],
              [
                "Charged at the gold rate",
                pricedWeight !== undefined && pricedWeight > 0
                  ? `${pricedWeight.toFixed(3)} g`
                  : "—",
              ],
            ]}
          />

          <Field
            label="Stones"
            error={errors.stones?.message}
            hint="Such as Emerald & Pearl."
            className="sm:col-span-2"
          >
            <Input {...register("stones")} />
          </Field>

          <Field
            label="Stone weight (g)"
            error={errors.stoneWeightG?.message}
            hint="In the gross weight, not in the price."
          >
            <Input
              type="number"
              inputMode="decimal"
              step="0.001"
              {...register("stoneWeightG")}
              className="nums"
            />
          </Field>

          <Field label="Dimensions" error={errors.dimensions?.message}>
            <Input {...register("dimensions")} />
          </Field>

          <Field
            label="Ring sizes"
            error={errors.sizes?.message}
            hint="Commas between them. Blank if it has none."
            className="sm:col-span-2"
          >
            <Input {...register("sizes")} placeholder="12, 14, 16, 18" />
          </Field>

          <Field label="Description" error={errors.description?.message} className="sm:col-span-2">
            <textarea
              {...register("description")}
              rows={4}
              className="w-full rounded-field border border-input bg-transparent px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
            />
          </Field>
        </Section>

        {/*
          One panel, not two. Price, discount and the breakdown were split
          across a "Pricing" section and this one, which meant setting a price
          and explaining it were separate jobs on the same screen. They are the
          same job.
        */}
        <Section title="Price">
          <Field label="Price (PKR)" error={errors.pricePkr?.message}>
            <Input
              type="number"
              inputMode="numeric"
              step="1"
              {...register("pricePkr")}
              className="nums"
            />
          </Field>

          <Field
            label="Discount (PKR)"
            error={errors.discountPkr?.message}
            hint="In rupees, not percent. Blank for none."
          >
            <Input
              type="number"
              inputMode="numeric"
              step="1"
              {...register("discountPkr")}
              className="nums"
            />
          </Field>

          {discount !== undefined && listedPrice !== undefined ? (
            <Worked rows={[["After discount", formatPKR(Math.max(0, listedPrice - discount))]]} />
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/8 pt-5 sm:col-span-2">
            <div>
              <p className={blockTitle}>How the price is made up</p>
              <p className="mt-0.5 text-[13px] text-warmgrey">All three, or none of them.</p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={priceFromRate}
              disabled={!rates.data}
              className="w-full sm:w-auto"
            >
              <ButtonIcon>
                <Gem aria-hidden="true" />
              </ButtonIcon>
              Fill from today&rsquo;s rate
            </Button>
          </div>

          <Field label="Metal value (PKR)" error={errors.metalValuePkr?.message}>
            <Input
              type="number"
              inputMode="numeric"
              step="1"
              {...register("metalValuePkr")}
              className="nums"
            />
          </Field>

          <Field label="Stone value (PKR)" error={errors.stoneValuePkr?.message}>
            <Input
              type="number"
              inputMode="numeric"
              step="1"
              {...register("stoneValuePkr")}
              className="nums"
            />
          </Field>

          <Field label="Rate basis (PKR / g)" error={errors.rateBasisPkrPerG?.message}>
            <Input
              type="number"
              inputMode="numeric"
              step="1"
              {...register("rateBasisPkrPerG")}
              className="nums"
            />
          </Field>

          <Worked
            rows={[["Making charges", making === undefined ? "—" : formatPKR(making)]]}
            wrong={making !== undefined && making < 0}
          />

          <div className="sm:col-span-2">
            {!tracksRate ? (
              <Banner tone="info">Silver keeps the price typed here. It has no daily rate.</Banner>
            ) : willTrackRate ? (
              <Banner tone="ok">This piece follows the gold rate every day.</Banner>
            ) : (
              <Banner tone="caution">
                This price stays fixed and will not follow the gold rate until the three boxes above
                are filled.
              </Banner>
            )}
          </div>
        </Section>

        <Section title="Photographs">
          <div className="sm:col-span-2">
            <div className="flex flex-wrap gap-4 pt-1">
              {imageKeys.map((key) => (
                <div key={key} className="relative">
                  <img
                    src={imageFor(key)}
                    alt=""
                    className="h-24 w-24 rounded-[10px] object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => dropImage(key)}
                    aria-label="Remove image"
                    /* Drawn at nine and pressed at eleven, so it neither
                       hides the photograph nor asks for a careful aim. */
                    className="absolute -top-2.5 -right-2.5 grid h-9 w-9 place-items-center rounded-full border border-ink/10 bg-card text-ink shadow-sm after:absolute after:-inset-1 hover:text-destructive"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                  {!key.includes("/") ? (
                    <span className="mt-1 block text-center text-xs text-warmgrey">
                      placeholder
                    </span>
                  ) : null}
                </div>
              ))}
            </div>

            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              hidden
              onChange={(e) => void onFiles(e.target.files)}
            />

            <Button
              type="button"
              variant="outline"
              className="mt-4"
              disabled={uploading || imageKeys.length >= 4}
              onClick={() => fileInput.current?.click()}
            >
              <ButtonIcon>
                {uploading ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <Upload aria-hidden="true" />
                )}
              </ButtonIcon>
              Upload images
            </Button>

            <FieldError message={errors.imageKeys?.message} />

            <p className={fieldHint}>Two to four. Square, in the same light.</p>
          </div>
        </Section>
      </div>

      {/*
        Delete stays down here in the page rather than riding along in the bar
        below. The bar is pinned under a thumb for the whole length of the
        form, and the one button on it that cannot be undone has no business
        being permanently within reach of a mis-tap.
      */}
      {row ? (
        <div className="mt-4">
          <FormSection title="Delete this piece">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-warmgrey">
                For good, with its photographs. If it sold, mark it sold instead.
              </p>
              <ConfirmButton
                busy={deleting}
                question="Delete for good?"
                onConfirm={() => void onDelete()}
              />
            </div>
          </FormSection>
        </div>
      ) : null}

      <SaveBar failure={failure}>
        <Button type="submit" disabled={isSubmitting || uploading} className="flex-1 sm:flex-none">
          {isSubmitting ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {row ? "Save changes" : "Create product"}
        </Button>

        <Button type="button" variant="outline" onClick={() => void onAbandon()}>
          Cancel
        </Button>
      </SaveBar>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Form furniture
// ---------------------------------------------------------------------------

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <FormSection title={title}>
      <div className="grid items-start gap-5 sm:grid-cols-2">{children}</div>
    </FormSection>
  );
}

/** Figures the form works out for itself, set apart from the ones that are typed. */
function Worked({
  rows,
  wrong = false,
}: {
  rows: ReadonlyArray<readonly [label: string, value: string]>;
  wrong?: boolean;
}) {
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-2 rounded-[10px] bg-champagne/25 px-4 py-3 sm:col-span-2">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-[13px] text-ink/75">{label}</dt>
          <dd className={cn("nums font-semibold", wrong ? "text-destructive" : "text-primary")}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="text-sm font-medium text-ink">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint ? <p className={fieldHint}>{hint}</p> : null}
      <FieldError message={error} />
    </label>
  );
}
