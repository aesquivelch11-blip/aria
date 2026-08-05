import { Zap } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import type { DailySystem } from "../../db/types";
import { formatLocalDateKey } from "../../lib/dateTime";
import { useUpdateFade } from "../../lib/motion";
import { cn } from "../../lib/utils";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { SkeletonCard } from "../ui/Skeleton";
import { type DailyLevel, DailyLevelChoice } from "./DailyLevelChoice";

export function DailyCheckInCard({ className }: { className?: string }) {
  const [systems, setSystems] = useState<DailySystem[]>([]);
  const [logs, setLogs] = useState<Record<number, DailyLevel | null>>({});
  const [engagedCount, setEngagedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [pendingSystemIds, setPendingSystemIds] = useState<Set<number>>(
    () => new Set(),
  );
  const updateFade = useUpdateFade();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await dailySystemsRepo.getActiveDailySystemsWithTodayLevel(
        formatLocalDateKey(),
      );
      setSystems(rows);
      setLogs(Object.fromEntries(rows.map((row) => [row.id, row.level_hit])));
      setEngagedCount(rows.filter((row) => row.level_hit !== null).length);
    } catch {
      setLoadError("Couldn't load daily check-in.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener("daily-systems-changed", refresh);
    return () => window.removeEventListener("daily-systems-changed", refresh);
  }, [load]);

  const handleLog = async (system: DailySystem, level: DailyLevel) => {
    if (pendingSystemIds.has(system.id)) return;
    const previousLevel = logs[system.id] ?? null;
    const nextLevel = previousLevel === level ? null : level;
    const engagementDelta =
      previousLevel === null && nextLevel !== null
        ? 1
        : previousLevel !== null && nextLevel === null
          ? -1
          : 0;

    setActionError(null);
    setStatusMessage("");
    setLogs((current) => ({ ...current, [system.id]: nextLevel }));
    setEngagedCount((current) => current + engagementDelta);
    setPendingSystemIds((current) => new Set(current).add(system.id));

    try {
      if (nextLevel === null) {
        await dailySystemsRepo.clearDailyLevel(system.id, formatLocalDateKey());
        setStatusMessage(`Cleared ${system.title}.`);
      } else {
        await dailySystemsRepo.logDailyLevel(
          system.id,
          formatLocalDateKey(),
          nextLevel,
        );
        setStatusMessage(`Logged ${nextLevel} for ${system.title}.`);
      }
    } catch {
      setLogs((current) => ({ ...current, [system.id]: previousLevel }));
      setEngagedCount((current) => current - engagementDelta);
      setActionError(`Couldn't save ${system.title}. Try again.`);
    } finally {
      setPendingSystemIds((current) => {
        const next = new Set(current);
        next.delete(system.id);
        return next;
      });
    }
  };

  if (loading) return <SkeletonCard />;

  if (loadError) {
    return (
      <div className="motion-fade-in">
        <Card>
          <LoadErrorNotice
            message={loadError}
            onRetry={() => void load()}
            retryLabel="Retry daily check-in"
            announce="polite"
          />
        </Card>
      </div>
    );
  }

  if (systems.length === 0) return null;

  return (
    <div className={updateFade} key="data">
      <Card className={className}>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="mb-1">
              <span className="flex items-center gap-2">
                <Zap
                  aria-hidden="true"
                  size={18}
                  strokeWidth={1.5}
                  className="text-accent"
                />
                Daily check-in
              </span>
            </CardTitle>
            <p className="text-sm text-text-secondary">
              Choose the effort level you completed today.
            </p>
          </div>
          <span
            className={cn(
              "text-xs",
              engagedCount === systems.length
                ? "text-accent"
                : "text-text-tertiary",
            )}
          >
            {engagedCount}/{systems.length} engaged
          </span>
        </div>

        {actionError && (
          <p role="alert" className="mb-3 text-sm text-danger motion-fade-in">
            {actionError}
          </p>
        )}
        <p aria-live="polite" className="mb-2 min-h-4 text-xs text-text-tertiary">
          {statusMessage}
        </p>

        <div className="divide-y divide-border">
          {systems.map((system) => {
            const selectedLevel = logs[system.id] ?? null;
            const pending = pendingSystemIds.has(system.id);
            return (
              <details key={system.id} className="group py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-button text-sm text-text pressable">
                  <span>{system.title}</span>
                  <span
                    className={
                      selectedLevel ? "text-accent" : "text-text-tertiary"
                    }
                  >
                    {selectedLevel ? `Level ${selectedLevel}` : "Not logged"}
                  </span>
                </summary>
                <div className="mt-3">
                  <DailyLevelChoice
                    system={system}
                    selectedLevel={selectedLevel}
                    pending={pending}
                    onSelect={(level) => void handleLog(system, level)}
                  />
                </div>
              </details>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
