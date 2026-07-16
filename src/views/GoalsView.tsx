import { useState, useEffect, useCallback, useRef } from "react";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { IconButton } from "../components/ui/IconButton";
import { MissionForm, type MissionFormData } from "../components/goals/MissionForm";
import { MissionCard } from "../components/goals/MissionCard";
import { BigGoalForm, type BigGoalFormData } from "../components/goals/BigGoalForm";
import { BigGoalCard } from "../components/goals/BigGoalCard";
import { ChevronRight, Plus, X, Target, Pencil, Trash2 } from "lucide-react";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import { SkeletonCard } from "../components/ui/Skeleton";
import type { Mission, BigGoal } from "../db/types";
import * as missionsRepo from "../db/repositories/missions";
import * as bigGoalsRepo from "../db/repositories/big_goals";
import * as checkpointsRepo from "../db/repositories/checkpoint_goals";
import * as antiGoalsRepo from "../db/repositories/anti_goals";
import { CheckpointList } from "../components/goals/CheckpointList";
import { AntiGoalList } from "../components/goals/AntiGoalList";
import { RitualLauncher } from "../components/goals/rituals/RitualLauncher";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";

export interface GoalSearchTarget {
  type: "mission" | "goal" | "checkpoint";
  id: number;
}

type GoalSummary = BigGoal & {
  checkpoint_count: number;
  anti_goal_count: number;
  next_checkpoint_title: string | null;
};

export function GoalsView({
  initialTarget,
  onInitialTargetHandled,
}: {
  initialTarget?: GoalSearchTarget | null;
  onInitialTargetHandled?: () => void;
} = {}) {
  const [missions, setMissions] = useState<(Mission & { goal_count: number })[]>([]);
  const [selectedMission, setSelectedMission] = useState<(Mission & { goal_count: number }) | null>(null);
  const [bigGoals, setBigGoals] = useState<GoalSummary[]>([]);
  const [showMissionForm, setShowMissionForm] = useState(false);
  const [editingMission, setEditingMission] = useState<Mission | null>(null);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState<BigGoal | null>(null);
  const [expandedGoalId, setExpandedGoalId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [missionLoadError, setMissionLoadError] = useState<string | null>(null);
  const [goalLoadError, setGoalLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [missionPendingDelete, setMissionPendingDelete] = useState<Mission | null>(null);
  const [missionDeleteBusy, setMissionDeleteBusy] = useState(false);
  const [goalPendingDelete, setGoalPendingDelete] = useState<GoalSummary | null>(null);
  const [goalDeleteBusy, setGoalDeleteBusy] = useState(false);
  const initialLoadDone = useRef(false);

  const loadMissions = useCallback(async () => {
    setMissionLoadError(null);
    try {
      const m = await missionsRepo.getMissionsWithGoalCount();
      setMissions(m);
      if (m.length > 0 && !initialLoadDone.current) {
        setSelectedMission(m[0]);
        initialLoadDone.current = true;
      }
    } catch {
      setMissionLoadError("Couldn't load goals.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBigGoals = useCallback(async () => {
    if (!selectedMission) return;
    setGoalLoadError(null);
    try {
      const goals = await bigGoalsRepo.getBigGoalsByMission(selectedMission.id);
      const enriched = await Promise.all(
        goals.map(async (g) => {
          const checkpoints = await checkpointsRepo.getCheckpointsByBigGoal(g.id);
          const antiGoals = await antiGoalsRepo.getAntiGoalsByBigGoal(g.id);
          const next = await checkpointsRepo.getNextIncompleteCheckpoint(g.id);
          return { ...g, checkpoint_count: checkpoints.length, anti_goal_count: antiGoals.length, next_checkpoint_title: next?.title ?? null };
        })
      );
      setBigGoals(enriched);
    } catch {
      setGoalLoadError("Couldn't load goals for this mission.");
    }
  }, [selectedMission]);

  useEffect(() => { loadMissions(); }, [loadMissions]);
  useEffect(() => { loadBigGoals(); }, [loadBigGoals]);

  const handledInitialTargetRef = useRef(false);
  useEffect(() => {
    if (loading || !initialTarget || handledInitialTargetRef.current) return;
    handledInitialTargetRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        if (initialTarget.type === "mission") {
          const match = missions.find((m) => m.id === initialTarget.id);
          if (match && !cancelled) setSelectedMission(match);
        } else {
          const goalId =
            initialTarget.type === "goal"
              ? initialTarget.id
              : (await checkpointsRepo.getCheckpointById(initialTarget.id))?.big_goal_id ?? null;
          const goal = goalId != null ? await bigGoalsRepo.getBigGoalById(goalId) : null;
          if (goal && !cancelled) {
            const mission = missions.find((m) => m.id === goal.mission_id);
            if (mission) setSelectedMission(mission);
            setExpandedGoalId(goal.id);
          }
        }
      } catch (error) {
        console.error("Couldn't open search result in Goals", error);
      }
      if (!cancelled) onInitialTargetHandled?.();
    })();
    return () => { cancelled = true; };
  }, [loading, initialTarget, missions, onInitialTargetHandled]);

  const handleSaveMission = async (data: MissionFormData) => {
    setActionError(null);
    try {
      if (editingMission) {
        await missionsRepo.updateMission(editingMission.id, data);
        if (selectedMission?.id === editingMission.id) {
          setSelectedMission({ ...selectedMission, ...data });
        }
      } else {
        await missionsRepo.createMission(data);
      }
      setShowMissionForm(false);
      setEditingMission(null);
      loadMissions();
    } catch {
      setActionError("Couldn't save the mission. Your changes are still here.");
    }
  };

  const handleSaveGoal = async (data: BigGoalFormData) => {
    setActionError(null);
    try {
      if (editingGoal) {
        await bigGoalsRepo.updateBigGoal(editingGoal.id, data);
      } else {
        await bigGoalsRepo.createBigGoal({ ...data, mission_id: selectedMission?.id ?? null });
      }
      setShowGoalForm(false);
      setEditingGoal(null);
      loadBigGoals();
      loadMissions();
    } catch {
      setActionError("Couldn't save the goal. Your changes are still here.");
    }
  };

  const goalDeleteMessage = goalPendingDelete
    ? `This deletes ${goalPendingDelete.checkpoint_count} ${goalPendingDelete.checkpoint_count === 1 ? "checkpoint" : "checkpoints"} and ${goalPendingDelete.anti_goal_count} ${goalPendingDelete.anti_goal_count === 1 ? "guardrail" : "guardrails"}, including their daily systems and logs. Tasks and projects are kept and become unlinked.`
    : "";

  return (
    <PageContainer width="roomy">
      <PageHeader
        title="Goals"
        action={
          <Button onClick={() => { setEditingMission(null); setShowMissionForm(true); }}>
            <Plus size={16} strokeWidth={1.5} /> New Mission
          </Button>
        }
      />
      <RitualLauncher />

      {missionLoadError && (
        <LoadErrorNotice message={missionLoadError} onRetry={() => void loadMissions()} />
      )}
      {!missionLoadError && loading && missions.length === 0 && <SkeletonCard />}
      {!missionLoadError && !loading && missions.length === 0 && !showMissionForm && (
        <EmptyState
          icon={Target}
          title="Define your directions"
          description="Missions are the big areas of your life you want to grow. Start with one or two."
          actionLabel="New mission"
          onAction={() => setShowMissionForm(true)}
        />
      )}

      <div className="flex flex-col gap-6 desk:flex-row">
        <div
          role="group"
          aria-label="Mission selector"
          className="flex w-full gap-2 overflow-x-auto pb-2 desk:w-64 desk:flex-shrink-0 desk:flex-col desk:gap-0 desk:space-y-2 desk:overflow-visible desk:pb-0"
        >
          {missions.map((mission) => (
            <div key={mission.id} className="min-w-56 flex-shrink-0 desk:min-w-0">
              <MissionCard
                mission={mission}
                isActive={selectedMission?.id === mission.id}
                onClick={() => setSelectedMission(mission)}
              />
            </div>
          ))}
        </div>

        {/* Big goals for selected mission (right) */}
        <div className="flex-1 space-y-4">
          {actionError && (
            <p role="alert" className="text-sm text-danger">{actionError}</p>
          )}

          {selectedMission && (
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold tracking-tight text-text">{selectedMission.title}</h3>
                <p className="text-xs text-text-tertiary">{selectedMission.category}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() => { setEditingMission(selectedMission); setShowMissionForm(true); }}
                >
                  <Pencil size={14} strokeWidth={1.5} /> Edit Mission
                </Button>
                <Button
                  variant="ghost"
                  className="text-danger"
                  onClick={() => {
                    if (selectedMission.goal_count > 0) {
                      setActionError("Move or delete this mission's goals before deleting the mission.");
                      return;
                    }
                    setActionError(null);
                    setMissionPendingDelete(selectedMission);
                  }}
                >
                  <Trash2 size={14} strokeWidth={1.5} /> Delete mission
                </Button>
                <Button onClick={() => { setEditingGoal(null); setShowGoalForm(true); }}>
                  <Plus size={14} strokeWidth={1.5} /> New Goal
                </Button>
              </div>
            </div>
          )}

          {showMissionForm && (
            <Card variant="elevated" className="motion-inline-form-enter">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-text">{editingMission ? "Edit Mission" : "New Mission"}</h3>
                <IconButton label="Close mission form" onClick={() => { setShowMissionForm(false); setEditingMission(null); }} icon={<X size={18} />} />
              </div>
              <MissionForm
                key={editingMission?.id ?? "new"}
                initial={editingMission}
                onSave={handleSaveMission}
                onCancel={() => { setShowMissionForm(false); setEditingMission(null); }}
              />
            </Card>
          )}

          {showGoalForm && (
            <Card variant="elevated" className="motion-inline-form-enter">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-lg font-semibold text-text">{editingGoal ? "Edit Goal" : "New Goal"}</h3>
                {editingGoal && (
                  <Button
                    variant="ghost"
                    className="text-danger"
                    onClick={() => {
                      const summary = bigGoals.find((goal) => goal.id === editingGoal.id);
                      if (summary) setGoalPendingDelete(summary);
                    }}
                  >
                    <Trash2 size={14} strokeWidth={1.5} /> Delete goal
                  </Button>
                )}
                <IconButton label="Close goal form" onClick={() => { setShowGoalForm(false); setEditingGoal(null); }} icon={<X size={18} />} />
              </div>
              <BigGoalForm
                initial={editingGoal}
                missionCategory={selectedMission?.category}
                onSave={handleSaveGoal}
                onCancel={() => { setShowGoalForm(false); setEditingGoal(null); }}
              />
            </Card>
          )}

          {goalLoadError && (
            <LoadErrorNotice message={goalLoadError} onRetry={() => void loadBigGoals()} />
          )}
          {!goalLoadError && bigGoals.length === 0 && !showGoalForm && selectedMission && (
            <p className="py-8 text-center text-text-tertiary">No goals yet for this mission. Add one to get started.</p>
          )}
          {!goalLoadError && bigGoals.map((g) => (
            <div key={g.id}>
              <BigGoalCard goal={g} onClick={() => { setEditingGoal(g); setShowGoalForm(true); }} />
              <button
                type="button"
                aria-expanded={expandedGoalId === g.id}
                aria-controls={`goal-details-${g.id}`}
                onClick={() => setExpandedGoalId(expandedGoalId === g.id ? null : g.id)}
                className="ml-2 mt-1 inline-flex items-center gap-1 text-xs text-accent transition-colors duration-200 hover:text-accent-hover"
              >
                <ChevronRight
                  aria-hidden="true"
                  size={14}
                  data-open={expandedGoalId === g.id ? "true" : "false"}
                  className="motion-disclosure-icon"
                />
                {expandedGoalId === g.id ? "Hide checkpoints" : "Show checkpoints"}
              </button>
              {expandedGoalId === g.id && (
                <div
                  id={`goal-details-${g.id}`}
                  className="motion-disclosure-enter mt-2 space-y-4"
                >
                  <div>
                    <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-tertiary">
                      Checkpoints
                    </h4>
                    <CheckpointList bigGoalId={g.id} />
                  </div>
                  <div>
                    <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-text-tertiary">
                      Guardrails
                    </h4>
                    <AntiGoalList bigGoalId={g.id} />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <ConfirmDialog
        open={missionPendingDelete !== null}
        busy={missionDeleteBusy}
        title="Delete this mission?"
        message="The empty mission will be permanently deleted."
        confirmLabel="Delete mission permanently"
        cancelLabel="Keep mission"
        onConfirm={async () => {
          if (!missionPendingDelete) return;
          setMissionDeleteBusy(true);
          setActionError(null);
          try {
            await missionsRepo.deleteMission(missionPendingDelete.id);
            setMissionPendingDelete(null);
            setSelectedMission(null);
            initialLoadDone.current = false;
            await loadMissions();
          } catch {
            setMissionPendingDelete(null);
            setActionError("Couldn't delete the mission. Nothing was changed.");
          } finally {
            setMissionDeleteBusy(false);
          }
        }}
        onCancel={() => {
          if (!missionDeleteBusy) setMissionPendingDelete(null);
        }}
      />
      <ConfirmDialog
        open={goalPendingDelete !== null}
        busy={goalDeleteBusy}
        title="Delete this goal?"
        message={goalDeleteMessage}
        confirmLabel="Delete goal permanently"
        cancelLabel="Keep goal"
        onConfirm={async () => {
          if (!goalPendingDelete) return;
          setGoalDeleteBusy(true);
          setActionError(null);
          try {
            await bigGoalsRepo.deleteBigGoal(goalPendingDelete.id);
            setGoalPendingDelete(null);
            setEditingGoal(null);
            setShowGoalForm(false);
            setExpandedGoalId((current) => current === goalPendingDelete.id ? null : current);
            await Promise.all([loadBigGoals(), loadMissions()]);
          } catch {
            setGoalPendingDelete(null);
            setActionError("Couldn't delete the goal. Nothing was changed.");
          } finally {
            setGoalDeleteBusy(false);
          }
        }}
        onCancel={() => {
          if (!goalDeleteBusy) setGoalPendingDelete(null);
        }}
      />
    </PageContainer>
  );
}
