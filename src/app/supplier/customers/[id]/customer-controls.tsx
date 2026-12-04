"use client";

import { Ban, Link2, Link2Off, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { InvitePanel } from "@/components/customers/invite-panel";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Field } from "@/components/forms/field";
import { Select } from "@/components/ui/select";
import type { CustomerStatus } from "@/server/db/schema";
import {
  regenerateInviteAction,
  revokeInvitesAction,
  setCustomerBlockedAction,
  setCustomerPriceListAction,
  type InviteLinks,
} from "../actions";

type Props = {
  customerId: string;
  status: CustomerStatus;
  priceListId: string | null;
  priceLists: { id: string; name: string }[];
  hasOpenInvite: boolean;
  canInvite: boolean;
  readOnly: boolean;
};

export function CustomerControls(props: Props) {
  const t = useTranslations("customers");
  const tc = useTranslations("common");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [links, setLinks] = useState<InviteLinks | null>(null);
  const [priceListId, setPriceListId] = useState(props.priceListId ?? "");

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, success?: string) => {
    setMessage(null);
    startTransition(async () => {
      const result = await fn();
      if (result.ok) {
        if (success) setMessage({ tone: "success", text: success });
        return;
      }
      setMessage({ tone: "error", text: t(`errors.${result.error as "unknown"}`) });
    });
  };

  return (
    <div className="space-y-6">
      {message ? <FormAlert tone={message.tone}>{message.text}</FormAlert> : null}
      {links ? <InvitePanel links={links} /> : null}

      <section className="max-w-md">
        <div className="flex items-start gap-2">
          <Field id="priceList" label={t("detail.priceList")} className="min-w-0 flex-1">
            <Select id="priceList" value={priceListId} disabled={props.readOnly} onChange={(e) => setPriceListId(e.target.value)}>
              <option value="">{t("basePrices")}</option>
              {props.priceLists.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </Select>
          </Field>
          <Button
            className="h-[3.25rem]"
            variant="outline"
            disabled={pending || props.readOnly || priceListId === (props.priceListId ?? "")}
            onClick={() => run(() => setCustomerPriceListAction(props.customerId, priceListId), tc("saved"))}
          >
            {t("detail.savePriceList")}
          </Button>
        </div>
      </section>

      {props.status === "invited" && !props.readOnly ? (
        <section className="flex flex-wrap gap-2">
          {props.canInvite ? (
            <Button
              disabled={pending}
              onClick={() => {
                setMessage(null);
                startTransition(async () => {
                  const result = await regenerateInviteAction(props.customerId);
                  if (result.ok) setLinks(result.links);
                  else setMessage({ tone: "error", text: t(`errors.${result.error}`) });
                });
              }}
            >
              <Link2 />
              {t("detail.newLink")}
            </Button>
          ) : null}
          {props.hasOpenInvite ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => run(() => revokeInvitesAction(props.customerId), t("detail.revoked"))}
            >
              <Link2Off />
              {t("detail.revoke")}
            </Button>
          ) : null}
        </section>
      ) : null}

    </div>
  );
}

/**
 * Block or unblock, kept apart from the everyday controls: the customer page puts it last, since it is rare and
 * cuts the customer off from the catalog.
 */
export function CustomerBlock({ customerId, status }: { customerId: string; status: CustomerStatus }) {
  const t = useTranslations("customers");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (blocked: boolean) => {
    setError(null);
    startTransition(async () => {
      const result = await setCustomerBlockedAction(customerId, blocked);
      if (!result.ok) setError(t(`errors.${result.error as "unknown"}`));
    });
  };
  return (
    <section className="space-y-2">
      {error ? <FormAlert tone="error">{error}</FormAlert> : null}
      {status === "blocked" ? (
        <Button variant="outline" loading={pending} onClick={() => run(false)}>
          <RotateCcw />
          {t("detail.unblock")}
        </Button>
      ) : (
        <>
          <Button variant="outline" loading={pending} onClick={() => run(true)}>
            <Ban />
            {t("detail.block")}
          </Button>
          <p className="text-sm text-muted-foreground">{t("detail.blockHint")}</p>
        </>
      )}
    </section>
  );
}
