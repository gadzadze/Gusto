import { showReference } from "@/lib/orders/reference";
import { createTranslator } from "next-intl";
import messages from "../../../messages/ka.json";
import { formatMoney } from "@/lib/money";
import type { NotificationEvent } from "@/server/db/schema";

// Rendering for in-app titles and emails. Works outside a request (cron,
// tests), so it builds its own translator from the message file instead of
// using next-intl's request-scoped getTranslations().

type Messages = typeof messages;
const translator = createTranslator({ locale: "ka", messages: messages as Messages, namespace: "notifications" });
const t = translator as unknown as (key: string, values?: Record<string, string | number>) => string;

export type CounterpartyRole = "buyer" | "supplier";

/** The other side's role from the recipient's point of view. */
export function counterpartyRoleFor(recipientOrgType: "buyer" | "supplier"): CounterpartyRole {
  return recipientOrgType === "supplier" ? "buyer" : "supplier";
}

export function notificationTitle(event: NotificationEvent, orderNumber: number | null, reference?: string | null): string {
  return t(`event.${event}`, { number: orderNumber === null ? "" : orderRef(orderNumber, reference) });
}

export function counterpartyLine(role: CounterpartyRole, name: string): string {
  return t(`counterparty.${role}`, { name });
}

/** The message a person gets from "send a test" in the notification settings. */
export function renderTestPush(): { title: string; body: string } {
  return { title: t("push.testTitle"), body: t("push.testBody") };
}

/** The order's reference ("261204-1003"); only a notification written before references existed falls back to the bare counter. */
export function orderRef(number: number, reference?: string | null): string {
  return showReference(reference, number);
}

/** Everything an email needs, all taken from the persisted order. */
export type OrderEmailData = {
  event: NotificationEvent;
  orderNumber: number;
  /** The order's stored reference. */
  reference?: string | null;
  counterpartyName: string;
  counterpartyRole: CounterpartyRole;
  itemCount: number;
  totalMinor: number;
  currency: string;
  link: string;
};

export type RenderedEmail = { subject: string; text: string; html: string };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderOrderEmail(data: OrderEmailData): RenderedEmail {
  const number = orderRef(data.orderNumber, data.reference);
  const subject = t(`event.${data.event}`, { number });
  const intro = t(`email.intro.${data.event}`);
  const lines = [
    t("email.order", { number }),
    counterpartyLine(data.counterpartyRole, data.counterpartyName),
    t("email.items", { count: data.itemCount }),
    t("email.total", { total: formatMoney(data.totalMinor, data.currency) }),
  ];
  const open = t("email.open", { link: data.link });
  const footer = t("email.footer");

  const text = [intro, "", ...lines, "", open, "", "-", footer].join("\n");
  const html = `<!doctype html>
<html lang="ka"><body style="margin:0;padding:24px;background:#ffffff;color:#0b0b0c;font-family:Arial,sans-serif;font-size:15px;line-height:1.5">
<p style="margin:0 0 16px;font-size:17px;font-weight:600">${escapeHtml(subject)}</p>
<p style="margin:0 0 16px">${escapeHtml(intro)}</p>
<p style="margin:0 0 20px">${lines.map(escapeHtml).join("<br>")}</p>
<p style="margin:0 0 24px"><a href="${escapeHtml(data.link)}" style="display:inline-block;padding:10px 18px;background:#0b0b0c;color:#ffffff;text-decoration:none;border-radius:6px">${escapeHtml(t("email.openLabel"))}</a></p>
<p style="margin:0;color:#57534e;font-size:13px">${escapeHtml(footer)}</p>
</body></html>`;
  return { subject, text, html };
}

/** Reminder that regular orders are due today; `link` opens the regular-orders page. */
export function renderRegularOrderReminder(names: string[], link: string): RenderedEmail {
  const subject = t("regular.subject", { count: names.length });
  const intro = t("regular.intro");
  const list = names.map((n) => `- ${n}`);
  const footer = t("email.footer");
  const text = [intro, "", ...list, "", t("regular.open", { link }), "", "-", footer].join("\n");
  const html = `<!doctype html>
<html lang="ka"><body style="margin:0;padding:24px;background:#ffffff;color:#0b0b0c;font-family:Arial,sans-serif;font-size:15px;line-height:1.5">
<p style="margin:0 0 16px;font-size:17px;font-weight:600">${escapeHtml(subject)}</p>
<p style="margin:0 0 16px">${escapeHtml(intro)}</p>
<p style="margin:0 0 20px">${list.map(escapeHtml).join("<br>")}</p>
<p style="margin:0 0 24px"><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;background:#0b0b0c;color:#ffffff;text-decoration:none;border-radius:6px">${escapeHtml(t("regular.openLabel"))}</a></p>
<p style="margin:0;color:#57534e;font-size:13px">${escapeHtml(footer)}</p>
</body></html>`;
  return { subject, text, html };
}

/** A short email for an event that is not about an order: who, what, and a button to open it. */
export function renderLinkEmail(data: { event: NotificationEvent; counterpartyName: string; link: string }): RenderedEmail {
  const subject = t(`event.${data.event}`, { number: "" });
  const intro = t(`email.intro.${data.event}`);
  const who = data.counterpartyName;
  const footer = t("email.footer");
  const text = [intro, "", who, "", t("email.open", { link: data.link }), "", "-", footer].join("\n");
  const html = `<!doctype html>
<html lang="ka"><body style="margin:0;padding:24px;background:#ffffff;color:#0b0b0c;font-family:Arial,sans-serif;font-size:15px;line-height:1.5">
<p style="margin:0 0 16px;font-size:17px;font-weight:600">${escapeHtml(subject)}</p>
<p style="margin:0 0 16px">${escapeHtml(intro)}</p>
<p style="margin:0 0 20px;font-weight:600">${escapeHtml(who)}</p>
<p style="margin:0 0 24px"><a href="${escapeHtml(data.link)}" style="display:inline-block;padding:10px 18px;background:#0b0b0c;color:#ffffff;text-decoration:none;border-radius:6px">${escapeHtml(t("email.openLabel"))}</a></p>
<p style="margin:0;color:#57534e;font-size:13px">${escapeHtml(footer)}</p>
</body></html>`;
  return { subject, text, html };
}
