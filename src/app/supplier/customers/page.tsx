import { PageSlide } from "@/components/motion/page-slide";
import { ChevronRight, Plus, Users } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app-shell/page-header";
import { CustomerStatusBadge } from "@/components/customers/customer-status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatPhone } from "@/lib/phone";
import { requireSupplier } from "@/server/auth/guards";
import { listInvitingBuyers } from "@/server/domain/buyer/supplier-invites";
import { listTermsRequests } from "@/server/domain/pricing/conditions";
import { listCustomers } from "@/server/domain/customers/customers";
import { ConnectionsSection } from "@/components/connections/connections-section";
import { InvitingBuyers } from "@/components/customers/inviting-buyers";

export default async function CustomersPage() {
  const t = await getTranslations("customers");
  return (
    <PageSlide>
      <PageHeader title={t("title")} />
      <Customers />
    </PageSlide>
  );
}

async function Customers() {
  const ctx = await requireSupplier();
  const t = await getTranslations("customers");
  const format = await getFormatter();
  const [customers, invitingBuyers, termsRequests] = await Promise.all([listCustomers(ctx), listInvitingBuyers(ctx), listTermsRequests(ctx)]);
  const canInvite = ctx.orgStatus === "active";

  return (
    <div className="space-y-5">
      {canInvite ? (
        <div className="flex justify-end">
          <Button asChild>
            <Link href="/supplier/customers/new">
              <Plus />
              {t("add")}
            </Link>
          </Button>
        </div>
      ) : null}
      {canInvite ? (
        <InvitingBuyers
          rows={invitingBuyers.map((b) => ({ inviteId: b.inviteId, buyerName: b.buyerName, invitedAt: format.dateTime(b.invitedAt, { dateStyle: "medium" }) }))}
        />
      ) : null}
      {termsRequests.length > 0 ? (
        <section className="space-y-2 glass-accent p-4" aria-labelledby="terms-requests">
          <h2 id="terms-requests" className="font-semibold">{t("terms.bannerTitle", { count: termsRequests.length })}</h2>
          <ul className="space-y-1 text-sm">
            {termsRequests.map((r) => (
              <li key={r.id}>
                <Link transitionTypes={["nav-forward"]} href={`/supplier/customers/${r.customerId}`} className="font-medium text-brand underline-offset-2 hover:underline">{r.buyerName}</Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {ctx.orgStatus === "pending_review" ? <Notice icon={Users} tone="amber" title={t("notActive")} /> : null}
      <ConnectionsSection ctx={ctx} inviteHref="/supplier/customers/new">
        {customers.length === 0 ? (
          <EmptyState icon={Users} title={t("emptyTitle")} body={t("emptyBody")} />
        ) : (
          <>
            {/* Phone: one row per customer, the whole row opens it. */}
            <ul data-stagger className="glass px-4 sm:hidden">
              {customers.map((c) => (
                <li key={c.id}>
                  <Link transitionTypes={["nav-forward"]} href={`/supplier/customers/${c.id}`} className="flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium leading-snug">{c.businessName}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">
                        {[
                          c.buyerOrgName && c.buyerOrgName !== c.businessName ? c.buyerOrgName : null,
                          c.priceListName ?? t("basePrices"),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      {c.buyerUnverified ? <span className="block text-sm text-muted-foreground">{t("awaitingVerification")}</span> : null}
                      {c.status === "invited" ? (
                        <span className="block text-sm text-muted-foreground">
                          {c.inviteExpiresAt
                            ? t("inviteExpires", { date: format.dateTime(c.inviteExpiresAt, { dateStyle: "medium" }) })
                            : t("inviteNone")}
                        </span>
                      ) : null}
                      {c.status === "active" ? null : (
                        <span className="mt-1 block">
                          <CustomerStatusBadge status={c.status} />
                        </span>
                      )}
                    </span>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden sm:block">
            <Table>
              <THead>
                <TR>
                  <TH>{t("columns.customer")}</TH>
                  <TH>{t("columns.status")}</TH>
                  <TH className="hidden sm:table-cell">{t("columns.priceList")}</TH>
                  <TH className="hidden md:table-cell">{t("columns.contact")}</TH>
                </TR>
              </THead>
              <TBody>
                {customers.map((c) => (
                  <TR key={c.id} className="hover:bg-muted/50">
                    <TD>
                      <Link transitionTypes={["nav-forward"]} href={`/supplier/customers/${c.id}`} className="font-medium hover:underline">
                        {c.businessName}
                      </Link>
                      {c.buyerOrgName && c.buyerOrgName !== c.businessName ? (
                        <span className="block text-xs text-muted-foreground">{c.buyerOrgName}</span>
                      ) : null}
                      {c.buyerUnverified ? (
                        <span className="block text-xs text-muted-foreground">{t("awaitingVerification")}</span>
                      ) : null}
                      {c.status === "invited" ? (
                        <span className="block text-xs text-muted-foreground">
                          {c.inviteExpiresAt
                            ? t("inviteExpires", { date: format.dateTime(c.inviteExpiresAt, { dateStyle: "medium" }) })
                            : t("inviteNone")}
                        </span>
                      ) : null}
                    </TD>
                    <TD><CustomerStatusBadge status={c.status} /></TD>
                    <TD className="hidden text-muted-foreground sm:table-cell">{c.priceListName ?? t("basePrices")}</TD>
                    <TD className="hidden text-muted-foreground md:table-cell">
                      {[c.contactName, c.contactPhone && formatPhone(c.contactPhone)].filter(Boolean).join(" · ")}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            </div>
          </>
        )}
      </ConnectionsSection>
    </div>
  );
}
