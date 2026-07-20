import { getMeta, setMeta } from "../db/repositories/meta";

export const OPERATION_NAMES = [
  "database",
  "capture-save",
  "calendar-load",
  "reminder-check",
  "import",
  "export",
] as const;

export type OperationName = (typeof OPERATION_NAMES)[number];

export type OperationOutcome = "ok" | "error";

export type OperationCode =
  | "DB_LOCKED"
  | "DB_UNAVAILABLE"
  | "NETWORK"
  | "TIMEOUT"
  | "AUTH"
  | "UNKNOWN";

export type OperationRecord = {
  at: string;
  operation: OperationName;
  outcome: OperationOutcome;
  code: OperationCode;
  durationBucketMs: 0 | 10 | 50 | 100 | 500 | 1000 | 5000;
};

const LOG_KEY = "operation-log:v1";
const MAX_RECORDS = 100;

export function classifyOperationError(error: unknown): OperationCode {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("locked") || message.includes("busy"))
    return "DB_LOCKED";
  if (message.includes("network") || message.includes("fetch"))
    return "NETWORK";
  if (message.includes("timeout") || message.includes("abort"))
    return "TIMEOUT";
  if (
    message.includes("401") ||
    message.includes("403") ||
    message.includes("auth")
  )
    return "AUTH";
  return "UNKNOWN";
}

export async function recordOperation(record: OperationRecord): Promise<void> {
  if (!import.meta.env.DEV) return;
  try {
    const rows = JSON.parse(
      (await getMeta(LOG_KEY)) ?? "[]",
    ) as OperationRecord[];
    await setMeta(
      LOG_KEY,
      JSON.stringify([...rows, record].slice(-MAX_RECORDS)),
    );
  } catch {
    // Logging must never surface its own persistence failure.
  }
}
