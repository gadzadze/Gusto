"use client";

import { Check, PackageCheck, Printer, X, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Field } from "@/components/forms/field";
import { SuccessMark } from "@/components/ui/success-mark";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { OrderAction } from "@/lib/orders/transitions";
import {
  cancelOrderBySupplierAction,
  confirmOrderAction,
  deliverOrderAction,
  rejectOrderAction,
} from "../actions";

type Line = { itemId: string; name: string; orderedQty: string; unit: string };
type Mode = null | "confirm" | "reject" | "cancel";

/** Buttons exist only for actions valid in the current status; the server enforces it regardless. */
export function SupplierOrderActions({
  orderId,
  actions,
  lines,
  requestedDate,
  minDate,
  maxDate,
  onDone,
  hidePrint,
}: {
  orderId: string;
  actions: OrderAction[];
  lines: Line[];
  /** "YYYY-MM-DD" the buyer asked for, prefilled; null if none. */
  requestedDate: string | null;
  minDate: string;
  maxDate: string;
  /** Called after an action succeeded (the review side panel closes itself). */
  onDone?: () => void;
  /** The side panel has no use for a print button. */
  hidePrint?: boolean;
}) {
  const t = useTranslations("orders");
  const tc = useTranslations("common");
  const [mode, setMode] = useState<Mode>(null);
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(lines.map((l) => [l.itemId, l.orderedQty])),
  );
  const [text, setText] = useState("");
  const [deliveryDate, setDeliveryDate] = useState(requestedDate ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [flash, setFlash] = useState(false);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, flashOnSuccess = false) => {
    setError(null);
    setFlash(false);
    startTransition(async () => {
      const result = await fn();
      if (result.ok) {
        setFlash(flashOnSuccess);
        setMode(null);
        setText("");
        onDone?.();
        return;
      }
      setError(t(`errors.${(result.error ?? "unknown") as "unknown"}`));
    });
  };

  return (
    <div className="space-y-4 print:hidden">
      {error ? <FormAlert tone="error">{error}</FormAlert> : null}
      {flash ? (
        <p role="status" className="flex items-center gap-3 font-semibold text-[var(--status-green-fg)]">
          <SuccessMark />
          {t("actions.confirmedFlash")}
        </p>
      ) : null}

      {mode === "confirm" ? (
        <div className="animate-rise-in space-y-4 glass p-4">
          <p className="font-semibold">{t("actions.confirmTitle")}</p>
          <p className="text-sm text-muted-foreground">{t("actions.confirmHint")}</p>
          <p aria-hidden className="-mb-2 flex justify-end text-xs text-muted-foreground">
            <span className="w-28 text-right">{t("actions.confirmQty")}</span>
            <span className="w-[3.75rem]" />
          </p>
          <ul className="space-y-2">
            {lines.map((l) => (
              <li key={l.itemId} className="flex items-center gap-3">
                <Label htmlFor={`qty-${l.itemId}`} className="min-w-0 flex-1 font-normal">
                  {l.name}
                  <span className="block text-xs text-muted-foreground">{t("detail.ordered", { qty: `${l.orderedQty} ${l.unit}` })}</span>
                </Label>
                <Input
                  id={`qty-${l.itemId}`}
                  aria-label={`${l.name}: ${t("actions.confirmQty")}`}
                  inputMode="decimal"
                  className="w-28 text-right tabular-nums"
                  value={quantities[l.itemId]}
                  onChange={(e) => setQuantities({ ...quantities, [l.itemId]: e.target.value })}
                />
                <span className="w-12 text-sm text-muted-foreground">{l.unit}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-2">
            <Field id="confirm-date" label={t("actions.deliveryDate")} hint={requestedDate ? t("actions.deliveryDateRequested") : t("actions.deliveryDateNone")}><Input id="confirm-date" type="date" className="max-w-56" min={minDate} max={maxDate} value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} /></Field>
          </div>
          <div className="space-y-2">
            <Field id="confirm-note" label={t("actions.noteOptional")}><Textarea id="confirm-note" rows={2} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          </div>
          <div className="flex gap-2">
            <Button
              loading={pending}
              loadingLabel={tc("working")}
              onClick={() =>
                run(() =>
                  confirmOrderAction(orderId, {
                    lines: lines.map((l) => ({ itemId: l.itemId, qty: quantities[l.itemId] })),
                    note: text || undefined,
                    deliveryDate: deliveryDate || undefined,
                  }),
                  true,
                )
              }
            >
              <Check />
              {t("actions.submitConfirm")}
            </Button>
            <Button variant="ghost" onClick={() => setMode(null)}>{t("actions.back")}</Button>
          </div>
        </div>
      ) : null}

      {mode === "reject" || mode === "cancel" ? (
        <div className="animate-rise-in space-y-3 glass p-4">
          <Field id="reason" label={mode === "reject" ? t("actions.rejectReason") : t("actions.cancelReason")}><Textarea id="reason" rows={2} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <div className="flex gap-2">
            <Button
              variant="outline"
              loading={pending}
              loadingLabel={tc("working")}
              onClick={() =>
                run(() => (mode === "reject" ? rejectOrderAction(orderId, text) : cancelOrderBySupplierAction(orderId, text)))
              }
            >
              <XCircle />
              {mode === "reject" ? t("actions.reject") : t("actions.supplierCancel")}
            </Button>
            <Button variant="ghost" onClick={() => setMode(null)}>{t("actions.back")}</Button>
          </div>
        </div>
      ) : null}

      {mode === null ? (
        <div className="flex flex-wrap gap-2">
          {actions.includes("confirm") ? (
            <Button onClick={() => setMode("confirm")}>
              <Check />
              {t("actions.confirm")}
            </Button>
          ) : null}
          {actions.includes("deliver") ? (
            <Button loading={pending} loadingLabel={tc("working")} onClick={() => run(() => deliverOrderAction(orderId))}>
              <PackageCheck />
              {t("actions.deliver")}
            </Button>
          ) : null}
          {actions.includes("reject") ? (
            <Button variant="outline" onClick={() => setMode("reject")}>
              <X />
              {t("actions.reject")}
            </Button>
          ) : null}
          {actions.includes("supplier_cancel") ? (
            <Button variant="outline" onClick={() => setMode("cancel")}>
              <XCircle />
              {t("actions.supplierCancel")}
            </Button>
          ) : null}
          {hidePrint ? null : (
            <Button variant="ghost" onClick={() => window.print()}>
              <Printer />
              {t("detail.print")}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
