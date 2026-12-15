import bridal from "@/assets/cat-bridal.webp";
import bangles from "@/assets/cat-bangles.webp";
import rings from "@/assets/cat-rings.webp";
import earrings from "@/assets/cat-earrings.webp";
import lockets from "@/assets/cat-lockets.webp";
import silver from "@/assets/cat-silver.webp";
import heroBridal from "@/assets/hero-bridal.webp";

import type { Product } from "@/data/products";
import type { SupabaseClient } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

/**
 * categories.parent_slug is newer than the generated Database type, which the
 * platform regenerates and must not be hand-edited. Only the category queries
 * go through this; everything else here stays fully typed.
 */
const untypedDb = supabase as unknown as SupabaseClient;
import { fetchRateSnapshot, type RateSnapshot } from "@/lib/rates";
import { livePriceFor, liveSalePrice, pricedWeightFor } from "@/lib/pricing";
import { soldLast } from "@/lib/filters";

// ---------------------------------------------------------------------------
// Sold pieces
// ---------------------------------------------------------------------------

/**
 * Set to true by the Android app's own build — see mobile/app/vite.config.ts —
 * and undefined everywhere else: the website, its server render, and tests.
 * `typeof` because an undefined global is not an error to ask about.
 */
declare const __APP_SHELL__: boolean | undefined;

/**
 * Whether this build may be handed sold pieces.
 *
 * The database shows a sold piece only to a request carrying x-include-sold
 * (migration 20261115200000), because a client that does not know what sold_at
 * means would draw a sold piece as an ordinary one, priced, with an Enquire
 * button. The website knows; it shows them labelled and unorderable.
 *
 * The app's own screens do not ask. They are not taught to draw a sold piece,
 * and the installed copies on customers' phones cannot be — so the app keeps
 * the catalogue it has always had, and the shop's website inside it, which is
 * this build, is where sold pieces appear.
 */
const MAY_SHOW_SOLD = !(typeof __APP_SHELL__ !== "undefined" && __APP_SHELL__ === true);

/**
 * The products table, asking for sold pieces too where `withSold` is set.
 *
 * Opt-in per query on purpose. The browsing surfaces ask: a collection, the
 * new arrivals, search, the saved list and a piece's own page. The surfaces
 * that are selling something do not, and the database keeps sold pieces out
 * of them without any code here having to remember: the homepage rails, "You
 * may also like", and above all the cart, which must never be able to order
 * a piece that has gone.
 */
function productsTable(columns: string, { withSold }: { withSold: boolean }) {
  const query = untypedDb.from("products").select(columns);
  return withSold && MAY_SHOW_SOLD ? query.setHeader("x-include-sold", "1") : query;
}

/**
 * Bundled placeholder art, keyed by the short strings ("bridal", "rings") that
 * products.image_keys held before real photography existed. Rows still carrying
 * those keys keep rendering; rows the admin panel has uploaded a photograph for
 * carry a storage object path instead.
 */
const IMAGES: Record<string, string> = {
  bridal,
  bangles,
  rings,
  earrings,
  lockets,
  silver,
  heroBridal,
};

const FALLBACK_IMAGE = bridal;

/** Bucket the admin panel uploads product photography into. */
export const PRODUCT_IMAGE_BUCKET = "product-images";

/**
 * Resolves one image_keys entry to something an <img src> can use.
 *
 * Three shapes are accepted, in the order the catalogue is migrating through:
 * a placeholder key, an uploaded storage object path (always contains a slash),
 * or an absolute URL. An unrecognised value falls back to a placeholder rather
 * than rendering a broken image.
 */
export function imageFor(key: string | undefined): string {
  if (!key) return FALLBACK_IMAGE;
  if (IMAGES[key]) return IMAGES[key];
  if (/^https?:\/\//i.test(key)) return key;
  if (key.includes("/")) {
    return supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(key).data.publicUrl;
  }
  return FALLBACK_IMAGE;
}

export type Category = {
  slug: string;
  name: string;
  image: string;
  sortOrder: number;
  /** null for a top-level category; the parent's slug for a sub-category. */
  parentSlug: string | null;
};

/** A top-level category with whatever sits under it. */
export type CategoryTree = Category & { children: Category[] };

type ProductRow = {
  net_weight_g?: number | null;
  polish_g_per_tola?: number | null;
  making_charges_pkr?: number | null;
  stone_value_pkr?: number | null;
  discount_pkr?: number | null;
  id: string;
  sku: string;
  name: string;
  slug: string;
  category_slug: string;
  metal: string;
  karat: string;
  gross_weight_g: number;
  stones: string;
  price_pkr: number;
  sale_price_pkr: number | null;
  image_keys: string[];
  is_new: boolean;
  created_at: string;
  sold_at?: string | null;
};

/**
 * Detail-only columns. Optional because a product added before the detail
 * migration — or through a future admin screen that skips them — must still
 * render a usable page rather than an error.
 */
type ProductDetailRow = ProductRow & {
  description?: string | null;
  net_weight_g?: number | null;
  stone_weight_g?: number | null;
  polish_g_per_tola?: number | null;
  dimensions?: string | null;
  sizes?: string[] | null;
  metal_value_pkr?: number | null;
  making_charges_pkr?: number | null;
  stone_value_pkr?: number | null;
  discount_pkr?: number | null;
  rate_basis_pkr_per_g?: number | null;
};

/**
 * Today's price for a row, or the stored one when it cannot be rebuilt.
 *
 * price_pkr is the figure the piece was last saved at. It is kept as a fallback
 * and for coarse ordering in SQL, but what a visitor sees is recomputed here
 * against the published rate, so the catalogue never quotes a stale gold price.
 */
function priceOf(row: ProductRow, snapshot: RateSnapshot | undefined) {
  const live = livePriceFor(
    {
      metal: row.metal,
      karat: row.karat,
      netWeightG: Number(row.net_weight_g ?? row.gross_weight_g),
      polishGPerTola: row.polish_g_per_tola ?? 0,
      makingChargesPkr: row.making_charges_pkr ?? 0,
      stoneValuePkr: row.stone_value_pkr ?? 0,
    },
    snapshot,
  );

  // A piece with no stored making charge would price at bare metal value, which
  // would be a real and expensive lie. Fall back to the stored figure instead.
  if (!live || row.making_charges_pkr == null) {
    return { pricePkr: row.price_pkr, salePricePkr: row.sale_price_pkr ?? undefined };
  }

  return {
    pricePkr: live.pricePkr,
    salePricePkr: liveSalePrice(row.price_pkr, row.sale_price_pkr, live.pricePkr, row.discount_pkr),
    live,
  };
}

/** Maps a database row onto the Product shape ProductCard already consumes. */
export function mapProduct(
  row: ProductRow,
  categoryName: string,
  snapshot?: RateSnapshot | undefined,
): Product {
  const { pricePkr, salePricePkr } = priceOf(row, snapshot);

  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    slug: row.slug,
    category: categoryName,
    metal: row.metal as Product["metal"],
    karat: row.karat,
    grossWeightG: Number(row.gross_weight_g),
    pricedWeightG: pricedWeightFor(
      Number(row.net_weight_g ?? row.gross_weight_g),
      row.polish_g_per_tola,
    ),
    stones: row.stones,
    pricePkr,
    // tsconfig sets exactOptionalPropertyTypes, so an optional field must be
    // omitted entirely rather than set to undefined.
    ...(salePricePkr !== undefined ? { salePricePkr } : {}),
    images: [imageFor(row.image_keys?.[0]), imageFor(row.image_keys?.[1] ?? row.image_keys?.[0])],
    isNew: row.is_new,
    ...(row.sold_at ? { soldAt: row.sold_at } : {}),
  };
}

/**
 * The day's rates, or undefined if they cannot be read.
 *
 * Prices degrade to the last saved figure when this fails. A catalogue showing
 * yesterday's price is a small problem; a catalogue that will not load because
 * the rate table hiccuped is a much larger one.
 */
async function safeRateSnapshot(): Promise<RateSnapshot | undefined> {
  try {
    return await fetchRateSnapshot();
  } catch {
    return undefined;
  }
}

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await untypedDb
    .from("categories")
    .select("slug, name, image_key, sort_order, parent_slug")
    .order("sort_order");

  if (error) throw new Error(error.message);

  return ((data ?? []) as CategoryRow[]).map(toCategory);
}

type CategoryRow = {
  slug: string;
  name: string;
  image_key: string;
  sort_order: number;
  parent_slug?: string | null;
};

function toCategory(c: CategoryRow): Category {
  return {
    slug: c.slug,
    name: c.name,
    image: imageFor(c.image_key),
    sortOrder: c.sort_order,
    parentSlug: c.parent_slug ?? null,
  };
}

/**
 * The categories arranged as one level of nesting.
 *
 * Everything that renders navigation wants this shape rather than the flat
 * list, and building it in one place keeps the header, the home tiles and the
 * collections index from each inventing their own version.
 */
export function categoryTree(all: Category[]): CategoryTree[] {
  const tops = all.filter((c) => !c.parentSlug).sort((a, b) => a.sortOrder - b.sortOrder);
  return tops.map((top) => ({
    ...top,
    children: all
      .filter((c) => c.parentSlug === top.slug)
      .sort((a, b) => a.sortOrder - b.sortOrder),
  }));
}

export type CollectionData = {
  category: Category;
  /** Sub-categories of this one, empty for a leaf or a childless category. */
  children: Category[];
  products: Product[];
};

/**
 * Loads one category and all of its products in a single round trip.
 * The catalogue is small (48 rows), so filtering and sorting happen in memory —
 * that keeps live filter counts exact and avoids a query per facet change.
 */
/**
 * One category, or null when no such collection exists.
 *
 * Split out so the route can answer with a 404 before rendering anything. The
 * page used to title itself from the slug, which turned every mistyped or
 * invented URL under /collections into a plausible, indexable page with a
 * made-up name.
 */
export async function fetchCategory(slug: string): Promise<Category | null> {
  const { data, error } = await untypedDb
    .from("categories")
    .select("slug, name, image_key, sort_order, parent_slug")
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return toCategory(data as CategoryRow);
}

/**
 * A category and whatever sits under it, without the products.
 *
 * The collection route's loader uses this: it needs the real name before
 * rendering, and the sub-category links belong in the server's HTML so they
 * are followable rather than appearing only once the client query lands.
 */
export async function fetchCategoryWithChildren(
  slug: string,
): Promise<{ category: Category; children: Category[]; parent: Category | null } | null> {
  const [categoryResult, childrenResult] = await Promise.all([
    untypedDb
      .from("categories")
      .select("slug, name, image_key, sort_order, parent_slug")
      .eq("slug", slug)
      .maybeSingle(),
    untypedDb
      .from("categories")
      .select("slug, name, image_key, sort_order, parent_slug")
      .eq("parent_slug", slug)
      .order("sort_order"),
  ]);

  if (categoryResult.error) throw new Error(categoryResult.error.message);
  if (!categoryResult.data) return null;

  const category = toCategory(categoryResult.data as CategoryRow);

  // A sub-category's breadcrumb should pass through its parent rather than
  // jumping from Collections straight to Chokar Set.
  let parent: Category | null = null;
  if (category.parentSlug) {
    const { data } = await untypedDb
      .from("categories")
      .select("slug, name, image_key, sort_order, parent_slug")
      .eq("slug", category.parentSlug)
      .maybeSingle();
    if (data) parent = toCategory(data as CategoryRow);
  }

  return {
    category,
    children: ((childrenResult.data ?? []) as CategoryRow[]).map(toCategory),
    parent,
  };
}

export async function fetchCollection(slug: string): Promise<CollectionData> {
  const [snapshot, categoryResult, childrenResult] = await Promise.all([
    safeRateSnapshot(),
    untypedDb
      .from("categories")
      .select("slug, name, image_key, sort_order, parent_slug")
      .eq("slug", slug)
      .maybeSingle(),
    untypedDb
      .from("categories")
      .select("slug, name, image_key, sort_order, parent_slug")
      .eq("parent_slug", slug)
      .order("sort_order"),
  ]);

  if (categoryResult.error) throw new Error(categoryResult.error.message);
  if (!categoryResult.data) throw new Error(`No collection found for "${slug}".`);

  const category = toCategory(categoryResult.data as CategoryRow);
  const children = ((childrenResult.data ?? []) as CategoryRow[]).map(toCategory);

  /*
   * A parent shows everything underneath it.
   *
   * Products are filed against one category, and for Necklace Set that will
   * always be one of the four kinds — nothing is filed against the parent
   * itself. Asking only for category_slug = 'necklace-set' would return an
   * empty collection while four full ones sat inside it.
   */
  const slugs = [slug, ...children.map((c) => c.slug)];

  const productsResult = await productsTable(BASE_COLUMNS, { withSold: true })
    .in("category_slug", slugs)
    .order("created_at", { ascending: false });

  if (productsResult.error) throw new Error(productsResult.error.message);

  // A piece filed under Chokar Set should say so, not say "Necklace Set".
  const names = new Map([category, ...children].map((c) => [c.slug, c.name]));

  return {
    category,
    children,
    products: soldLast(
      (productsResult.data ?? []).map((row) => {
        const r = row as unknown as ProductRow;
        return mapProduct(r, names.get(r.category_slug) ?? category.name, snapshot);
      }),
    ),
  };
}

/**
 * Homepage product rails, from the same catalogue the collection pages use.
 * They were static fixtures before, which meant the homepage advertised pieces
 * that were not in the catalogue at all and could not be linked to.
 *
 * bridal  — the heaviest sets, price high to low, to anchor price perception.
 * everyday — the most accessible gold, price low to high, for the visitor the
 *            bridal rail just priced out.
 */
/** The two homepage rails, named so the loader and the sections can share it. */
export type HomeRails = { bridal: Product[]; everyday: Product[] };

export async function fetchHomeRails(): Promise<HomeRails> {
  const [snapshot, bridalResult, everydayResult] = await Promise.all([
    safeRateSnapshot(),
    untypedDb
      .from("products")
      .select(BASE_COLUMNS)
      .eq("category_slug", "bridal-sets")
      .order("price_pkr", { ascending: false })
      .limit(6),
    untypedDb
      .from("products")
      .select(BASE_COLUMNS)
      .neq("category_slug", "bridal-sets")
      .eq("metal", "gold")
      .order("price_pkr", { ascending: true })
      .limit(8),
  ]);

  if (bridalResult.error) throw new Error(bridalResult.error.message);
  if (everydayResult.error) throw new Error(everydayResult.error.message);

  // The SQL above orders by the stored price_pkr, which is only ever an
  // approximation of today's. Re-sort on the live figures so the rails really
  // are the heaviest sets and the most accessible gold.
  const bridal = (bridalResult.data ?? [])
    .map((r) => mapProduct(r as ProductRow, "Bridal Sets", snapshot))
    .sort((a, b) => (b.salePricePkr ?? b.pricePkr) - (a.salePricePkr ?? a.pricePkr));

  const everyday = (everydayResult.data ?? [])
    .map((r) => mapProduct(r as ProductRow, "Everyday Gold", snapshot))
    .sort((a, b) => (a.salePricePkr ?? a.pricePkr) - (b.salePricePkr ?? b.pricePkr));

  return { bridal, everyday };
}

/** Maps category slugs to display names, for queries that span categories. */
async function categoryNames(): Promise<Map<string, string>> {
  const { data, error } = await supabase.from("categories").select("slug, name");
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((c) => [c.slug, c.name]));
}

/**
 * The whole catalogue. Only 48 rows, so search filters this in memory rather
 * than issuing a query per keystroke — same reasoning as fetchCollection.
 */
export async function fetchAllProducts(): Promise<Product[]> {
  const [snapshot, names, productsResult] = await Promise.all([
    safeRateSnapshot(),
    categoryNames(),
    productsTable(BASE_COLUMNS, { withSold: true }).order("created_at", { ascending: false }),
  ]);

  if (productsResult.error) throw new Error(productsResult.error.message);

  return soldLast(
    (productsResult.data ?? []).map((row) => {
      const r = row as unknown as ProductRow;
      return mapProduct(r, names.get(r.category_slug) ?? r.category_slug, snapshot);
    }),
  );
}

/** Pieces flagged new, newest first, with any that have sold after the rest. */
export async function fetchNewArrivals(): Promise<Product[]> {
  const [snapshot, names, productsResult] = await Promise.all([
    safeRateSnapshot(),
    categoryNames(),
    productsTable(BASE_COLUMNS, { withSold: true })
      .eq("is_new", true)
      .order("created_at", { ascending: false }),
  ]);

  if (productsResult.error) throw new Error(productsResult.error.message);

  return soldLast(
    (productsResult.data ?? []).map((row) => {
      const r = row as unknown as ProductRow;
      return mapProduct(r, names.get(r.category_slug) ?? r.category_slug, snapshot);
    }),
  );
}

/**
 * Looks up pieces by SKU, in the order given. Returns [] for an empty list.
 *
 * `withSold` is for the saved list, where a piece that has gone should stay
 * and say so rather than vanish from under the person who saved it. The cart
 * leaves it off and must: it drops whatever this does not return, which is how
 * a piece that sells while it sits in somebody's order stops being orderable.
 */
export async function fetchProductsBySkus(
  skus: string[],
  { withSold = false }: { withSold?: boolean } = {},
): Promise<Product[]> {
  if (skus.length === 0) return [];

  const [snapshot, names, productsResult] = await Promise.all([
    safeRateSnapshot(),
    categoryNames(),
    productsTable(BASE_COLUMNS, { withSold }).in("sku", skus),
  ]);

  if (productsResult.error) throw new Error(productsResult.error.message);

  const found = (productsResult.data ?? []).map((row) => {
    const r = row as unknown as ProductRow;
    return mapProduct(r, names.get(r.category_slug) ?? r.category_slug, snapshot);
  });

  // Preserve the order the visitor saved them in.
  const bySku = new Map(found.map((p) => [p.sku, p]));
  return skus.map((sku) => bySku.get(sku)).filter((p): p is Product => Boolean(p));
}

/**
 * Simple relevance search over name, category and stones. Exact-ish name
 * matches rank first, so typing "jhumka" does not surface a locket because its
 * stone list happens to mention pearls.
 */
export function searchProducts(products: Product[], query: string): Product[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const scored = products
    .map((p) => {
      const name = p.name.toLowerCase();
      let score = 0;
      if (name.startsWith(q)) score = 100;
      else if (name.includes(q)) score = 80;
      else if (p.category.toLowerCase().includes(q)) score = 50;
      else if (p.karat.toLowerCase() === q || p.metal.toLowerCase() === q) score = 40;
      else if (p.stones.toLowerCase().includes(q)) score = 20;
      return { p, score };
    })
    .filter((s) => s.score > 0);

  scored.sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name));
  return scored.map((s) => s.p);
}

/**
 * The three parts of a listed price. Seeded so they sum to price_pkr exactly —
 * a customer with a calculator is the intended audience for this panel.
 */
export type PriceBreakdown = {
  metalValuePkr: number;
  makingChargesPkr: number;
  stoneValuePkr: number;
  /** The per-gram rate the metal value was struck at. */
  rateBasisPkrPerG: number;
};

export type ProductDetail = Product & {
  categorySlug: string;
  description: string;
  netWeightG: number;
  stoneWeightG?: number;
  /** Grams of polish per tola of net metal, priced at the gold rate. */
  polishGPerTola?: number;
  dimensions?: string;
  sizes: string[];
  /** Absent when the piece has no stored decomposition. */
  breakdown?: PriceBreakdown;
};

export type ProductPage = {
  product: ProductDetail;
  categoryName: string;
  related: Product[];
  /**
   * The date the rate this page's prices were struck at was published.
   *
   * Carried out of the loader rather than read from the clock in the component,
   * because the Product schema's priceValidUntil has to be identical in the
   * server's HTML and after hydration — the same reason SITE.origin exists.
   * Absent when the rate query failed and stored prices were used, in which
   * case the schema omits the field rather than guessing a date.
   */
  rateDate?: string | undefined;
};

/**
 * net_weight_g, making_charges_pkr and stone_value_pkr are here because prices
 * are rebuilt from them against the day's rate — see lib/pricing. Without them
 * a product card could only show the price the piece was last saved at.
 */
const BASE_COLUMNS =
  "id, sku, name, slug, category_slug, metal, karat, gross_weight_g, net_weight_g, stones, price_pkr, sale_price_pkr, discount_pkr, making_charges_pkr, stone_value_pkr, polish_g_per_tola, image_keys, is_new, created_at, sold_at";

const DETAIL_COLUMNS = `${BASE_COLUMNS}, description, stone_weight_g, dimensions, sizes, metal_value_pkr, rate_basis_pkr_per_g`;

/**
 * Fetches one product, or null when no piece has that slug.
 *
 * Null rather than a thrown error, because "we do not sell this" is an answer,
 * not a failure — and the two have to reach the browser as different status
 * codes. A withdrawn piece has to 404 so search engines drop the URL; a
 * database fault has to stay a 500 so they come back later. Real errors below
 * still throw.
 *
 * Falls back to the base columns if the detail columns are not in the database
 * yet: Postgrest rejects the whole select when a column is unknown, so without
 * this the page would break in the window between a deploy and its migration
 * being applied.
 */
async function selectProductRow(slug: string): Promise<ProductDetailRow | null> {
  // withSold: the link to a sold piece keeps working, and the page says it has
  // sold and offers something like it, rather than turning into a dead end.
  const full = await productsTable(DETAIL_COLUMNS, { withSold: true })
    .eq("slug", slug)
    .maybeSingle();

  if (!full.error) return (full.data as unknown as ProductDetailRow | null) ?? null;

  const base = await productsTable(BASE_COLUMNS, { withSold: true }).eq("slug", slug).maybeSingle();

  if (base.error) throw new Error(base.error.message);
  if (!base.data) return null;

  console.warn(
    "[catalogue] Product detail columns are missing — run the product_detail_and_gold_rates migration.",
  );
  return base.data as unknown as ProductDetailRow;
}

function mapDetail(
  row: ProductDetailRow,
  categoryName: string,
  snapshot?: RateSnapshot | undefined,
): ProductDetail {
  const base = mapProduct(row, categoryName, snapshot);
  const { live } = priceOf(row, snapshot);

  const parts = [row.metal_value_pkr, row.making_charges_pkr, row.stone_value_pkr];
  const hasBreakdown =
    parts.every((v) => typeof v === "number") && typeof row.rate_basis_pkr_per_g === "number";

  return {
    ...base,
    categorySlug: row.category_slug,
    description: row.description ?? "",
    // Net weight is what the metal is actually valued on; fall back to gross.
    netWeightG: Number(row.net_weight_g ?? row.gross_weight_g),
    sizes: row.sizes ?? [],
    // exactOptionalPropertyTypes: omit rather than set undefined.
    ...(row.stone_weight_g != null ? { stoneWeightG: Number(row.stone_weight_g) } : {}),
    ...(row.polish_g_per_tola != null ? { polishGPerTola: Number(row.polish_g_per_tola) } : {}),
    ...(row.dimensions ? { dimensions: row.dimensions } : {}),
    // The metal value and the rate it was struck at come from today's rate when
    // one is published, so the panel's arithmetic matches the price above it.
    // Making and stone value are stored figures and do not move.
    ...(hasBreakdown
      ? {
          breakdown: {
            metalValuePkr: live?.metalValuePkr ?? (row.metal_value_pkr as number),
            makingChargesPkr: row.making_charges_pkr as number,
            stoneValuePkr: row.stone_value_pkr as number,
            rateBasisPkrPerG: live?.ratePerGram ?? (row.rate_basis_pkr_per_g as number),
          },
        }
      : {}),
  };
}

/**
 * The shop's own words about one piece, and nothing else.
 *
 * The app's piece sheet wants the description and has no use for the rest of
 * a ProductDetail -- the category, the siblings and the price breakdown are a
 * page's worth of work for a panel that is shut until somebody opens it. The
 * list query cannot carry it either: description is not in BASE_COLUMNS, and
 * putting it there would make every grid on the website heavier.
 *
 * An empty string for a piece with nothing written about it, so the caller
 * has one thing to test rather than two. withSold, because the sheet opens on
 * a sold piece as readily as on any other.
 */
export async function fetchProductDescription(slug: string): Promise<string> {
  const { data, error } = await productsTable("description", { withSold: true })
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return ((data as { description?: string | null } | null)?.description ?? "").trim();
}

/**
 * One product plus its category name and four siblings for "You may also like".
 * The category and related queries need the product's category_slug, so this is
 * two waves rather than one.
 */
export async function fetchProductPage(slug: string): Promise<ProductPage | null> {
  const productRow = await selectProductRow(slug);
  if (!productRow) return null;

  const [snapshot, categoryResult, relatedResult] = await Promise.all([
    safeRateSnapshot(),
    supabase.from("categories").select("name").eq("slug", productRow.category_slug).maybeSingle(),
    untypedDb
      .from("products")
      .select(BASE_COLUMNS)
      .eq("category_slug", productRow.category_slug)
      .neq("slug", slug)
      .limit(4),
  ]);

  if (categoryResult.error) throw new Error(categoryResult.error.message);
  if (relatedResult.error) throw new Error(relatedResult.error.message);

  const categoryName = categoryResult.data?.name ?? productRow.category_slug;

  return {
    product: mapDetail(productRow, categoryName, snapshot),
    categoryName,
    related: (relatedResult.data ?? []).map((r) =>
      mapProduct(r as ProductRow, categoryName, snapshot),
    ),
    // exactOptionalPropertyTypes: omit rather than set undefined.
    ...(snapshot?.date ? { rateDate: snapshot.date } : {}),
  };
}

/** Short editorial line under the category banner. */
export const CATEGORY_BLURBS: Record<string, string> = {
  "bridal-sets":
    "Complete bridal suites in 22K gold. Every set is hallmarked, weighed in front of you, and priced against the day's rate.",
  "gold-bangles":
    "Karay and cuffs for daily wear and for keeping. Hand-finished in the workshop, from slim pairs to wide engraved bands.",
  rings:
    "Solitaires, bands and everyday rings in gold and certified diamond. Sizing adjusted in store at no charge.",
  earrings:
    "Jhumkay, chandbali and tops. Light enough for every day, detailed enough for the occasion.",
  "lockets-chains":
    "Ayat pendants, lockets and rope chains. A first gift, and often the one that gets worn the longest.",
  "silver-essentials":
    "925 sterling silver, properly stamped. Stacking rings, cuffs, anklets and studs at accessible prices.",
};
