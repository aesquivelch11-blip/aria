import { getDb } from "../db/index";
import { getMeta, setMeta } from "../db/repositories/meta";
import { formatLocalDateKey } from "./dateTime";

export const METRIC_NAMES = [
  "notes-list-query-ms",
  "notes-list-render-ms",
  "goals-screen-query-ms",
  "daily-systems-query-ms",
  "reminder-scan-ms",
  "calendar-network-ms",
  "export-ms",
  "import-ms",
] as const;

type MetricName = (typeof METRIC_NAMES)[number];
type QueryPlanLabel =
  | "goals-screen"
  | "daily-systems"
  | "due-reminders"
  | "notes-list";

export async function recordLocalMetric(
  name: MetricName,
  durationMs: number,
): Promise<void> {
  if (!import.meta.env.DEV || !Number.isFinite(durationMs) || durationMs < 0)
    return;
  const key = `perf:${formatLocalDateKey()}:${name}`;
  const previous = JSON.parse(
    (await getMeta(key)) ?? '{"count":0,"sumMs":0,"maxMs":0}',
  ) as { count: number; sumMs: number; maxMs: number };
  await setMeta(
    key,
    JSON.stringify({
      count: previous.count + 1,
      sumMs: previous.sumMs + durationMs,
      maxMs: Math.max(previous.maxMs, durationMs),
    }),
  );
}

export async function captureQueryPlan(
  label: QueryPlanLabel,
  sql: string,
  parameters: unknown[],
): Promise<string[]> {
  const db = await getDb();
  const plan = await db.select<{ detail: string }[]>(
    `EXPLAIN QUERY PLAN ${sql}`,
    parameters,
  );
  const lines = plan.map((row) => `${label}: ${row.detail}`);
  if (import.meta.env.DEV) console.info(lines.join("\n"));
  return lines;
}
