import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app-shell/page-header";
import { PlatformMetricsView } from "@/components/dashboard/platform-metrics";
import { METRIC_PERIODS, parsePeriod } from "@/lib/analytics/stats";
import { cn } from "@/lib/utils";
import { requireAdmin } from "@/server/auth/guards";
import { getPlatformMetrics } from "@/server/domain/metrics/platform";

export default async function AdminMetricsPage({ searchParams }: PageProps<"/admin/metrics">) {
  const t = await getTranslations("admin.metrics");
  return (
    <>
      <PageHeader title={t("title")} />
      <Metrics searchParams={searchParams} />
    </>
  );
}

async function Metrics({ searchParams }: Pick<PageProps<"/admin/metrics">, "searchParams">) {
  const ctx = await requireAdmin();
  const t = await getTranslations("admin.metrics");
  const days = parsePeriod((await searchParams).days);
  const metrics = await getPlatformMetrics(ctx, days);

  return (
    <div className="space-y-6">
      <nav aria-label={t("period")} className="flex flex-wrap gap-2">
        {METRIC_PERIODS.map((p) => (
          <Link
            key={p}
            href={`/admin/metrics?days=${p}`}
            aria-current={p === days ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-3 text-sm md:min-h-9",
              p === days ? "border-brand bg-brand-soft text-brand" : "border-border hover:bg-muted",
            )}
          >
            {t("days", { count: p })}
          </Link>
        ))}
      </nav>
      <PlatformMetricsView metrics={metrics} />
    </div>
  );
}
