import { useCallback, useEffect, useRef, useState } from "react";
import * as tasksRepo from "../db/repositories/tasks";
import type { Task } from "../db/types";

type TaskUpdater = (updater: (tasks: Task[]) => Task[]) => void;

interface UseTaskCompletionOptions {
  updateTasks: TaskUpdater;
  onSettled: (taskId: number) => void | Promise<void>;
  onError: (task: Task) => void;
  allowUncomplete?: boolean;
}

export function useTaskCompletion({
  updateTasks,
  onSettled,
  onError,
  allowUncomplete = true,
}: UseTaskCompletionOptions) {
  const [pendingTaskIds, setPendingTaskIds] = useState<Set<number>>(
    () => new Set(),
  );
  const timersRef = useRef<Map<number, number>>(new Map());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const toggleTask = useCallback(
    async (task: Task) => {
      const { id } = task;
      const completing = task.completed === 0;
      if ((!allowUncomplete && !completing) || pendingTaskIds.has(id)) return;

      setPendingTaskIds((current) => new Set(current).add(id));
      updateTasks((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                completed: completing ? 1 : 0,
                completed_at: completing ? new Date().toISOString() : null,
              }
            : item,
        ),
      );

      try {
        if (completing) await tasksRepo.completeTask(id);
        else await tasksRepo.uncompleteTask(id);
        const timer = window.setTimeout(() => {
          timersRef.current.delete(id);
          setPendingTaskIds((current) => {
            const next = new Set(current);
            next.delete(id);
            return next;
          });
          void onSettled(id);
        }, 220);
        timersRef.current.set(id, timer);
      } catch (error) {
        updateTasks((current) =>
          current.map((item) =>
            item.id === id
              ? {
                  ...item,
                  completed: task.completed,
                  completed_at: task.completed_at,
                }
              : item,
          ),
        );
        setPendingTaskIds((current) => {
          const next = new Set(current);
          next.delete(id);
          return next;
        });
        onError(task);
        console.error("Task toggle failed:", error);
      }
    },
    [allowUncomplete, onError, onSettled, pendingTaskIds, updateTasks],
  );

  return { pendingTaskIds, toggleTask };
}
