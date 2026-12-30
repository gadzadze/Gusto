// Pure arithmetic for the admin metrics page.

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The typical number of days between a business's orders; null with fewer than two. */
export function typicalGapDays(dates: Date[]): number | null {
  const sorted = dates.map((d) => d.getTime()).sort((a, b) => a - b);
  return median(sorted.slice(1).map((t, i) => (t - sorted[i]) / 86_400_000));
}

/** A CSV cell. A leading = + - @ is disarmed so a spreadsheet never runs what someone typed. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(header: string[], rows: (string | number | null)[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export const METRIC_PERIODS = [7, 30, 90] as const;
export type MetricPeriod = (typeof METRIC_PERIODS)[number];

export function parsePeriod(value: unknown): MetricPeriod {
  return METRIC_PERIODS.find((p) => String(p) === value) ?? 30;
}
