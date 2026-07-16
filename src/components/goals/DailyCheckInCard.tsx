import { useState, useEffect } from "react";
import { Card, CardTitle } from "../ui/Card";
import { cn } from "../../lib/utils";
import { formatLocalDateKey } from "../../lib/dateTime";
import { Zap } from "lucide-react";
import type { DailySystem } from "../../db/types";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";

export function DailyCheckInCard() {
  const [systems, setSystems] = useState<DailySystem[]>([]);
  const [logs, setLogs] = useState<Record<number, string | null>>({});
  const [engagedCount, setEngagedCount] = useState(0);

  const load = async () => {
    const sys = await dailySystemsRepo.getActiveDailySystems();
    setSystems(sys);
    const today = formatLocalDateKey();
    const logMap: Record<number, string | null> = {};
    for (const s of sys) {
      const log = await dailySystemsRepo.getTodayLog(s.id);
      logMap[s.id] = log?.level_hit ?? null;
    }
    setLogs(logMap);
    setEngagedCount(await dailySystemsRepo.getEngagedCountForDate(today));
  };

  useEffect(() => { load(); }, []);

  const handleLog = async (systemId: number, level: 'A' | 'B' | 'C') => {
    const today = formatLocalDateKey();
    if (logs[systemId] === level) {
      await dailySystemsRepo.clearDailyLevel(systemId, today);
    } else {
      await dailySystemsRepo.logDailyLevel(systemId, today, level);
    }
    load();
  };

  if (systems.length === 0) return null;

  return (
    <Card>
      <CardTitle>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap size={18} strokeWidth={1.5} className="text-accent" />
            Daily Systems
          </div>
          <span
            className={cn(
              "text-xs font-normal",
              engagedCount === systems.length ? "text-accent" : "text-text-tertiary",
            )}
          >
            {engagedCount}/{systems.length} engaged today
          </span>
        </div>
      </CardTitle>
      <div className="space-y-3">
        {systems.map((sys) => (
          <div key={sys.id}>
            <p className="mb-1.5 text-sm text-text">{sys.title}</p>
            <div className="flex gap-2" role="group" aria-label={`${sys.title} level`}>
              {(['A', 'B', 'C'] as const).map((level) => {
                const desc = level === 'A' ? sys.level_a : level === 'B' ? sys.level_b : sys.level_c;
                const isHit = logs[sys.id] === level;
                return (
                  <button
                    key={level}
                    aria-pressed={isHit}
                    aria-label={`${level} — ${desc}`}
                    onClick={() => handleLog(sys.id, level)}
                    className={cn(
                      "flex-1 rounded-button border px-2 py-1.5 text-center transition-[background-color,border-color,color] duration-200",
                      isHit ? "motion-glow-pulse border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-text-secondary hover:border-accent/50"
                    )}
                  >
                    <span className="block text-xs font-bold">{level}</span>
                    <span className="block text-xs">{desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
