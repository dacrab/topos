"use client";

import { Upload, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { createListing, deleteListing, updateListing } from "@/app/(dashboard)/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Dropdown } from "@/components/ui/dropdown";
import { Field, Label } from "@/components/ui/form";
import { AMENITIES, PROPERTY_TYPES } from "@/lib/config";
import { uploadFile, validateImage } from "@/lib/upload";
import type { ActionResult, ListingAddress, ListingFeatures } from "@/lib/validation";

/** An image the form keeps: either already stored or a freshly picked file. */
type FormImage = { url: string; file?: File };

type FormSeed = {
  title: string | undefined;
  description: string;
  price: number | undefined;
  status: string;
  propertyType: string;
  listingType: string;
  beds: number | undefined;
  baths: number | undefined;
  sqft: number | undefined;
  yearBuilt: number | undefined;
  street: string;
  city: string;
  area: string;
  postalCode: string;
  amenities: string[];
};

type FormBodyProps = {
  t: ReturnType<typeof useTranslations<"Listings">>;
  tc: ReturnType<typeof useTranslations<"Common">>;
  seed: FormSeed;
  deleteTarget: { id: string; title: string } | undefined;
  error: string | null;
  images: FormImage[];
  isPending: boolean;
  formRef: React.RefObject<HTMLFormElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onAddImages: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: (url: string) => void;
  onCancel: () => void;
  onSubmit: (formData: FormData) => Promise<void>;
  onDelete: (formData: FormData) => Promise<ActionResult>;
};

/**
 * The dialog form itself. Kept separate from the dialog shell so neither
 * component carries the other's branching.
 */

function ListingMediaColumn({
  t,
  images,
  seed,
  isPending,
  inputRef,
  onAddImages,
  onRemoveImage,
}: {
  t: ReturnType<typeof useTranslations<"Listings">>;
  images: FormImage[];
  seed: FormSeed;
  isPending: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onAddImages: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: (url: string) => void;
}) {
  return (
    <div className="space-y-7">
      <div className="space-y-4">
        <h3 className={SECTION_TITLE}>{t("images")}</h3>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={onAddImages}
          className="hidden"
        />
        <Button
          type="button"
          variant="ghost"
          disabled={isPending}
          onClick={() => inputRef.current?.click()}
          className="flex h-auto w-full flex-col gap-2 border border-dashed border-border py-8 text-muted-foreground transition-colors hover:border-foreground hover:bg-transparent hover:text-foreground"
        >
          <Upload className="h-5 w-5" />
          <span className="text-xs font-medium">{t("selectImages")}</span>
          <span className="micro-caps text-muted-foreground">{t("imageHint")}</span>
        </Button>
        {images.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {images.map(({ url }) => (
              <div key={url} className="group relative aspect-square">
                <Image
                  src={url}
                  alt="Listing"
                  fill
                  className="border border-border object-cover"
                  unoptimized
                />
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  aria-label={t("removeImage")}
                  onClick={() => onRemoveImage(url)}
                  className="absolute right-1 top-1 h-6 w-6 opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4">
        <h3 className={SECTION_TITLE}>{t("amenities")}</h3>
        <div className="grid grid-cols-2 gap-2">
          {AMENITIES.map((a) => (
            <label
              key={a}
              className="flex cursor-pointer items-center gap-2 border border-border px-3 py-2 text-sm transition-colors hover:bg-muted/40"
            >
              <input
                type="checkbox"
                name={a}
                defaultChecked={seed.amenities.includes(a)}
                className="h-3.5 w-3.5 border-input accent-[var(--accent)]"
              />
              <span>{t(`amenity${a.charAt(0).toUpperCase()}${a.slice(1)}`)}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Flattens an optional listing into the defaults the form fields expect. */
function formSeed(listing: ListingSeed | undefined): FormSeed {
  const features = listing?.features ?? {};
  const address = listing?.address ?? {};
  return {
    title: listing?.title,
    description: listing?.description ?? "",
    price: listing?.price,
    status: listing?.status || "DRAFT",
    propertyType: features.propertyType || "apartment",
    listingType: features.listingType || "sale",
    beds: features.beds ?? undefined,
    baths: features.baths ?? undefined,
    sqft: features.sqft ?? undefined,
    yearBuilt: features.yearBuilt ?? undefined,
    street: address.street ?? "",
    city: address.city ?? "",
    area: address.area ?? "",
    postalCode: address.postalCode ?? "",
    amenities: features.amenities ?? [],
  };
}

function ListingFormBody({
  t,
  tc,
  seed,
  deleteTarget,
  error,
  images,
  isPending,
  formRef,
  inputRef,
  onAddImages,
  onRemoveImage,
  onCancel,
  onSubmit,
  onDelete,
}: FormBodyProps) {
  return (
    <form ref={formRef} action={onSubmit}>
      <div className="space-y-6 px-6 py-6">
        {error && (
          <div className="border-l-2 border-destructive bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <div className="space-y-7">
            <div className="space-y-4">
              <h3 className={SECTION_TITLE}>{t("basicInfo")}</h3>
              <Field
                label={t("title")}
                name="title"
                required
                defaultValue={seed.title}
                placeholder={t("titlePlaceholder")}
              />
              <Field
                label={t("description")}
                name="description"
                type="textarea"
                rows={3}
                defaultValue={seed.description}
                placeholder={t("descriptionPlaceholder")}
              />
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="propertyType">{t("propertyType")}</Label>
                  <Dropdown
                    name="propertyType"
                    defaultValue={seed.propertyType}
                    options={PROPERTY_TYPES.map((type) => ({
                      value: type,
                      label: t(`propertyType${type.charAt(0).toUpperCase()}${type.slice(1)}`),
                    }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="listingType">{t("listingType")}</Label>
                  <Dropdown
                    name="listingType"
                    defaultValue={seed.listingType}
                    options={[
                      { value: "sale", label: t("forSale") },
                      { value: "rent", label: t("forRent") },
                    ]}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label={t("price")}
                  name="price"
                  type="number"
                  required
                  min="0"
                  step="1000"
                  defaultValue={seed.price}
                  placeholder={t("pricePlaceholder")}
                />
                <div className="space-y-2">
                  <Label htmlFor="status">{t("status")}</Label>
                  <Dropdown
                    name="status"
                    defaultValue={seed.status}
                    options={[
                      { value: "DRAFT", label: t("draft") },
                      { value: "PUBLISHED", label: t("published") },
                      { value: "ARCHIVED", label: t("archived") },
                    ]}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className={SECTION_TITLE}>{t("propertyDetails")}</h3>
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label={t("beds")}
                  name="beds"
                  type="number"
                  min="0"
                  defaultValue={seed.beds}
                  placeholder="0"
                />
                <Field
                  label={t("baths")}
                  name="baths"
                  type="number"
                  min="0"
                  defaultValue={seed.baths}
                  placeholder="0"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label={t("size")}
                  name="sqft"
                  type="number"
                  min="0"
                  defaultValue={seed.sqft}
                  placeholder="m²"
                />
                <Field
                  label={t("yearBuilt")}
                  name="yearBuilt"
                  type="number"
                  min="1800"
                  max={new Date().getFullYear()}
                  defaultValue={seed.yearBuilt}
                  placeholder="2024"
                />
              </div>
            </div>

            <div className="space-y-4">
              <h3 className={SECTION_TITLE}>{t("location")}</h3>
              <Field
                label={t("streetAddress")}
                name="street"
                defaultValue={seed.street}
                placeholder={t("streetPlaceholder")}
              />
              <div className="grid grid-cols-3 gap-3">
                <Field
                  label={t("city")}
                  name="city"
                  defaultValue={seed.city}
                  placeholder={t("cityPlaceholder")}
                />
                <Field
                  label={t("area")}
                  name="area"
                  defaultValue={seed.area}
                  placeholder={t("areaPlaceholder")}
                />
                <Field
                  label={t("postalCode")}
                  name="postalCode"
                  defaultValue={seed.postalCode}
                  placeholder={t("postalCodePlaceholder")}
                />
              </div>
            </div>
          </div>

          <ListingMediaColumn
            t={t}
            images={images}
            seed={seed}
            isPending={isPending}
            inputRef={inputRef}
            onAddImages={onAddImages}
            onRemoveImage={onRemoveImage}
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/20 px-6 py-4">
        {deleteTarget && (
          <span className="mr-auto">
            <ConfirmDelete
              id={deleteTarget.id}
              fieldName="listingId"
              label={deleteTarget.title}
              onDelete={onDelete}
            />
          </span>
        )}
        <Button type="button" variant="outline" onClick={onCancel} disabled={isPending}>
          {t("cancel")}
        </Button>
        <Button type="submit" variant="default" disabled={isPending}>
          {isPending ? t("creating") : tc("save")}
        </Button>
      </div>
    </form>
  );
}

const SECTION_TITLE = "border-b border-border pb-2 meta-caps text-muted-foreground";

type ListingSeed = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  status: string;
  images: string[];
  features: Partial<ListingFeatures>;
  address: Partial<ListingAddress>;
};

export function NewListingDialog({ listing }: { listing?: ListingSeed }) {
  const t = useTranslations("Listings");
  const tc = useTranslations("Common");
  const router = useRouter();
  const editing = listing !== undefined;

  const seed = formSeed(listing);
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [images, setImages] = useState<FormImage[]>(() =>
    (listing?.images ?? []).map((url) => ({ url })),
  );
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const addImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const valid = files.filter((f) => {
      const error = validateImage(f);
      if (error) {
        toast.error(`${f.name}: ${tc(error)}`);
        return false;
      }
      return true;
    });
    setImages((p) => [...p, ...valid.map((file) => ({ url: URL.createObjectURL(file), file }))]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const removeImage = (url: string) => {
    setImages((p) => {
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      return p.filter((i) => i.url !== url);
    });
  };

  function cleanup() {
    for (const img of images) if (img.url.startsWith("blob:")) URL.revokeObjectURL(img.url);
    setImages((listing?.images ?? []).map((url) => ({ url })));
    formRef.current?.reset();
  }

  function handleCancel() {
    cleanup();
    setOpen(false);
  }

  function handleSuccess(message: string) {
    setOpen(false);
    cleanup();
    toast.success(message);
    router.refresh();
  }

  async function handleSubmit(formData: FormData) {
    setError(null);
    const amenities = AMENITIES.filter((a) => formData.get(a) === "on");
    for (const a of AMENITIES) formData.delete(a);
    formData.set("amenities", JSON.stringify(amenities));

    startTransition(async () => {
      try {
        // Existing images keep their URL; only newly picked files upload.
        const imageUrls = await Promise.all(
          images.map((img) => (img.file ? uploadFile(img.file, "listing") : img.url)),
        );
        formData.set("images", JSON.stringify(imageUrls));
        if (listing) formData.set("listingId", listing.id);

        const result = listing ? await updateListing(formData) : await createListing(formData);
        if (result.success) {
          handleSuccess(result.message);
        } else {
          setError(result.message);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : t("createFailed"));
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) cleanup();
        setOpen(next);
      }}
    >
      <DialogTrigger className={editing ? "btn-outline btn-sm" : "btn-primary btn-sm"}>
        {editing ? tc("edit") : tc("newListing")}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[900px]" bodyClassName="p-0">
        <div className="border-b-2 border-foreground/85 px-6 py-5">
          <p className="meta-caps text-accent">01 / {tc("listings")}</p>
          <DialogTitle className="mt-2 card-title">
            {editing ? t("editListing") : t("createListing")}
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">
            {t("createListingDesc")}
          </DialogDescription>
        </div>

        <ListingFormBody
          t={t}
          tc={tc}
          seed={seed}
          deleteTarget={listing ? { id: listing.id, title: listing.title } : undefined}
          error={error}
          images={images}
          isPending={isPending}
          formRef={formRef}
          inputRef={inputRef}
          onAddImages={addImages}
          onRemoveImage={removeImage}
          onCancel={handleCancel}
          onSubmit={handleSubmit}
          onDelete={deleteListing}
        />
      </DialogContent>
    </Dialog>
  );
}
