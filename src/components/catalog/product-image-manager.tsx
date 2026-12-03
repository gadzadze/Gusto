"use client";

import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { ProductImage } from "@/components/catalog/product-image";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { shrinkPhotoFile } from "@/lib/catalog/prepare-photo";
import { cn } from "@/lib/utils";
import {
  removeProductImageAction,
  uploadProductImageAction,
  type ImageUploadError,
} from "@/app/supplier/products/actions";

export function ProductImageManager({
  productId,
  name,
  imagePath,
  disabled,
}: {
  productId: string;
  name: string;
  imagePath: string | null;
  disabled?: boolean;
}) {
  const t = useTranslations("products");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // The photo being uploaded, shown at once over the old one so the tap answers immediately. It stays until the
  // stored photo has loaded (`waitingFor`), so there is no blank moment between the two.
  const [preview, setPreview] = useState<string | null>(null);
  const [waitingFor, setWaitingFor] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  // Never keep the preview forever if the stored photo is slow to arrive.
  useEffect(() => {
    if (!waitingFor) return;
    const timer = setTimeout(() => {
      setPreview(null);
      setWaitingFor(null);
    }, 8000);
    return () => clearTimeout(timer);
  }, [waitingFor]);

  const imageErrorText = (code: ImageUploadError | "invalid" | "unknown") => {
    if (code === "empty" || code === "too_large" || code === "unsupported" || code === "upload_failed") {
      return t(`imageErrors.${code}`);
    }
    if (code === "suspended" || code === "category_unavailable" || code === "sku_taken" || code === "invalid" || (code as string) === "rate_limited") {
      return t(`errors.${code as "invalid"}`);
    }
    return t("errors.unknown");
  };

  // Choosing a photo uploads it straight away: one tap, no separate "upload" step.
  const upload = (file: File) => {
    setError(null);
    setPreview(URL.createObjectURL(file));
    startTransition(async () => {
      const formData = new FormData();
      formData.set("image", await shrinkPhotoFile(file));
      const result = await uploadProductImageAction(productId, formData);
      if (result.ok) {
        setWaitingFor(result.imagePath);
      } else {
        setError(imageErrorText(result.error));
        setPreview(null);
      }
    });
  };

  const remove = () => {
    setError(null);
    startTransition(async () => {
      const result = await removeProductImageAction(productId);
      if (!result.ok) setError(imageErrorText(result.error));
    });
  };

  return (
    <div className="space-y-3">
      {error ? <FormAlert tone="error">{error}</FormAlert> : null}
      <div className="flex items-center gap-4">
        <div className="relative size-28 shrink-0">
          <ProductImage
            path={imagePath}
            alt={name}
            size={112}
            onLoad={(loaded) => {
              if (loaded === waitingFor) {
                setPreview(null);
                setWaitingFor(null);
              }
            }}
          />
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local blob preview, not a stored image
            <img src={preview} alt="" className={cn("absolute inset-0 size-28 rounded-md bg-muted object-cover", pending && "opacity-60")} />
          ) : null}
          {pending && preview ? (
            <span className="absolute inset-0 grid place-items-center" aria-hidden>
              <Loader2 className="size-6 animate-spin text-foreground motion-reduce:animate-none" />
            </span>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <label
            aria-disabled={disabled || pending}
            className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer aria-disabled:pointer-events-none aria-disabled:opacity-50")}
          >
            <ImagePlus aria-hidden />
            {pending ? t("form.uploading") : imagePath ? t("form.replaceImage") : t("form.chooseImage")}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={disabled || pending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) upload(file);
              }}
            />
          </label>
          {imagePath && !preview ? (
            <Button type="button" variant="ghost" size="sm" disabled={disabled || pending} onClick={remove}>
              <Trash2 />
              {t("form.removeImage")}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
