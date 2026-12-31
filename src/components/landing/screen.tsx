"use client";

import Image from "next/image";
import { useLocale } from "next-intl";

const SIZES = {
  desktop: [1720, 1540],
  phone: [780, 1580],
  dashboard: [2560, 1672],
  order: [780, 1280],
  verified: [1224, 496],
} as const;

/** A real 202 screen with made-up data, in the page's language (`public/landing/<locale>/<name>.webp`). */
export function Screen({ name, size, alt, eager = false, className }: { name: string; size: keyof typeof SIZES; alt: string; eager?: boolean; className?: string }) {
  const locale = useLocale();
  const [width, height] = SIZES[size];
  return (
    <Image
      src={`/landing/${locale === "en" ? "en" : "ka"}/${name}.webp`}
      alt={alt}
      width={width}
      height={height}
      loading={eager ? "eager" : "lazy"}
      unoptimized
      className={className}
    />
  );
}
