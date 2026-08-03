import { Compass, Pencil, Plus, Target, Trash2 } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { AntiGoalList } from "../components/goals/AntiGoalList";
import { BigGoalCard } from "../components/goals/BigGoalCard";
import {
  BigGoalForm,
  type BigGoalFormData,
} from "../components/goals/BigGoalForm";
import { CheckpointList } from "../components/goals/CheckpointList";
import { MissionCard } from "../components/goals/MissionCard";
import {
  MissionForm,
  type MissionFormData,
} from "../components/goals/MissionForm";
import { RitualLauncher } from "../components/goals/rituals/RitualLauncher";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import { Button } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { IconButton } from "../components/ui/IconButton";
import { InlineForm } from "../components/ui/InlineForm";
import { SelectInput } from "../components/ui/InputField";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import { SkeletonCard } from "../components/ui/Skeleton";
import * as bigGoalsRepo from "../db/repositories/big_goals";
import * as checkpointsRepo from "../db/repositories/checkpoint_goals";
import * as missionsRepo from "../db/repositories/missions";
import type { BigGoal, Mission } from "../db/types";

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

const SELECTED_MISSION_STORAGE_KEY = "aria-goals-selected-mission-id";

export function GoalsView({
  initialTarget,
  onInitialTargetHandled,
}: {
  initialTarget?: GoalSearchTarget | null;
  onInitialTargetHandled?: () => void;
} = {}) {
  const [missions, setMissions] = useState<MissionSummary[]>([]);
  const [selectedMission, setSelectedMission] = useState<MissionSummary | null>(
    null,
  );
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
  const [missionPendingDelete, setMissionPendingDelete] =
    useState<Mission | null>(null);
  const [missionDeleteBusy, setMissionDeleteBusy] = useState(false);
  const [goalPendingDelete, setGoalPendingDelete] =
    useState<GoalSummary | null>(null);
  const [goalDeleteBusy, setGoalDeleteBusy] = useState(false);
  const [goalLoading, setGoalLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const goalRequestIdRef = useRef(0);

  const loadMissions = useCallback(
    async (preferredMissionId?: number): Promise<MissionSummary[] | null> => {
      setMissionLoadError(null);
      try {
        const nextMissions = await missionsRepo.getMissionsWithGoalCount();
        setMissions(nextMissions);
        setSelectedMission((current) => {
          const preferred =
            preferredMissionId == null
              ? null
              : (nextMissions.find(
                  (mission) => mission.id === preferredMissionId,
                ) ?? null);
          if (preferred) return preferred;
          if (current) {
            const preserved = nextMissions.find(
              (mission) => mission.id === current.id,
            );
            if (preserved) return preserved;
          }
          const storedId = Number.parseInt(
            localStorage.getItem(SELECTED_MISSION_STORAGE_KEY) ?? "",
            10,
          );
          const storedMission = Number.isInteger(storedId)
            ? (nextMissions.find((m) => m.id === storedId) ?? null)
            : null;
          return storedMission ?? nextMissions[0] ?? null;
        });
        return nextMissions;
      } catch {
        setMissionLoadError("Couldn't load goals.");
        return null;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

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
      const rows = await bigGoalsRepo.getGoalScreenRows(mission.id);
      if (requestId !== goalRequestIdRef.current) return;
      setBigGoals(rows);
    } catch {
      if (requestId !== goalRequestIdRef.current) return;
      setGoalLoadError(`Couldn't load goals for ${mission.title}.`);
    } finally {
      if (requestId === goalRequestIdRef.current) setGoalLoading(false);
    }
  }, []);

  const refreshSelectedGoalSummary = useCallback(() => {
    if (selectedMission !== null) {
      void loadBigGoals(selectedMission);
    }
  }, [selectedMission, loadBigGoals]);

  const requestGoalDelete = useCallback(
    async (goalId: number) => {
      if (selectedMission === null) return;
      setActionError(null);
      try {
        const rows = await bigGoalsRepo.getGoalScreenRows(selectedMission.id);
        setBigGoals(rows);
        const currentGoal = rows.find((row) => row.id === goalId);
        if (currentGoal) setGoalPendingDelete(currentGoal);
      } catch {
        setActionError("Couldn't delete the goal. Nothing was changed.");
      }
    },
    [selectedMission],
  );

  useEffect(() => {
    void loadMissions();
  }, [loadMissions]);
  useEffect(() => {
    void loadBigGoals(selectedMission);
  }, [loadBigGoals, selectedMission]);

  useEffect(() => {
    if (!statusMessage) return;
    const timeoutId = window.setTimeout(() => setStatusMessage(null), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [statusMessage]);

  useEffect(() => {
    if (selectedMission) {
      localStorage.setItem(
        SELECTED_MISSION_STORAGE_KEY,
        String(selectedMission.id),
      );
    }
  }, [selectedMission]);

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
              : ((await checkpointsRepo.getCheckpointById(initialTarget.id))
                  ?.big_goal_id ?? null);
          const goal =
            goalId != null ? await bigGoalsRepo.getBigGoalById(goalId) : null;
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
    return () => {
      cancelled = true;
    };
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
        const created = refreshed?.find(
          (mission) => mission.id === createdMissionId,
        );
        setStatusMessage(
          `Mission created — now planning ${created?.title ?? data.title}.`,
        );
      }
      setShowMissionForm(false);
      setEditingMission(null);
    } catch {
      setActionError(
        `Couldn't save ${data.title}. Your changes are still here.`,
      );
    }
  };

  const handleSaveGoal = async (data: BigGoalFormData) => {
    setActionError(null);
    try {
      const moved = Boolean(
        editingGoal && editingGoal.mission_id !== data.mission_id,
      );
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
        const destination = missions.find(
          (mission) => mission.id === data.mission_id,
        );
        setStatusMessage(
          `Goal moved to ${destination?.title ?? "its new mission"}.`,
        );
      } else {
        setStatusMessage(editingGoal ? "Goal updated." : "Goal created.");
      }
    } catch {
      setActionError(
        `Couldn't save ${data.title}. Your changes are still here.`,
      );
    }
  };

  const goalDeleteMessage = goalPendingDelete
    ? `This deletes ${goalPendingDelete.checkpoint_count} ${goalPendingDelete.checkpoint_count === 1 ? "milestone" : "milestones"} and ${goalPendingDelete.anti_goal_count} ${goalPendingDelete.anti_goal_count === 1 ? "guardrail" : "guardrails"}, including their daily systems and logs. Tasks and projects are kept and become unlinked.`
    : "";
  const editingGoalIsVisible =
    editingGoal !== null && bigGoals.some((goal) => goal.id === editingGoal.id);

  const missionForm = (
    <InlineForm
      title={editingMission ? "Edit Mission" : "New Mission"}
      closeLabel="Close mission form"
      onClose={() => {
        setShowMissionForm(false);
        setEditingMission(null);
      }}
      headerAction={
        editingMission && (
          <Button
            variant="ghost"
            className="text-danger"
            onClick={() => {
              const summary = missions.find(
                (mission) => mission.id === editingMission.id,
              );
              if ((summary?.goal_count ?? 0) > 0) {
                setActionError(
                  "Move or delete this mission's goals before deleting it. Edit a goal to change its mission.",
                );
                return;
              }
              setActionError(null);
              setMissionPendingDelete(editingMission);
            }}
          >
            <Trash2 aria-hidden="true" size={14} strokeWidth={1.5} /> Delete
            mission
          </Button>
        )
      }
    >
      <MissionForm
        key={editingMission?.id ?? "new"}
        initial={editingMission}
        onSave={handleSaveMission}
        onCancel={() => {
          setShowMissionForm(false);
          setEditingMission(null);
        }}
      />
    </InlineForm>
  );

  const goalForm = (
    <InlineForm
      title={editingGoal ? "Edit Goal" : "New Goal"}
      closeLabel="Close goal form"
      onClose={() => {
        setShowGoalForm(false);
        setEditingGoal(null);
      }}
      headerAction={
        editingGoal && (
          <Button
            variant="ghost"
            className="text-danger"
            onClick={() => {
              if (editingGoal) void requestGoalDelete(editingGoal.id);
            }}
          >
            <Trash2 aria-hidden="true" size={14} strokeWidth={1.5} /> Delete
            goal
          </Button>
        )
      }
    >
      <BigGoalForm
        initial={editingGoal}
        missions={missions}
        defaultMissionId={selectedMission?.id ?? null}
        onSave={handleSaveGoal}
        onCancel={() => {
          setShowGoalForm(false);
          setEditingGoal(null);
        }}
      />
    </InlineForm>
  );

  return (
    <PageContainer width="roomy">
      <PageHeader
        title="Goals"
        action={
          <Button
            variant="secondary"
            onClick={() => {
              setEditingMission(null);
              setShowMissionForm(true);
            }}
          >
            <Plus aria-hidden="true" size={16} strokeWidth={1.5} /> New Mission
          </Button>
        }
      />
      {missionLoadError && (
        <LoadErrorNotice
          message={missionLoadError}
          onRetry={() => void loadMissions()}
        />
      )}
      {!missionLoadError && loading && missions.length === 0 && (
        <SkeletonCard />
      )}
      {!missionLoadError &&
        !loading &&
        missions.length === 0 &&
        !showMissionForm && (
          <EmptyState
            icon={Target}
            title="Define your directions"
            description="Missions are the big areas of your life you want to grow. Start with one or two."
            actionLabel="New mission"
            onAction={() => setShowMissionForm(true)}
          />
        )}

      {showMissionForm && !editingMission && missionForm}

      {actionError && (
        <p role="alert" className="motion-fade-in text-sm text-danger">
          {actionError}
        </p>
      )}

      {statusMessage && (
        <output
          aria-live="polite"
          aria-atomic="true"
          className="motion-fade-in text-sm text-accent"
        >
          {statusMessage}
        </output>
      )}

      <div className="flex flex-col gap-6">
        {missions.length > 0 && (
          <div
            data-testid="goals-workspace"
            className="order-1 flex flex-col gap-6 desk:order-2 desk:flex-row desk:items-start desk:gap-8"
          >
            <div className="desk:hidden">
              <label
                htmlFor="goals-mission-select"
                className="mb-1 block text-xs font-medium text-text-secondary"
              >
                Mission
              </label>
              <SelectInput
                id="goals-mission-select"
                value={selectedMission?.id ?? ""}
                onChange={(event) => {
                  const mission = missions.find(
                    (item) => item.id === Number(event.target.value),
                  );
                  if (mission) selectMission(mission);
                }}
                className="focus:border-accent"
              >
                {missions.map((mission) => (
                  <option key={mission.id} value={mission.id}>
                    {mission.title}
                  </option>
                ))}
              </SelectInput>
            </div>

            <fieldset className="m-0 hidden min-w-0 border-0 p-0 desk:flex desk:w-[var(--layout-rail-compact)] desk:flex-shrink-0 desk:flex-col desk:space-y-2 desk:self-start">
              <legend className="sr-only">Mission selector</legend>
              <div className="mb-1 flex items-center justify-between px-1">
                <span className="text-xs font-medium text-text-secondary">
                  Missions
                </span>
                <span className="text-xs tabular-nums text-text-tertiary">
                  {missions.length}
                </span>
              </div>
              {missions.map((mission) => (
                <MissionCard
                  key={mission.id}
                  mission={mission}
                  isActive={selectedMission?.id === mission.id}
                  onClick={() => selectMission(mission)}
                />
              ))}
            </fieldset>

            {/* Big goals for selected mission (right) */}
            <div className="min-w-0 flex-1 space-y-4">
              {selectedMission && (
                <section
                  aria-labelledby="selected-mission-title"
                  className="motion-fade-in min-w-0 space-y-5"
                >
                  <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0 max-w-2xl">
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary">
                        <Compass
                          aria-hidden="true"
                          size={14}
                          strokeWidth={1.5}
                          className="text-accent"
                        />
                        {selectedMission.category}
                      </span>
                      <h3
                        id="selected-mission-title"
                        className="mt-1 break-words text-balance text-xl font-semibold tracking-tight text-text"
                      >
                        {selectedMission.title}
                      </h3>
                      {selectedMission.description && (
                        <p className="mt-1 max-w-prose break-words text-pretty text-sm text-text-secondary">
                          {selectedMission.description}
                        </p>
                      )}
                    </div>
                    <IconButton
                      label={`Edit mission: ${selectedMission.title}`}
                      onClick={() => {
                        setEditingMission(selectedMission);
                        setShowMissionForm(true);
                      }}
                      icon={
                        <Pencil
                          aria-hidden="true"
                          size={16}
                          strokeWidth={1.5}
                        />
                      }
                    />
                  </div>

                  {showMissionForm && editingMission && missionForm}

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <h4
                      id={`mission-goals-${selectedMission.id}`}
                      className="text-lg font-semibold text-text"
                    >
                      Goals in this direction
                    </h4>
                    <Button
                      className="w-full sm:w-auto"
                      onClick={() => {
                        setEditingGoal(null);
                        setShowGoalForm(true);
                      }}
                    >
                      <Plus aria-hidden="true" size={14} strokeWidth={1.5} />{" "}
                      Add goal
                    </Button>
                  </div>

                  {showGoalForm &&
                    (!editingGoal || !editingGoalIsVisible) &&
                    goalForm}

                  {goalLoadError && (
                    <LoadErrorNotice
                      message={goalLoadError}
                      onRetry={() => void loadBigGoals(selectedMission)}
                    />
                  )}
                  {goalLoading && selectedMission && (
                    <output
                      aria-label={`Loading goals for ${selectedMission.title}`}
                      className="block space-y-3"
                    >
                      <span className="sr-only">
                        Loading goals for {selectedMission.title}.
                      </span>
                      <SkeletonCard />
                    </output>
                  )}
                  {!goalLoadError &&
                    !goalLoading &&
                    bigGoals.length === 0 &&
                    !showGoalForm &&
                    selectedMission && (
                      <EmptyState
                        icon={Target}
                        title="No goals yet"
                        description="Choose one positive outcome that moves this direction forward."
                        actionLabel="Add goal"
                        onAction={() => {
                          setEditingGoal(null);
                          setShowGoalForm(true);
                        }}
                        className="py-8"
                      />
                    )}
                  {!goalLoadError &&
                    !goalLoading &&
                    bigGoals.map((goal) => {
                      const detailsId = `goal-details-${goal.id}`;
                      const expanded = expandedGoalId === goal.id;
                      return (
                        <Fragment key={goal.id}>
                          {showGoalForm &&
                            editingGoal?.id === goal.id &&
                            goalForm}
                          <section
                            aria-labelledby={`goal-title-${goal.id}`}
                            className="overflow-hidden rounded-card border border-border bg-surface"
                          >
                            <BigGoalCard
                              goal={goal}
                              expanded={expanded}
                              detailsId={detailsId}
                              onTogglePlan={() =>
                                setExpandedGoalId(expanded ? null : goal.id)
                              }
                              onEdit={() => {
                                setEditingGoal(goal);
                                setShowGoalForm(true);
                              }}
                            />
                            {expanded && (
                              <div
                                id={detailsId}
                                className="motion-disclosure-enter divide-y divide-border border-t border-border px-card-comfortable"
                              >
                                <section
                                  aria-labelledby={`goal-checkpoints-${goal.id}`}
                                  className="space-y-3 py-5"
                                >
                                  <div>
                                    <h5
                                      id={`goal-checkpoints-${goal.id}`}
                                      className="text-sm font-semibold text-text"
                                    >
                                      Milestones
                                    </h5>
                                    <p className="mt-0.5 text-xs text-text-secondary">
                                      Milestones that show the path forward.
                                    </p>
                                  </div>
                                  <CheckpointList
                                    bigGoalId={goal.id}
                                    goalOptions={bigGoals.map(
                                      ({ id, title }) => ({
                                        id,
                                        title,
                                      }),
                                    )}
                                    onMutation={refreshSelectedGoalSummary}
                                  />
                                </section>
                                <section
                                  aria-labelledby={`goal-guardrails-${goal.id}`}
                                  className="space-y-3 py-5"
                                >
                                  <div>
                                    <h5
                                      id={`goal-guardrails-${goal.id}`}
                                      className="text-sm font-semibold text-text"
                                    >
                                      Guardrails
                                    </h5>
                                    <p className="mt-0.5 text-xs text-text-secondary">
                                      Boundaries that protect what matters while
                                      you pursue this goal.
                                    </p>
                                  </div>
                                  <AntiGoalList
                                    bigGoalId={goal.id}
                                    onMutation={refreshSelectedGoalSummary}
                                  />
                                </section>
                              </div>
                            )}
                          </section>
                        </Fragment>
                      );
                    })}
                </section>
              )}
            </div>
          </div>
        )}
        <div className="order-2 border-t border-border pt-5 desk:order-1 desk:border-b desk:border-t-0 desk:pb-5 desk:pt-0">
          <RitualLauncher />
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
            setExpandedGoalId((current) =>
              current === goalPendingDelete.id ? null : current,
            );
            await Promise.all([
              loadBigGoals(selectedMission),
              loadMissions(selectedMission?.id),
            ]);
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
