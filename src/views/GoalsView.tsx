import { useState, useEffect, useCallback, useRef } from "react";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { IconButton } from "../components/ui/IconButton";
import { MissionForm, type MissionFormData } from "../components/goals/MissionForm";
import { MissionCard } from "../components/goals/MissionCard";
import { BigGoalForm, type BigGoalFormData } from "../components/goals/BigGoalForm";
import { BigGoalCard } from "../components/goals/BigGoalCard";
import { ChevronRight, Plus, X, Target, Pencil, Trash2, Compass } from "lucide-react";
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

type MissionSummary = Mission & { goal_count: number };

export function GoalsView({
  initialTarget,
  onInitialTargetHandled,
}: {
  initialTarget?: GoalSearchTarget | null;
  onInitialTargetHandled?: () => void;
} = {}) {
  const [missions, setMissions] = useState<MissionSummary[]>([]);
  const [selectedMission, setSelectedMission] = useState<MissionSummary | null>(null);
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
  const [goalLoading, setGoalLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const goalRequestIdRef = useRef(0);

  const loadMissions = useCallback(async (
    preferredMissionId?: number,
  ): Promise<MissionSummary[] | null> => {
    setMissionLoadError(null);
    try {
      const nextMissions = await missionsRepo.getMissionsWithGoalCount();
      setMissions(nextMissions);
      setSelectedMission((current) => {
        const preferred = preferredMissionId == null
          ? null
          : nextMissions.find((mission) => mission.id === preferredMissionId) ?? null;
        if (preferred) return preferred;
        if (current) {
          const preserved = nextMissions.find((mission) => mission.id === current.id);
          if (preserved) return preserved;
        }
        return nextMissions[0] ?? null;
      });
      return nextMissions;
    } catch {
      setMissionLoadError("Couldn't load goals.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBigGoals = useCallback(async (mission: MissionSummary | null) => {
    const requestId = ++goalRequestIdRef.current;
    setGoalLoadError(null);
    setBigGoals([]);

    if (!mission) {
      setGoalLoading(false);
      return;
    }

    setGoalLoading(true);
    try {
      const goals = await bigGoalsRepo.getBigGoalsByMission(mission.id);
      const enriched = await Promise.all(
        goals.map(async (goal) => {
          const [checkpoints, antiGoals, next] = await Promise.all([
            checkpointsRepo.getCheckpointsByBigGoal(goal.id),
            antiGoalsRepo.getAntiGoalsByBigGoal(goal.id),
            checkpointsRepo.getNextIncompleteCheckpoint(goal.id),
          ]);
          return {
            ...goal,
            checkpoint_count: checkpoints.length,
            anti_goal_count: antiGoals.length,
            next_checkpoint_title: next?.title ?? null,
          };
        }),
      );
      if (requestId !== goalRequestIdRef.current) return;
      setBigGoals(enriched);
    } catch {
      if (requestId !== goalRequestIdRef.current) return;
      setGoalLoadError(`Couldn't load goals for ${mission.title}.`);
    } finally {
      if (requestId === goalRequestIdRef.current) setGoalLoading(false);
    }
  }, []);

  useEffect(() => { void loadMissions(); }, [loadMissions]);
  useEffect(() => { void loadBigGoals(selectedMission); }, [loadBigGoals, selectedMission]);

  useEffect(() => {
    if (!statusMessage) return;
    const timeoutId = window.setTimeout(() => setStatusMessage(null), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [statusMessage]);

  const selectMission = (mission: MissionSummary) => {
    setSelectedMission(mission);
    setExpandedGoalId(null);
    setActionError(null);
    setStatusMessage(`Showing goals for ${mission.title}.`);
  };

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
        await loadMissions(editingMission.id);
        setStatusMessage(`Mission updated — now planning ${data.title}.`);
      } else {
        const createdMissionId = await missionsRepo.createMission(data);
        const refreshed = await loadMissions(createdMissionId);
        const created = refreshed?.find((mission) => mission.id === createdMissionId);
        setStatusMessage(`Mission created — now planning ${created?.title ?? data.title}.`);
      }
      setShowMissionForm(false);
      setEditingMission(null);
    } catch {
      setActionError(`Couldn't save ${data.title}. Your changes are still here.`);
    }
  };

  const handleSaveGoal = async (data: BigGoalFormData) => {
    setActionError(null);
    try {
      const moved = Boolean(editingGoal && editingGoal.mission_id !== data.mission_id);
      if (editingGoal) {
        await bigGoalsRepo.updateBigGoal(editingGoal.id, data);
      } else {
        await bigGoalsRepo.createBigGoal(data);
      }

      setShowGoalForm(false);
      setEditingGoal(null);
      await Promise.all([
        loadBigGoals(selectedMission),
        loadMissions(selectedMission?.id),
      ]);

      if (moved) {
        const destination = missions.find((mission) => mission.id === data.mission_id);
        setStatusMessage(`Goal moved to ${destination?.title ?? "its new mission"}.`);
      } else {
        setStatusMessage(editingGoal ? "Goal updated." : "Goal created.");
      }
    } catch {
      setActionError(`Couldn't save ${data.title}. Your changes are still here.`);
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
          <Button
            variant="secondary"
            onClick={() => { setEditingMission(null); setShowMissionForm(true); }}
          >
            <Plus aria-hidden="true" size={16} strokeWidth={1.5} /> New Mission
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
        <div className="desk:hidden">
          <label
            htmlFor="goals-mission-select"
            className="mb-1 block text-xs font-medium text-text-secondary"
          >
            Mission
          </label>
          <select
            id="goals-mission-select"
            value={selectedMission?.id ?? ""}
            onChange={(event) => {
              const mission = missions.find((item) => item.id === Number(event.target.value));
              if (mission) selectMission(mission);
            }}
            className="w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text focus:border-accent"
          >
            {missions.map((mission) => (
              <option key={mission.id} value={mission.id}>{mission.title}</option>
            ))}
          </select>
        </div>

        <div
          role="group"
          aria-label="Mission selector"
          className="hidden desk:flex desk:w-64 desk:flex-shrink-0 desk:flex-col desk:space-y-2"
        >
          {missions.map((mission) => (
            <MissionCard
              key={mission.id}
              mission={mission}
              isActive={selectedMission?.id === mission.id}
              onClick={() => selectMission(mission)}
            />
          ))}
        </div>

        {/* Big goals for selected mission (right) */}
        <div className="flex-1 space-y-4">
          {actionError && (
            <p role="alert" className="text-sm text-danger">{actionError}</p>
          )}

          {statusMessage && (
            <p role="status" aria-live="polite" aria-atomic="true" className="text-sm text-accent">
              {statusMessage}
            </p>
          )}

          {selectedMission && (
            <section aria-labelledby="selected-mission-title" className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 max-w-2xl">
                  <span className="inline-flex items-center gap-1.5 text-sm text-text-secondary">
                    <Compass aria-hidden="true" size={14} strokeWidth={1.5} className="text-accent" />
                    {selectedMission.category}
                  </span>
                  <h3
                    id="selected-mission-title"
                    className="mt-1 text-balance text-xl font-semibold tracking-tight text-text"
                  >
                    {selectedMission.title}
                  </h3>
                  {selectedMission.description && (
                    <p className="mt-1 max-w-prose text-pretty text-sm text-text-secondary">
                      {selectedMission.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <IconButton
                    label={`Edit mission: ${selectedMission.title}`}
                    onClick={() => {
                      setEditingMission(selectedMission);
                      setShowMissionForm(true);
                    }}
                    icon={<Pencil aria-hidden="true" size={16} strokeWidth={1.5} />}
                  />
                  <Button onClick={() => { setEditingGoal(null); setShowGoalForm(true); }}>
                    <Plus aria-hidden="true" size={14} strokeWidth={1.5} /> New Goal
                  </Button>
                </div>
              </div>
            </section>
          )}

          {showMissionForm && (
            <Card variant="elevated" className="motion-inline-form-enter">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-text">
                  {editingMission ? "Edit Mission" : "New Mission"}
                </h3>
                <div className="flex items-center gap-1">
                  {editingMission && (
                    <Button
                      variant="ghost"
                      className="text-danger"
                      onClick={() => {
                        const summary = missions.find((mission) => mission.id === editingMission.id);
                        if ((summary?.goal_count ?? 0) > 0) {
                          setActionError("Move or delete this mission's goals before deleting it. Edit a goal to change its mission.");
                          return;
                        }
                        setActionError(null);
                        setMissionPendingDelete(editingMission);
                      }}
                    >
                      <Trash2 aria-hidden="true" size={14} strokeWidth={1.5} /> Delete mission
                    </Button>
                  )}
                  <IconButton
                    label="Close mission form"
                    onClick={() => { setShowMissionForm(false); setEditingMission(null); }}
                    icon={<X aria-hidden="true" size={18} />}
                  />
                </div>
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
                missions={missions}
                defaultMissionId={selectedMission?.id ?? null}
                onSave={handleSaveGoal}
                onCancel={() => { setShowGoalForm(false); setEditingGoal(null); }}
              />
            </Card>
          )}

          {goalLoadError && (
            <LoadErrorNotice message={goalLoadError} onRetry={() => void loadBigGoals(selectedMission)} />
          )}
          {goalLoading && selectedMission && (
            <div
              role="status"
              aria-label={`Loading goals for ${selectedMission.title}`}
              className="space-y-3"
            >
              <span className="sr-only">Loading goals for {selectedMission.title}.</span>
              <SkeletonCard />
            </div>
          )}
          {!goalLoadError && !goalLoading && bigGoals.length === 0 && !showGoalForm && selectedMission && (
            <p className="py-8 text-center text-text-tertiary">No goals yet for this mission. Add one to get started.</p>
          )}
          {!goalLoadError && !goalLoading && bigGoals.map((g) => (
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
            await Promise.all([loadBigGoals(selectedMission), loadMissions(selectedMission?.id)]);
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
