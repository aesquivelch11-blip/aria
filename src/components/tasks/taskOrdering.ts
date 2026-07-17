import type { Task } from "../../db/types";

export function mergeReorderedTaskGroup(
  allTasks: Task[],
  reorderedGroup: Task[],
): Task[] {
  if (reorderedGroup.length === 0) return allTasks;

  const reorderedIds = new Set(reorderedGroup.map((task) => task.id));
  let reorderedIndex = 0;

  return allTasks.map((task) => {
    if (!reorderedIds.has(task.id)) return task;
    const replacement = reorderedGroup[reorderedIndex];
    reorderedIndex += 1;
    return replacement;
  });
}
