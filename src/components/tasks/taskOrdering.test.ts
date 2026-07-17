import { describe, expect, it } from "vitest";
import type { Task } from "../../db/types";
import { mergeReorderedTaskGroup } from "./taskOrdering";

function task(id: number, title: string): Task {
  return {
    id,
    title,
    notes: "",
    due_date: null,
    due_time: null,
    completed: 0,
    completed_at: null,
    created_at: "2026-07-17T00:00:00Z",
    project_id: null,
    goal_id: null,
    reminder_at: null,
    reminder_sent: 0,
    recurrence_rule: null,
    tags: "[]",
    sort_order: id - 1,
    kanban_status: "todo",
    recurrence_source_task_id: null,
  };
}

describe("mergeReorderedTaskGroup", () => {
  it("reorders one group without dropping or moving other groups", () => {
    const overdueA = task(1, "Overdue A");
    const someday = task(2, "Someday");
    const overdueB = task(3, "Overdue B");
    const upcoming = task(4, "Upcoming");

    expect(
      mergeReorderedTaskGroup(
        [overdueA, someday, overdueB, upcoming],
        [overdueB, overdueA],
      ),
    ).toEqual([overdueB, someday, overdueA, upcoming]);
  });

  it("returns the original sequence when the reordered group is empty", () => {
    const allTasks = [task(1, "A"), task(2, "B")];
    expect(mergeReorderedTaskGroup(allTasks, [])).toEqual(allTasks);
  });
});
