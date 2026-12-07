import { ScrollText } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app-shell/page-header";
import { Pagination } from "@/components/app-shell/pagination";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireAdmin } from "@/server/auth/guards";
import { listAuditActions, listAuditLog } from "@/server/domain/admin/audit-log";
import { Field } from "@/components/forms/field";

export default async function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const t = await getTranslations("admin.audit");
  return (
    <>
      <PageHeader title={t("title")} />
      <Audit searchParams={searchParams} />
    </>
  );
}

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function Audit({ searchParams }: Pick<PageProps<"/admin/audit">, "searchParams">) {
  const ctx = await requireAdmin();
  const t = await getTranslations("admin.audit");
  const format = await getFormatter();
  const params = await searchParams;
  const filters = {
    actor: str(params.actor),
    action: str(params.action),
    from: str(params.from),
    to: str(params.to),
    page: Number.parseInt(str(params.page) || "1", 10) || 1,
  };
  const [list, actions] = await Promise.all([listAuditLog(ctx, filters), listAuditActions(ctx)]);

  return (
    <div className="space-y-5">
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end" role="search">
        <Field id="actor" label={t("actor")}><Input id="actor" name="actor" defaultValue={filters.actor} placeholder={t("actorPlaceholder")} /></Field>
        <Field id="action" label={t("action")} select><Select id="action" name="action" defaultValue={filters.action}>
            <option value="">{t("allActions")}</option>
            {actions.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </Select></Field>
        <Field id="from" label={t("from")}><Input id="from" name="from" type="date" defaultValue={filters.from} /></Field>
        <Field id="to" label={t("to")}><Input id="to" name="to" type="date" defaultValue={filters.to} /></Field>
        <div className="flex gap-2">
          <Button type="submit">{t("apply")}</Button>
          <Button asChild variant="ghost"><a href="/admin/audit">{t("reset")}</a></Button>
        </div>
      </form>
      <p className="text-sm text-muted-foreground">{t("total", { count: list.total })}</p>
      {list.items.length === 0 ? (
        <EmptyState icon={ScrollText} title={t("empty")} />
      ) : (
        <>
          <Table>
            <THead>
              <TR>
                <TH>{t("when")}</TH>
                <TH>{t("actor")}</TH>
                <TH>{t("action")}</TH>
                <TH className="hidden xl:table-cell">{t("target")}</TH>
                <TH className="hidden xl:table-cell">{t("details")}</TH>
              </TR>
            </THead>
            <TBody>
              {list.items.map((row) => (
                <TR key={row.id}>
                  <TD className="whitespace-nowrap text-muted-foreground">
                    {format.dateTime(row.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                  </TD>
                  <TD className="break-all">{row.actorEmail ?? row.actorLabel ?? t("system")}</TD>
                  <TD className="break-all font-mono text-xs">{row.action}</TD>
                  <TD className="hidden xl:table-cell">
                    <span className="text-muted-foreground">{row.targetType}</span>{" "}
                    <span className="font-mono text-xs">{row.targetId.slice(0, 8)}</span>
                  </TD>
                  <TD className="hidden max-w-xs font-mono text-xs text-muted-foreground xl:table-cell">
                    <span className="line-clamp-2 break-all">{row.data ? JSON.stringify(row.data) : ""}</span>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <Pagination
            basePath="/admin/audit"
            params={{
              actor: filters.actor || undefined,
              action: filters.action || undefined,
              from: filters.from || undefined,
              to: filters.to || undefined,
            }}
            page={list.page}
            pageCount={list.pageCount}
          />
        </>
      )}
    </div>
  );
}
