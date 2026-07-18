import { useState, useEffect } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { Card } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { DailySystemForm, type DailySystemFormData } from "./DailySystemForm";
import { formatLocalDateKey } from "../../lib/dateTime";
import type { DailySystem } from "../../db/types";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import { DailyLevelChoice, type DailyLevel } from "./DailyLevelChoice";

interface DailySystemListProps {
  checkpointId: number;
}

export function DailySystemList({ checkpointId }: DailySystemListProps) {
  const [systems, setSystems] = useState<DailySystem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [logs, setLogs] = useState<Record<number, DailyLevel | null>>({});
  const [pendingSystemIds, setPendingSystemIds] = useState<Set<number>>(
    () => new Set(),
  );
  const [error, setError] = useState<string | null>(null);
  const [systemPendingDelete, setSystemPendingDelete] = useState<DailySystem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = async () => {
    try {
      setError(null);
      const sys = await dailySystemsRepo.getDailySystemsByCheckpoint(checkpointId);
      setSystems(sys);
      const logMap: Record<number, DailyLevel | null> = {};
      for (const s of sys) {
        const log = await dailySystemsRepo.getTodayLog(s.id);
        logMap[s.id] = log?.level_hit ?? null;
      }
      setLogs(logMap);
    } catch {
      setError("Couldn't load daily systems.");
    }
  };

  useEffect(() => { load(); }, [checkpointId]);

  const handleAdd = async (data: DailySystemFormData) => {
    await dailySystemsRepo.createDailySystem({
      checkpoint_goal_id: checkpointId,
      title: data.title, level_a: data.level_a, level_b: data.level_b, level_c: data.level_c,
    });
    setShowForm(false);
    load();
  };

  const handleLog = async (systemId: number, level: DailyLevel) => {
    if (pendingSystemIds.has(systemId)) return;

    const previousLevel = logs[systemId] ?? null;
    const nextLevel = previousLevel === level ? null : level;
    const systemTitle = systems.find((system) => system.id === systemId)?.title ?? "daily system";
    const today = formatLocalDateKey();

    setError(null);
    setLogs((current) => ({ ...current, [systemId]: nextLevel }));
    setPendingSystemIds((current) => new Set(current).add(systemId));

    try {
      if (nextLevel === null) {
        await dailySystemsRepo.clearDailyLevel(systemId, today);
      } else {
        await dailySystemsRepo.logDailyLevel(systemId, today, nextLevel);
      }
    } catch {
      setLogs((current) => ({ ...current, [systemId]: previousLevel }));
      setError(`Couldn't save ${systemTitle}. Try again.`);
    } finally {
      setPendingSystemIds((current) => {
        const next = new Set(current);
        next.delete(systemId);
        return next;
      });
    }
  };

  if (systems.length === 0 && !showForm && !error) {
    return (
      <Button variant="ghost" onClick={() => setShowForm(true)}>
        <Plus size={14} strokeWidth={1.5} /> Add Daily System
      </Button>
    );
  }

  return (
    <div className="space-y-2">
      {error && <LoadErrorNotice message={error} onRetry={() => void load()} />}
      {systems.map((sys) => (
        <div key={sys.id} className="rounded-button border border-border bg-surface p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-text">{sys.title}</p>
            <IconButton
              label="Delete daily system"
              variant="danger"
              size="sm"
              onClick={() => setSystemPendingDelete(sys)}
              icon={<Trash2 size={14} />}
            />
          </div>
          <DailyLevelChoice
            system={sys}
            selectedLevel={logs[sys.id] ?? null}
            pending={pendingSystemIds.has(sys.id)}
            onSelect={(level) => void handleLog(sys.id, level)}
          />
        </div>
      ))}
      {showForm && (
        <Card padding="compact" className="motion-inline-form-enter">
          <DailySystemForm onSave={handleAdd} onCancel={() => setShowForm(false)} />
        </Card>
      )}
      {!showForm && systems.length > 0 && (
        <Button variant="ghost" onClick={() => setShowForm(true)}>
          <Plus size={14} strokeWidth={1.5} /> Add Another System
        </Button>
      )}
      <ConfirmDialog
        open={systemPendingDelete !== null}
        busy={deleteBusy}
        title="Delete this daily system?"
        message="This also deletes its daily logs. This cannot be undone."
        confirmLabel="Delete daily system permanently"
        cancelLabel="Keep daily system"
        onConfirm={async () => {
          if (!systemPendingDelete) return;
          setDeleteBusy(true);
          try {
            await dailySystemsRepo.deleteDailySystem(systemPendingDelete.id);
            setSystemPendingDelete(null);
            await load();
          } catch {
            setSystemPendingDelete(null);
            setError("Couldn't delete the daily system. Nothing was changed.");
          } finally {
            setDeleteBusy(false);
          }
        }}
        onCancel={() => {
          if (!deleteBusy) setSystemPendingDelete(null);
        }}
      />
    </div>
  );
}
