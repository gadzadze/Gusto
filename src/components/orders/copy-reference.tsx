"use client";

import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

/** The order number as a button: tap to copy it (it is the thing people paste into WhatsApp or say on the phone). */
export function CopyReference({ reference }: { reference: string }) {
  const t = useTranslations("orders.detail");
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(reference);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Clipboard refused (no permission): the number is still selectable text.
        }
      }}
      aria-label={t("copyNumber", { number: reference })}
      className="-mx-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-xl font-semibold tabular-nums hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-brand"
    >
      <h1 className="text-xl font-semibold tabular-nums">{reference}</h1>
      {copied ? <Check aria-hidden className="size-4 text-[var(--status-green-fg)]" /> : <Copy aria-hidden className="size-4 text-muted-foreground" />}
      <span role="status" className="sr-only">{copied ? t("copied") : ""}</span>
    </button>
  );
}
