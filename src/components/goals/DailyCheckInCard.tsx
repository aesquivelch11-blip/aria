import { useCallback, useEffect, useState } from "react";
import { Zap } from "lucide-react";
import type { DailySystem } from "../../db/types";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import { formatLocalDateKey } from "../../lib/dateTime";
import { cn } from "../../lib/utils";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { SkeletonCard } from "../ui/Skeleton";

type Level = "A" | "B" | "C";

export function DailyCheckInCard() {
  const [systems, setSystems] = useState<DailySystem[]>([]);
  const [logs, setLogs] = useState<Record<number, Level | null>>({});
  const [engagedCount, setEngagedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [pendingSystemIds, setPendingSystemIds] = useState<Set<number>>(
    () => new Set(),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const nextSystems = await dailySystemsRepo.getActiveDailySystems();
      const [nextLogs, nextEngagedCount] = await Promise.all([
        Promise.all(
          nextSystems.map(async (system) => ({
            systemId: system.id,
            level: (await dailySystemsRepo.getTodayLog(system.id))?.level_hit ?? null,
          })),
        ),
        dailySystemsRepo.getEngagedCountForDate(formatLocalDateKey()),
      ]);
      setSystems(nextSystems);
      setLogs(
        Object.fromEntries(
          nextLogs.map(({ systemId, level }) => [systemId, level]),
        ),
      );
      setEngagedCount(nextEngagedCount);
    } catch {
      setLoadError("Couldn't load daily check-in.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLog = async (system: DailySystem, level: Level) => {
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
      <Card>
        <LoadErrorNotice message={loadError} onRetry={() => void load()} />
      </Card>
    );
  }

  if (systems.length === 0) return null;

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="mb-1">
            <span className="flex items-center gap-2">
              <Zap aria-hidden="true" size={18} strokeWidth={1.5} className="text-accent" />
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
            engagedCount === systems.length ? "text-accent" : "text-text-tertiary",
          )}
        >
          {engagedCount}/{systems.length} engaged
        </span>
      </div>

      {actionError && (
        <p role="alert" className="mb-3 text-sm text-danger">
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
                <span className={selectedLevel ? "text-accent" : "text-text-tertiary"}>
                  {selectedLevel ? `Level ${selectedLevel}` : "Not logged"}
                </span>
              </summary>
              <div
                className="mt-3 flex gap-2"
                role="group"
                aria-label={`${system.title} level`}
              >
                {(["A", "B", "C"] as const).map((level) => {
                  const description =
                    level === "A"
                      ? system.level_a
                      : level === "B"
                        ? system.level_b
                        : system.level_c;
                  const selected = selectedLevel === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={pending}
                      aria-busy={pending || undefined}
                      aria-pressed={selected}
                      aria-label={`${level} — ${description}`}
                      onClick={() => void handleLog(system, level)}
                      className={cn(
                        "flex-1 rounded-button border px-2 py-1.5 text-center transition-[background-color,border-color,color] duration-[var(--motion-duration-base)] pressable disabled:cursor-wait",
                        selected
                          ? "motion-glow-pulse border-accent bg-accent text-accent-foreground"
                          : "border-border bg-surface text-text-secondary hover:border-accent/50",
                      )}
                    >
                      <span className="block text-xs font-bold">{level}</span>
                      <span className="block text-xs">{description}</span>
                    </button>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>
    </Card>
  );
}
