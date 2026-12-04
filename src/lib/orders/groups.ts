import { addDays } from "@/lib/dates";

export type DayGroup = "today" | "yesterday" | "week" | "earlier";

/** The calendar day of a moment on a company's calendar ("YYYY-MM-DD"). */
export function dayIn(timeZone: string, moment: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(moment);
}

/** Which heading an order sits under in a list: today, yesterday, the last week, or earlier. `today` is the company's today. */
export function dayGroup(createdAt: Date, today: string, timeZone: string): DayGroup {
  const day = dayIn(timeZone, createdAt);
  if (day >= today) return "today";
  if (day === addDays(today, -1)) return "yesterday";
  if (day > addDays(today, -7)) return "week";
  return "earlier";
}

/** An order waiting for an answer is "late" after this long (amber on the dashboard and in the list). */
export const LATE_AFTER_MS = 4 * 60 * 60 * 1000;
