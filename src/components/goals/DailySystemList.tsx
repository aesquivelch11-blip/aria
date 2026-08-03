import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as dailySystemsRepo from "../../db/repositories/daily_systems";
import type { DailySystem } from "../../db/types";
import { formatLocalDateKey } from "../../lib/dateTime";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { IconButton } from "../ui/IconButton";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { type DailyLevel, DailyLevelChoice } from "./DailyLevelChoice";
import { DailySystemForm, type DailySystemFormData } from "./DailySystemForm";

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
  const [systemPendingDelete, setSystemPendingDelete] =
    useState<DailySystem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const rows = await dailySystemsRepo.getDailySystemsWithTodayLevel(
        checkpointId,
        formatLocalDateKey(),
      );
      setSystems(rows);
      setLogs(Object.fromEntries(rows.map((row) => [row.id, row.level_hit])));
    } catch {
      setError("Couldn't load daily systems.");
    }
  }, [checkpointId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (data: DailySystemFormData) => {
    await dailySystemsRepo.createDailySystem({
      checkpoint_goal_id: checkpointId,
      title: data.title,
      level_a: data.level_a,
      level_b: data.level_b,
      level_c: data.level_c,
    });
    setShowForm(false);
    load();
  };

  const handleLog = async (systemId: number, level: DailyLevel) => {
    if (pendingSystemIds.has(systemId)) return;

    const previousLevel = logs[systemId] ?? null;
    const nextLevel = previousLevel === level ? null : level;
    const systemTitle =
      systems.find((system) => system.id === systemId)?.title ?? "daily system";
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
      {systems.length > 0 && (
        <ul aria-label="Daily systems" className="divide-y divide-border">
          {systems.map((sys) => (
            <li key={sys.id} className="py-3">
              <div className="mb-2 flex items-start justify-between gap-2">
                <p className="min-w-0 break-words text-sm font-medium text-text">
                  {sys.title}
                </p>
                <IconButton
                  label="Retire daily system"
                  variant="danger"
                  className="shrink-0"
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
            </li>
          ))}
        </ul>
      )}
      {showForm && (
        <div className="motion-inline-form-enter bg-surface-elevated p-4">
          <DailySystemForm
            onSave={handleAdd}
            onCancel={() => setShowForm(false)}
          />
        </div>
      )}
      {!showForm && systems.length > 0 && (
        <Button variant="ghost" onClick={() => setShowForm(true)}>
          <Plus size={14} strokeWidth={1.5} /> Add Another System
        </Button>
      )}
      <ConfirmDialog
        open={systemPendingDelete !== null}
        busy={deleteBusy}
        title="Retire this daily system?"
        message="It keeps daily logs but hides it from active view. You can undo this later."
        confirmLabel="Retire daily system"
        cancelLabel="Cancel"
        onConfirm={async () => {
          if (!systemPendingDelete) return;
          setDeleteBusy(true);
          try {
            await dailySystemsRepo.retireDailySystem(systemPendingDelete.id);
            setSystemPendingDelete(null);
            await load();
          } catch {
            setSystemPendingDelete(null);
            setError("Couldn't retire the daily system. Nothing was changed.");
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
