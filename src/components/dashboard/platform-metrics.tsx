import { Download } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Panel, PanelRow } from "@/components/dashboard/panel";
import { Button } from "@/components/ui/button";
import { StatTile } from "@/components/ui/stat-tile";
import { getFormats } from "@/server/i18n/formats";
import { EXPORT_SETS, QUIET_DAYS, SLOW_ANSWER_HOURS, type PlatformMetrics } from "@/server/domain/metrics/platform";

/** A label with its number on the right. */
function Row({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <PanelRow className="justify-between">
      <span className="min-w-0 flex-1 break-words text-sm">{label}</span>
      <span className="text-sm font-medium tabular-nums">{value}</span>
    </PanelRow>
  );
}

export async function PlatformMetricsView({ metrics: m }: { metrics: PlatformMetrics }) {
  const t = await getTranslations("admin.metrics");
  const ts = await getTranslations("orderStatus");
  const format = await getFormatter();
  const fmt = await getFormats();
  const day = (d: Date) => format.dateTime(d, { day: "numeric", month: "short" });
  const oneDecimal = (n: number) => format.number(n, { maximumFractionDigits: 1 });
  const orderCount = Object.values(m.byStatus).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label={t("orders")} value={orderCount} />
        <StatTile
          label={t("orderValue")}
          value={m.orderValue.length ? m.orderValue.map((v) => fmt.money(v.totalMinor, v.currency)).join(" + ") : t("none")}
          hint={t("orderValueHint")}
        />
        <StatTile label={t("answerTime")} value={m.medianAnswerHours === null ? t("none") : t("hours", { hours: oneDecimal(m.medianAnswerHours) })} hint={t("answerTimeHint")} />
        <StatTile label={t("waiting")} value={m.waiting.all} note={t("waitingSlow", { count: m.waiting.slow, hours: SLOW_ANSWER_HOURS })} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel id="weekly" title={t("weekly")}>
          {m.weekly.map((w) => (
            <Row key={w.from.toISOString()} label={t("weekFrom", { date: day(w.from) })} value={w.orders} />
          ))}
        </Panel>

        <Panel id="status" title={t("handling")}>
          {(Object.entries(m.byStatus) as [keyof PlatformMetrics["byStatus"], number][]).map(([status, n]) => (
            <Row key={status} label={ts(status)} value={n} />
          ))}
          <Row label={t("changedOrders")} value={m.changedOrders} />
        </Panel>

        <Panel id="funnel" title={t("funnel")}>
          <Row label={t("funnelViewed")} value={m.funnel.viewed} />
          <Row label={t("funnelAdded")} value={m.funnel.added} />
          <Row label={t("funnelCheckout")} value={m.funnel.checkout} />
          <Row label={t("funnelSent")} value={m.funnel.sent} />
          <p className="py-3 text-xs text-muted-foreground">{t("funnelHint")}</p>
        </Panel>

        <Panel id="searches" title={t("searches")}>
          <Row label={t("searchesAll")} value={m.searches.all} />
          <Row label={t("searchesEmpty")} value={m.searches.empty} />
          {m.searches.emptyTerms.map((s) => (
            <Row key={s.term} label={<span className="text-muted-foreground">{s.term}</span>} value={s.n} />
          ))}
        </Panel>

        <Panel id="features" title={t("features")}>
          {m.features.map((f) => (
            <Row key={f.name} label={t(`events.${f.name}`)} value={t("featureValue", { events: f.events, businesses: f.businesses })} />
          ))}
        </Panel>

        <Panel id="messages" title={t("messages")}>
          {m.deliveries.length === 0 ? <p className="py-3 text-sm text-muted-foreground">{t("none")}</p> : null}
          {m.deliveries.map((d) => (
            <Row key={`${d.channel}-${d.status}`} label={`${t(`channel.${d.channel}`)} · ${t(`delivery.${d.status}`)}`} value={d.n} />
          ))}
        </Panel>
      </div>

      <Panel id="businesses" title={t("businesses")} count={m.businesses.length}>
        {m.businesses.length === 0 ? <p className="py-3 text-sm text-muted-foreground">{t("none")}</p> : null}
        {m.businesses.map((b) => (
          <PanelRow key={b.id} className="flex-col items-stretch gap-y-1">
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
              <span className="min-w-0 break-words">{b.name}</span>
              <span className="font-normal text-muted-foreground">{t(`type.${b.type}`)}</span>
              {b.quiet ? <span className="font-medium text-amber-700 dark:text-amber-400">{t("quiet", { days: QUIET_DAYS })}</span> : null}
            </p>
            <p className="text-xs text-muted-foreground">
              {[
                b.lastSeen ? t("lastSeen", { date: day(b.lastSeen) }) : t("neverSeen"),
                t("activeDays", { count: b.activeDays }),
                t("orderCount", { count: b.orders }),
                b.lastOrder ? t("lastOrder", { date: day(b.lastOrder) }) : null,
                b.gapDays !== null ? t("gap", { days: oneDecimal(b.gapDays) }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {b.setup ? <p className="text-xs text-muted-foreground">{t("setup", b.setup)}</p> : null}
          </PanelRow>
        ))}
      </Panel>

      <div className="flex flex-wrap gap-2">
        {EXPORT_SETS.map((set) => (
          <Button key={set} asChild variant="outline">
            {/* A download, not a page: a plain link, never prefetched. */}
            <a href={`/admin/metrics/export?set=${set}&days=${m.days}`} download>
              <Download />
              {t(`export.${set}`)}
            </a>
          </Button>
        ))}
      </div>
    </div>
  );
}
