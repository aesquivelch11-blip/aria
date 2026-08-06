import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../db/types";
import { useTaskCompletion } from "./useTaskCompletion";

const mocks = vi.hoisted(() => ({
  completeTask: vi.fn(),
  uncompleteTask: vi.fn(),
}));

vi.mock("../db/repositories/tasks", () => mocks);

const task = {
  id: 1,
  title: "Read",
  completed: 0,
  completed_at: null,
} as unknown as Task;

describe("useTaskCompletion", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mocks.completeTask.mockResolvedValue(undefined);
    mocks.uncompleteTask.mockResolvedValue(undefined);
  });

  afterEach(() => vi.useRealTimers());

  it("optimistically completes and settles after the completion delay", async () => {
    const onSettled = vi.fn();
    let tasks = [task];
    const { result } = renderHook(() =>
      useTaskCompletion({
        updateTasks: (update) => {
          tasks = update(tasks);
        },
        onSettled,
        onError: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.toggleTask(task);
    });
    expect(mocks.completeTask).toHaveBeenCalledWith(1);
    expect(result.current.pendingTaskIds).toContain(1);
    expect(tasks[0].completed).toBe(1);

    act(() => vi.advanceTimersByTime(220));
    expect(result.current.pendingTaskIds).not.toContain(1);
    expect(onSettled).toHaveBeenCalledWith(1);
  });

  it("rolls back and reports a failed mutation", async () => {
    const onError = vi.fn();
    mocks.completeTask.mockRejectedValue(new Error("offline"));
    let tasks = [task];
    const { result } = renderHook(() =>
      useTaskCompletion({
        updateTasks: (update) => {
          tasks = update(tasks);
        },
        onSettled: vi.fn(),
        onError,
      }),
    );

    await act(async () => {
      await result.current.toggleTask(task);
    });
    expect(tasks[0].completed).toBe(0);
    expect(result.current.pendingTaskIds).not.toContain(1);
    expect(onError).toHaveBeenCalledWith(task);
  });

  it("does not uncomplete when configured for Home", async () => {
    const completedTask = { ...task, completed: 1 as const };
    const { result } = renderHook(() =>
      useTaskCompletion({
        updateTasks: vi.fn(),
        onSettled: vi.fn(),
        onError: vi.fn(),
        allowUncomplete: false,
      }),
    );

    await act(async () => {
      await result.current.toggleTask(completedTask);
    });
    expect(mocks.uncompleteTask).not.toHaveBeenCalled();
  });
});
