import { useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ChevronRight,
  FolderTree,
  Image as ImageIcon,
  Loader2,
  PackageX,
  Rows3,
} from "lucide-react";

import {
  Banner,
  Card,
  ConfirmButton,
  FieldError,
  Flash,
  FormSection,
  PageHeading,
  SaveBar,
  Select,
  StatCard,
  StatRow,
  fieldHint,
  useFlash,
  useFormInPlaceOfList,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

import {
  blankCategoryForm,
  categoryFormSchema,
  categoryToForm,
  countProductsByCategory,
  deleteCategory,
  fetchAdminCategories,
  saveCategory,
  uploadCategoryImage,
  type AdminCategory,
  type CategoryFormValues,
} from "@/lib/admin";
import { imageFor } from "@/lib/catalogue";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/categories")({
  component: CategoriesScreen,
});

type Editing = { mode: "new" } | { mode: "edit"; row: AdminCategory };

function CategoriesScreen() {
  const [editing, setEditing] = useState<Editing | null>(null);
  const queryClient = useQueryClient();
  const { message, flash } = useFlash();
  useFormInPlaceOfList(editing !== null);

  const categories = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: fetchAdminCategories,
  });

  const counts = useQuery({
    queryKey: ["admin", "product-counts"],
    queryFn: countProductsByCategory,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin", "categories"] });
    void queryClient.invalidateQueries({ queryKey: ["admin", "product-counts"] });
    // The storefront reads categories under its own key.
    void queryClient.invalidateQueries({ queryKey: ["categories"] });
  };

  const remove = useMutation({
    mutationFn: deleteCategory,
    onSuccess: (_result, slug) => {
      setEditing(null);
      flash(`Deleted /collections/${slug}.`);
      invalidate();
    },
  });

  const all = useMemo(() => categories.data ?? [], [categories.data]);
  const tops = all.filter((c) => !c.parent_slug).sort((a, b) => a.sort_order - b.sort_order);
  const childrenOf = (slug: string) =>
    all.filter((c) => c.parent_slug === slug).sort((a, b) => a.sort_order - b.sort_order);

  if (editing) {
    return (
      <CategoryForm
        editing={editing}
        categories={all}
        count={editing.mode === "edit" ? (counts.data?.[editing.row.slug] ?? 0) : 0}
        remove={remove}
        onDone={(note) => {
          invalidate();
          setEditing(null);
          flash(note);
        }}
        onCancel={() => {
          remove.reset();
          setEditing(null);
        }}
      />
    );
  }

  return (
    <>
      <PageHeading title="Categories">
        <Button onClick={() => setEditing({ mode: "new" })}>Add category</Button>
      </PageHeading>

      <StatRow>
        <StatCard label="Categories" value={tops.length} tone="product" icon={FolderTree} />
        <StatCard
          label="Subcategories"
          value={all.length - tops.length}
          tone="contact"
          icon={Rows3}
        />
        <StatCard
          label="Unfiled"
          value={counts.data?.["unfiled"] ?? 0}
          tone={counts.data?.["unfiled"] ? "bridal" : "settled"}
          icon={PackageX}
        />
      </StatRow>

      <Flash message={message} />
      {categories.error ? (
        <Banner tone="error">{(categories.error as Error).message}</Banner>
      ) : null}

      {categories.isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-[14px]" />
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-ink/8">
            {tops
              .flatMap((top) => [top, ...childrenOf(top.slug)])
              .map((row) => (
                <li key={row.slug}>
                  <CategoryRow
                    row={row}
                    count={counts.data?.[row.slug] ?? 0}
                    onEdit={() => setEditing({ mode: "edit", row })}
                  />
                </li>
              ))}
          </ul>
        </Card>
      )}
    </>
  );
}

/**
 * One category, and the whole line opens it.
 *
 * Every line used to carry an Edit and a Delete, which on seventeen of them
 * was thirty-four buttons to look past -- and Delete is refused on all but the
 * empty ones. It is at the foot of the category's own form now, where there is
 * room to say why it cannot be pressed.
 */
function CategoryRow({
  row,
  count,
  onEdit,
}: {
  row: AdminCategory;
  count: number;
  onEdit: () => void;
}) {
  const nested = Boolean(row.parent_slug);

  return (
    <button
      type="button"
      onClick={onEdit}
      className={cn(
        "flex w-full items-center gap-3 py-2.5 pr-4 text-left transition-colors hover:bg-champagne/20",
        nested ? "pl-11 sm:pl-14" : "pl-4",
      )}
    >
      <img
        src={imageFor(row.image_key)}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className={cn("shrink-0 rounded-[8px] object-cover", nested ? "h-10 w-10" : "h-12 w-12")}
      />
      <span className="min-w-0 flex-1">
        <span className={cn("block text-ink", nested ? "text-sm font-medium" : "font-semibold")}>
          {row.name}
        </span>
        <span className="hidden truncate text-[13px] text-warmgrey sm:block">
          /collections/{row.slug}
        </span>
      </span>
      <span className="nums shrink-0 text-[13px] text-warmgrey">
        {count} {count === 1 ? "piece" : "pieces"}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-warmgrey" aria-hidden="true" />
    </button>
  );
}

function CategoryForm({
  editing,
  categories,
  count,
  remove,
  onDone,
  onCancel,
}: {
  editing: Editing;
  categories: AdminCategory[];
  /** How many pieces are filed under it. */
  count: number;
  remove: UseMutationResult<void, Error, string>;
  /** Takes the message the list should show once this form has closed. */
  onDone: (note: string) => void;
  onCancel: () => void;
}) {
  const row = editing.mode === "edit" ? editing.row : null;
  const [failure, setFailure] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: row ? categoryToForm(row) : blankCategoryForm(),
  });

  const imageKey = watch("imageKey");
  const name = watch("name");

  /*
   * Only a top-level category can be a parent, and a category cannot parent
   * itself. The database refuses a third level; this stops it being offered.
   */
  const parentOptions = categories.filter((c) => !c.parent_slug && c.slug !== row?.slug);

  // Editing a category that already has children must not push it under another.
  const childCount = row ? categories.filter((c) => c.parent_slug === row.slug).length : 0;
  const hasChildren = childCount > 0;

  async function onPickImage(file: File | undefined) {
    if (!file) return;
    setFailure(null);
    setUploading(true);
    try {
      const path = await uploadCategoryImage(file, watch("slug") || name || "category");
      setValue("imageKey", path, { shouldValidate: true });
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Could not upload that image.");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(values: CategoryFormValues) {
    setFailure(null);
    try {
      await saveCategory(values, row?.slug);
      onDone(row ? `Saved “${values.name}”.` : `“${values.name}” is in the Collections menu now.`);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Could not save.");
    }
  }

  return (
    <>
      <PageHeading
        title={row ? row.name : "New category"}
        hint={row ? `/collections/${row.slug}` : undefined}
      >
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </PageHeading>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormSection title="Details">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <Label htmlFor="cat-name">Name</Label>
              <Input
                id="cat-name"
                className="mt-1.5"
                {...register("name")}
                onChange={(e) => {
                  register("name").onChange(e);
                  // Only ever fills a blank slug on a new category, and never
                  // touches an existing one — see the note on the field below.
                  if (!row && !watch("slug")) {
                    setValue(
                      "slug",
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-+|-+$/g, ""),
                    );
                  }
                }}
              />
              <FieldError message={errors.name?.message} />
            </div>

            <div>
              <Label htmlFor="cat-slug">Web address</Label>
              <Input id="cat-slug" className="mt-1.5" disabled={!!row} {...register("slug")} />
              <p className={fieldHint}>
                {row ? "Fixed once created." : "Small letters, numbers and hyphens."}
              </p>
              <FieldError message={errors.slug?.message} />
            </div>

            <div>
              <Label htmlFor="cat-parent">Sits under</Label>
              <Select
                id="cat-parent"
                className="mt-1.5"
                disabled={hasChildren}
                {...register("parentSlug")}
              >
                <option value="">Nothing, it stands on its own</option>
                {parentOptions.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </Select>
              {hasChildren ? (
                <p className={fieldHint}>It has others under it, so it stays at the top.</p>
              ) : null}
              <FieldError message={errors.parentSlug?.message} />
            </div>

            <div>
              <Label htmlFor="cat-order">Order</Label>
              <Input
                id="cat-order"
                type="number"
                inputMode="numeric"
                className="nums mt-1.5"
                {...register("sortOrder")}
              />
              <p className={fieldHint}>Lowest first.</p>
              <FieldError message={errors.sortOrder?.message} />
            </div>
          </div>
        </FormSection>

        <FormSection title="Photograph">
          <div className="flex flex-wrap items-center gap-5">
            <img
              src={imageFor(imageKey)}
              alt=""
              aria-hidden="true"
              className="h-32 w-24 rounded-[10px] object-cover"
            />
            <div>
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="hidden"
                onChange={(e) => void onPickImage(e.target.files?.[0])}
              />
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() => fileInput.current?.click()}
              >
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ImageIcon className="h-4 w-4" aria-hidden="true" />
                )}
                {uploading ? "Uploading…" : "Choose a photograph"}
              </Button>
              <p className={fieldHint}>Taller than it is wide suits it best.</p>
              <FieldError message={errors.imageKey?.message} />
            </div>
          </div>
        </FormSection>

        {row ? (
          <FormSection title="Delete this category">
            {remove.error ? <Banner tone="error">{remove.error.message}</Banner> : null}
            <div className="flex flex-wrap items-center gap-3">
              <ConfirmButton
                busy={remove.isPending}
                disabled={count > 0}
                /* What the ones under it do is the part nobody expects, so it
                   is the question rather than a footnote inside one. */
                question={
                  hasChildren
                    ? `Delete it? The ${childCount} under it will stand on their own.`
                    : "Delete for good?"
                }
                onConfirm={() => remove.mutate(row.slug)}
              />
              {/* The database would refuse it anyway. Said before it is tried. */}
              {count > 0 ? (
                <p className="text-sm text-warmgrey">
                  {count} {count === 1 ? "piece is" : "pieces are"} filed here. Move{" "}
                  {count === 1 ? "it" : "them"} first.
                </p>
              ) : null}
            </div>
          </FormSection>
        ) : null}

        <SaveBar failure={failure}>
          <Button
            type="submit"
            disabled={isSubmitting || uploading}
            className="flex-1 sm:flex-none"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {row ? "Save changes" : "Create category"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </SaveBar>
      </form>
    </>
  );
}
