# Plan 3 — Core Entity Deletion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add safe, visible hard-delete flows for notes and tasks, and harden the existing project-delete flow against duplicate actions and misleading consequences.

**Architecture:** Keep repository hard-delete functions unchanged and coordinate deletion in owning views. Extend the shared confirmation dialog with controlled busy state, add an autosave cancellation barrier for note deletion, and expose task deletion only inside task edit forms. Keep project children by relying on existing `ON DELETE SET NULL` foreign keys.

**Tech Stack:** React 18, TypeScript, Vitest, Testing Library, SQLite repositories, existing Aria UI primitives.

## Global Constraints

- Execute after Plans 1 and 2.
- Work from `C:\Users\aesqu\projects\Life-tracker`.
- Prefix every shell command and command-chain segment with `rtk`.
- Preserve pre-existing dirty files. Never run reset, checkout, clean, or `git add .`.
- Deletion is permanent; every delete requires `ConfirmDialog`.
- Do not add trash, undo, soft-delete columns, or archive states.
- Delete controls must be visible, labeled, keyboard-accessible, and never hover-only.
- Disable confirm/cancel/overlay/Escape while a delete is in flight.
- A failed delete keeps the entity visible and shows an actionable `role="alert"` message.
- Note delete location: note editor header.
- Task delete location: edit form footer; never show delete for a new unsaved task.
- Project delete location remains project detail header.
- Project deletion keeps tasks and linked notes; both become unassigned.
- Goal hierarchy deletion is Plan 4; do not touch goal files here.

---

## File Map

- Modify `src/components/ui/ConfirmDialog.tsx` and test — busy behavior.
- Modify `src/lib/noteAutosave.ts` and test — cancel pending writes and wait for in-flight writes.
- Modify `src/views/NotesView.tsx` and test — note delete flow.
- Modify `src/components/tasks/TaskForm.tsx` and test — edit-only delete control.
- Modify `src/views/TasksView.tsx` and test — task delete orchestration.
- Modify `src/components/projects/ProjectDetail.tsx` and test — project-owned task deletion.
- Modify `src/views/ProjectsView.tsx` and test — project delete busy/error copy.

### Task 1: Add controlled busy state to ConfirmDialog

**Files:**
- Modify: `src/components/ui/ConfirmDialog.tsx`
- Modify: `src/components/ui/ConfirmDialog.test.tsx`

**Interfaces:**
- Consumes: existing dialog props.
- Produces: optional `busy?: boolean`; busy dialog blocks cancellation and duplicate confirmation.

- [ ] **Step 1: Add failing busy-state test**

Append to `src/components/ui/ConfirmDialog.test.tsx`:

```tsx
it("blocks duplicate confirmation and cancellation while busy", () => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog
      open
      busy
      title="Delete note?"
      confirmLabel="Delete note"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  );

  const confirm = screen.getByRole("button", { name: "Deleting…" });
  const cancel = screen.getByRole("button", { name: "Cancel" });
  expect(confirm).toBeDisabled();
  expect(cancel).toBeDisabled();

  fireEvent.click(confirm);
  fireEvent.click(cancel);
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  fireEvent.mouseDown(screen.getByRole("dialog").parentElement!);

  expect(onConfirm).not.toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run and verify failure**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx
```

Expected: FAIL because `busy` is not a valid prop and the confirm label remains `Delete note`.

- [ ] **Step 3: Implement busy behavior**

In `ConfirmDialogProps`, add:

```ts
busy?: boolean;
```

Destructure with default:

```ts
busy = false,
```

Replace the existing `onCancelRef` declaration and its no-dependency synchronization effect with:

```ts
const onCancelRef = useRef(onCancel);
const busyRef = useRef(busy);
useEffect(() => {
  onCancelRef.current = onCancel;
  busyRef.current = busy;
});
```

Do not leave the old one-ref synchronization effect in the file.

Replace the Escape branch inside `handleKeyDown` with:

```ts
if (e.key === "Escape") {
  e.preventDefault();
  e.stopPropagation();
  if (!busyRef.current) onCancelRef.current();
  return;
}
```

Change the backdrop handler to:

```tsx
onMouseDown={() => {
  if (!busy) onCancel();
}}
```

Change the two action buttons to:

```tsx
<Button variant="ghost" ref={cancelRef} onClick={onCancel} disabled={busy}>
  {cancelLabel}
</Button>
<Button variant="danger" onClick={onConfirm} disabled={busy}>
  {busy ? "Deleting…" : confirmLabel}
</Button>
```

Keep the focus-management effect dependent only on `open`:

```ts
}, [open]);
```

Do not call `onCancel` directly or add `busy`/`onCancel` to the focus-management dependency list. The refs keep the key handler current without rerunning focus capture/restoration when a delete enters busy state or a parent creates a new inline callback.

- [ ] **Step 4: Run dialog tests**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```powershell
rtk git add src/components/ui/ConfirmDialog.tsx src/components/ui/ConfirmDialog.test.tsx
rtk git diff --cached --check
rtk git commit -m "fix: lock destructive dialogs while deleting"
```

### Task 2: Add a note-autosave cancellation barrier

**Files:**
- Modify: `src/lib/noteAutosave.ts`
- Modify: `src/lib/noteAutosave.test.ts`

**Interfaces:**
- Consumes: existing `NoteSaveSnapshot`.
- Produces: `NoteAutosaveController.cancel(noteId): Promise<void>`.

- [ ] **Step 1: Add failing cancellation tests**

Append to `src/lib/noteAutosave.test.ts`:

```ts
it("cancels a pending save for the deleted note", async () => {
  vi.useFakeTimers();
  const save = vi.fn().mockResolvedValue(undefined);
  const controller = createNoteAutosaveController(save, 1000);
  controller.schedule({ noteId: 7, title: "Delete me", content: "Draft" });

  await controller.cancel(7);
  await vi.advanceTimersByTimeAsync(1000);

  expect(save).not.toHaveBeenCalled();
});

it("waits for an in-flight save before cancellation resolves", async () => {
  let release!: () => void;
  const save = vi.fn(() => new Promise<void>((resolve) => { release = resolve; }));
  const controller = createNoteAutosaveController(save, 1000);
  controller.schedule({ noteId: 7, title: "Saving", content: "Body" });
  const flush = controller.flush();
  let cancelled = false;
  const cancel = controller.cancel(7).then(() => { cancelled = true; });

  await Promise.resolve();
  expect(cancelled).toBe(false);
  release();
  await flush;
  await cancel;
  expect(cancelled).toBe(true);
});

it("does not cancel a pending save for another note", async () => {
  vi.useFakeTimers();
  const save = vi.fn().mockResolvedValue(undefined);
  const controller = createNoteAutosaveController(save, 1000);
  controller.schedule({ noteId: 8, title: "Keep", content: "Body" });

  await controller.cancel(7);
  await vi.advanceTimersByTimeAsync(1000);

  expect(save).toHaveBeenCalledWith({ noteId: 8, title: "Keep", content: "Body" });
});
```

- [ ] **Step 2: Run and verify missing-method failure**

Run:

```powershell
rtk npm run test:run -- src/lib/noteAutosave.test.ts
```

Expected: FAIL because `cancel` does not exist.

- [ ] **Step 3: Replace autosave controller with serialized implementation**

Replace `src/lib/noteAutosave.ts` with:

```ts
export interface NoteSaveSnapshot {
  noteId: number;
  title: string;
  content: string;
}

export interface NoteAutosaveController {
  schedule(snapshot: NoteSaveSnapshot): void;
  flush(): Promise<void>;
  cancel(noteId: number): Promise<void>;
  dispose(): Promise<void>;
}

export function createNoteAutosaveController(
  save: (snapshot: NoteSaveSnapshot) => Promise<void>,
  delayMs = 1000,
): NoteAutosaveController {
  let pending: NoteSaveSnapshot | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<void> = Promise.resolve();

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const flush = async () => {
    clearTimer();
    const snapshot = pending;
    if (!snapshot) {
      await queue;
      return;
    }
    pending = null;
    const run = queue.then(() => save(snapshot));
    queue = run.catch(() => undefined);
    await run;
  };

  return {
    schedule(snapshot) {
      pending = snapshot;
      clearTimer();
      timer = setTimeout(() => { void flush(); }, delayMs);
    },
    flush,
    async cancel(noteId) {
      if (pending?.noteId === noteId) {
        pending = null;
        clearTimer();
      }
      await queue;
    },
    async dispose() {
      await flush();
      clearTimer();
    },
  };
}
```

Required semantics:

- `cancel` discards only a not-yet-started save for the target note.
- `cancel` waits for any already-started write before the caller deletes the row.
- A failed save does not poison later queued saves.

- [ ] **Step 4: Run autosave tests**

Run:

```powershell
rtk npm run test:run -- src/lib/noteAutosave.test.ts
```

Expected: all existing and new tests PASS.

- [ ] **Step 5: Commit**

Run:

```powershell
rtk git add src/lib/noteAutosave.ts src/lib/noteAutosave.test.ts
rtk git diff --cached --check
rtk git commit -m "fix: cancel note autosave before deletion"
```

### Task 3: Add note deletion to the editor header

**Files:**
- Modify: `src/views/NotesView.tsx`
- Modify: `src/views/NotesView.test.tsx`

**Interfaces:**
- Consumes: `notesRepo.deleteNote`, `autosaveRef.current.cancel`, and `ConfirmDialog.busy`.
- Produces: confirmed note delete with stable failure recovery.

- [ ] **Step 1: Extend mocks and add failing tests**

Add `deleteNote: vi.fn()` to the notes repository mock in `NotesView.test.tsx`. Add to the relevant `beforeEach`:

```ts
vi.mocked(notesRepo.deleteNote).mockResolvedValue(undefined);
```

Append:

```tsx
describe("NotesView deletion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getAllNotes).mockResolvedValue(notes);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
    vi.mocked(notesRepo.deleteNote).mockResolvedValue(undefined);
  });

  it("deletes only after confirmation and clears the active editor", async () => {
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    fireEvent.click(screen.getByRole("button", { name: "Delete note" }));

    expect(notesRepo.deleteNote).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete note permanently" }));

    await waitFor(() => expect(notesRepo.deleteNote).toHaveBeenCalledWith(1));
    expect(screen.getByText("Select a note")).toBeInTheDocument();
  });

  it("does not save a pending draft after deleting its note", async () => {
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    fireEvent.change(screen.getByLabelText("Note content"), {
      target: { value: "Draft that will be deleted" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete note" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete note permanently" }));

    await waitFor(() => expect(notesRepo.deleteNote).toHaveBeenCalledWith(1));
    expect(notesRepo.updateNote).not.toHaveBeenCalledWith(
      1,
      expect.objectContaining({ content_markdown: "Draft that will be deleted" }),
    );
  });

  it("keeps the note visible and reports a failed delete", async () => {
    vi.mocked(notesRepo.deleteNote).mockRejectedValueOnce(new Error("locked"));
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    fireEvent.click(screen.getByRole("button", { name: "Delete note" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete note permanently" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't delete the note. Nothing was changed.",
    );
    expect(screen.getByDisplayValue("First")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run and verify missing-control failure**

Run:

```powershell
rtk npm run test:run -- src/views/NotesView.test.tsx
```

Expected: FAIL because no `Delete note` button exists.

- [ ] **Step 3: Add note delete state and handlers**

In `NotesView.tsx`:

1. Import `Trash2` and `ConfirmDialog`:

```ts
import { ArrowLeft, PenLine, Plus, Trash2, X } from "lucide-react";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
```

2. Add state:

```ts
const [notePendingDelete, setNotePendingDelete] = useState<Note | null>(null);
const [deleteBusy, setDeleteBusy] = useState(false);
const [actionError, setActionError] = useState<string | null>(null);
```

3. Add handler:

```ts
const handleDeleteNote = async () => {
  if (!notePendingDelete) return;
  const target = notePendingDelete;
  setDeleteBusy(true);
  setActionError(null);
  try {
    await autosaveRef.current?.cancel(target.id);
    await notesRepo.deleteNote(target.id);
    setNotes((current) => current.filter((note) => note.id !== target.id));
    if (activeNote?.id === target.id) {
      setActiveNote(null);
      setTitle("");
      setContent("");
      setShowMobileEditor(false);
    }
    setNotePendingDelete(null);
  } catch {
    setActionError("Couldn't delete the note. Nothing was changed.");
    setNotePendingDelete(null);
  } finally {
    setDeleteBusy(false);
  }
};
```

- [ ] **Step 4: Add visible control, error, and dialog**

In the active-note header, immediately before `Close note`, add:

```tsx
<IconButton
  label="Delete note"
  variant="danger"
  onClick={() => setNotePendingDelete(activeNote)}
  icon={<Trash2 size={18} />}
/>
```

Render this alert above the outer Notes workspace:

```tsx
{actionError && (
  <p role="alert" className="mx-auto mb-3 max-w-7xl text-sm text-danger">
    {actionError}
  </p>
)}
```

Because JSX needs one parent, wrap alert + workspace + dialog in a fragment. Render after the workspace:

```tsx
<ConfirmDialog
  open={notePendingDelete !== null}
  busy={deleteBusy}
  title="Delete this note?"
  message="This permanently deletes the note. This cannot be undone."
  confirmLabel="Delete note permanently"
  cancelLabel="Keep note"
  onConfirm={() => void handleDeleteNote()}
  onCancel={() => {
    if (!deleteBusy) setNotePendingDelete(null);
  }}
/>
```

- [ ] **Step 5: Run note tests**

Run:

```powershell
rtk npm run test:run -- src/lib/noteAutosave.test.ts src/views/NotesView.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit**

Run:

```powershell
rtk git add src/views/NotesView.tsx src/views/NotesView.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: delete notes from the editor"
```

### Task 4: Expose delete only in task edit forms

**Files:**
- Modify: `src/components/tasks/TaskForm.tsx`
- Modify: `src/components/tasks/TaskForm.test.tsx`

**Interfaces:**
- Consumes: `initialTask` to distinguish edit from create.
- Produces: optional `onDelete?: () => void`; visible only when both `initialTask` and `onDelete` exist.

- [ ] **Step 1: Add failing TaskForm tests**

Append to `src/components/tasks/TaskForm.test.tsx`:

```tsx
it("shows delete only for an existing task", () => {
  const onDelete = vi.fn();
  const existingTask: Task = {
    id: 1,
    title: "Existing task",
    notes: "",
    due_date: null,
    due_time: null,
    completed: 0,
    completed_at: null,
    created_at: "2026-07-16T00:00:00Z",
    project_id: null,
    goal_id: null,
    reminder_at: null,
    reminder_sent: 0,
    recurrence_rule: null,
    tags: "[]",
    sort_order: 0,
    kanban_status: "todo",
    recurrence_source_task_id: null,
  };
  const { rerender } = render(
    <TaskForm
      initialTask={existingTask}
      projects={[]}
      goals={[]}
      tagSuggestions={[]}
      onSave={vi.fn()}
      onCancel={vi.fn()}
      onDelete={onDelete}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Delete task" }));
  expect(onDelete).toHaveBeenCalledTimes(1);

  rerender(
    <TaskForm
      projects={[]}
      goals={[]}
      tagSuggestions={[]}
      onSave={vi.fn()}
      onCancel={vi.fn()}
      onDelete={onDelete}
    />,
  );
  expect(screen.queryByRole("button", { name: "Delete task" })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run and verify prop failure**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx
```

Expected: FAIL because `onDelete` is not a TaskForm prop.

- [ ] **Step 3: Add edit-only delete control**

Add to `TaskFormProps`:

```ts
onDelete?: () => void;
```

Destructure `onDelete`. Import `Trash2` from `lucide-react`. In the form footer, use:

```tsx
<div className="flex items-center justify-between gap-3">
  <div>
    {initialTask && onDelete && (
      <Button type="button" variant="ghost" className="text-danger" onClick={onDelete}>
        <Trash2 size={14} strokeWidth={1.5} /> Delete task
      </Button>
    )}
  </div>
  <div className="flex justify-end gap-2">
    <Button type="button" variant="ghost" onClick={requestDiscard}>Cancel</Button>
    <Button type="submit" disabled={!title.trim()}>Save Task</Button>
  </div>
</div>
```

Replace the existing footer buttons; do not render duplicate Cancel/Save controls. `requestDiscard`, the disabled state, and the exact `Save Task` label preserve the current form’s dirty-state protection and tests.

- [ ] **Step 4: Run TaskForm tests and commit**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx
rtk git add src/components/tasks/TaskForm.tsx src/components/tasks/TaskForm.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: expose task deletion while editing"
```

Expected: test PASS and commit succeeds.

### Task 5: Wire task deletion in TasksView and ProjectDetail

**Files:**
- Modify: `src/views/TasksView.tsx`
- Modify: `src/views/TasksView.test.tsx`
- Modify: `src/components/projects/ProjectDetail.tsx`
- Modify: `src/components/projects/ProjectDetail.test.tsx`

**Interfaces:**
- Consumes: `TaskForm.onDelete`, `tasksRepo.deleteTask`, `ConfirmDialog.busy`.
- Produces: identical delete behavior in global Tasks and project-owned task editing.

- [ ] **Step 1: Add failing TasksView deletion test**

The existing task repository mock already includes `deleteTask`. Replace the `TaskForm` mock in `src/views/TasksView.test.tsx` with:

```tsx
vi.mock("../components/tasks/TaskForm", () => ({
  TaskForm: ({
    initialTask,
    onDelete,
  }: {
    initialTask: { title: string } | null;
    onDelete?: () => void;
  }) => (
    <div>
      Task form for: {initialTask?.title ?? "new"}
      {onDelete && (
        <button type="button" onClick={onDelete}>Delete task</button>
      )}
    </div>
  ),
}));
```

Append this test:

```tsx
it("confirms deletion of the task being edited", async () => {
  vi.mocked(tasksRepo.getAllTasks).mockResolvedValue([sampleTask]);
  vi.mocked(tasksRepo.getAllTags).mockResolvedValue([]);
  vi.mocked(tasksRepo.deleteTask).mockResolvedValue(undefined);
  render(<TasksView />);

  fireEvent.click(await screen.findByRole("button", { name: "Open task: Deep-linked task" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete task" }));
  expect(tasksRepo.deleteTask).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Delete task permanently" }));
  await waitFor(() => expect(tasksRepo.deleteTask).toHaveBeenCalledWith(7));
});
```

- [ ] **Step 2: Add failing ProjectDetail task-delete test**

In `src/components/projects/ProjectDetail.test.tsx`:

1. Add `waitFor` to the Testing Library import.
2. Add imports:

```ts
import type { Task } from "../../db/types";
import * as tasksRepo from "../../db/repositories/tasks";
```

3. Add `deleteTask: vi.fn()` to the existing tasks repository mock.
4. Add this complete fixture after `project`:

```ts
const projectTask: Task = {
  id: 21,
  title: "Project task",
  notes: "",
  due_date: null,
  due_time: null,
  completed: 0,
  completed_at: null,
  created_at: "2026-07-16T00:00:00Z",
  project_id: 1,
  goal_id: null,
  reminder_at: null,
  reminder_sent: 0,
  recurrence_rule: null,
  tags: "[]",
  sort_order: 0,
  kanban_status: "todo",
  recurrence_source_task_id: null,
};
```

5. Append:

```tsx
it("confirms deletion of a project task", async () => {
  vi.mocked(tasksRepo.getTasksByProject).mockResolvedValue([projectTask]);
  vi.mocked(tasksRepo.deleteTask).mockResolvedValue(undefined);
  await renderDetail();

  fireEvent.click(await screen.findByRole("button", { name: "Open task: Project task" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete task" }));
  expect(tasksRepo.deleteTask).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Delete task permanently" }));
  await waitFor(() => expect(tasksRepo.deleteTask).toHaveBeenCalledWith(21));
});
```

- [ ] **Step 3: Run and verify failures**

Run:

```powershell
rtk npm run test:run -- src/views/TasksView.test.tsx src/components/projects/ProjectDetail.test.tsx
```

Expected: FAIL because owning views do not pass `onDelete` or render confirmation dialogs.

- [ ] **Step 4: Wire TasksView**

In `TasksView.tsx`:

1. Import `ConfirmDialog`.
2. Add state:

```ts
const [taskPendingDelete, setTaskPendingDelete] = useState<Task | null>(null);
const [deleteBusy, setDeleteBusy] = useState(false);
const [actionError, setActionError] = useState<string | null>(null);
```

3. Pass to `TaskForm`:

```tsx
onDelete={editingTask ? () => setTaskPendingDelete(editingTask) : undefined}
```

4. Render an alert below the page heading:

```tsx
{actionError && <p role="alert" className="text-sm text-danger">{actionError}</p>}
```

5. Render this dialog once near the end of the view:

```tsx
<ConfirmDialog
  open={taskPendingDelete !== null}
  busy={deleteBusy}
  title="Delete this task?"
  message="This permanently deletes the task. This cannot be undone."
  confirmLabel="Delete task permanently"
  cancelLabel="Keep task"
  onConfirm={async () => {
    if (!taskPendingDelete) return;
    setDeleteBusy(true);
    setActionError(null);
    try {
      await tasksRepo.deleteTask(taskPendingDelete.id);
      setTaskPendingDelete(null);
      setEditingTask(null);
      setShowForm(false);
      await loadData();
    } catch {
      setTaskPendingDelete(null);
      setActionError("Couldn't delete the task. Nothing was changed.");
    } finally {
      setDeleteBusy(false);
    }
  }}
  onCancel={() => {
    if (!deleteBusy) setTaskPendingDelete(null);
  }}
/>
```

- [ ] **Step 5: Wire ProjectDetail with the same semantics**

In `ProjectDetail.tsx`, import `ConfirmDialog` and add:

```ts
const [taskPendingDelete, setTaskPendingDelete] = useState<Task | null>(null);
const [deleteBusy, setDeleteBusy] = useState(false);
const [actionError, setActionError] = useState<string | null>(null);
```

Pass this prop to `TaskForm`:

```tsx
onDelete={editingTask ? () => setTaskPendingDelete(editingTask) : undefined}
```

Render this alert after the project title/description block:

```tsx
{actionError && <p role="alert" className="text-sm text-danger">{actionError}</p>}
```

Render this dialog once near the end of ProjectDetail:

```tsx
<ConfirmDialog
  open={taskPendingDelete !== null}
  busy={deleteBusy}
  title="Delete this task?"
  message="This permanently deletes the task. This cannot be undone."
  confirmLabel="Delete task permanently"
  cancelLabel="Keep task"
  onConfirm={async () => {
    if (!taskPendingDelete) return;
    setDeleteBusy(true);
    setActionError(null);
    try {
      await tasksRepo.deleteTask(taskPendingDelete.id);
      setTaskPendingDelete(null);
      setEditingTask(null);
      setShowForm(false);
      await loadTasks();
    } catch {
      setTaskPendingDelete(null);
      setActionError("Couldn't delete the task. Nothing was changed.");
    } finally {
      setDeleteBusy(false);
    }
  }}
  onCancel={() => {
    if (!deleteBusy) setTaskPendingDelete(null);
  }}
/>
```

Do not delete the project when deleting a task. Do not navigate away from ProjectDetail.

- [ ] **Step 6: Run tests and commit**

Run:

```powershell
rtk npm run test:run -- src/components/tasks/TaskForm.test.tsx src/views/TasksView.test.tsx src/components/projects/ProjectDetail.test.tsx
rtk git add src/views/TasksView.tsx src/views/TasksView.test.tsx src/components/projects/ProjectDetail.tsx src/components/projects/ProjectDetail.test.tsx
rtk git diff --cached --check
rtk git commit -m "feat: confirm task deletion in owning views"
```

Expected: PASS and commit contains only listed files.

### Task 6: Harden project deletion copy and busy state

**Files:**
- Modify: `src/views/ProjectsView.tsx`
- Modify: `src/views/ProjectsView.test.tsx`

**Interfaces:**
- Consumes: Plan 1 foreign keys and `ConfirmDialog.busy`.
- Produces: truthful project consequences and duplicate-action protection.

- [ ] **Step 1: Add failing project consequence test**

Append to `ProjectsView.test.tsx`:

```tsx
it("explains that tasks and notes remain unassigned", async () => {
  render(<ProjectsView onOpenNote={vi.fn()} />);
  fireEvent.click(await screen.findByText("Aria polish"));
  fireEvent.click(screen.getByRole("button", { name: "Delete project" }));

  expect(screen.getByText(
    "Tasks and notes linked to this project will remain and become unassigned.",
  )).toBeInTheDocument();
});
```

- [ ] **Step 2: Run and verify copy failure**

Run:

```powershell
rtk npm run test:run -- src/views/ProjectsView.test.tsx
```

Expected: FAIL because current message mentions only tasks.

- [ ] **Step 3: Add busy state and truthful copy**

Add:

```ts
const [deleteBusy, setDeleteBusy] = useState(false);
```

Change the dialog message to:

```tsx
message="Tasks and notes linked to this project will remain and become unassigned."
```

Pass:

```tsx
busy={deleteBusy}
```

Replace the existing `onConfirm` with:

```tsx
onConfirm={async () => {
  if (!projectPendingDelete) return;
  setDeleteBusy(true);
  try {
    await projectsRepo.deleteProject(projectPendingDelete.id);
    setProjectPendingDelete(null);
    setSelectedProject(null);
    await loadData();
  } catch {
    setProjectPendingDelete(null);
    setActionError("Couldn't delete the project. Nothing was changed.");
  } finally {
    setDeleteBusy(false);
  }
}}
onCancel={() => {
  if (!deleteBusy) setProjectPendingDelete(null);
}}
```

- [ ] **Step 4: Run tests and commit**

Run:

```powershell
rtk npm run test:run -- src/views/ProjectsView.test.tsx src/components/ui/ConfirmDialog.test.tsx
rtk git add src/views/ProjectsView.tsx src/views/ProjectsView.test.tsx
rtk git diff --cached --check
rtk git commit -m "fix: clarify project deletion consequences"
```

Expected: PASS.

### Task 7: Plan 3 final verification

**Files:**
- Verify only

**Interfaces:**
- Consumes: Tasks 1–6.
- Produces: safe core-delete baseline for Plan 4.

- [ ] **Step 1: Run focused delete tests**

Run:

```powershell
rtk npm run test:run -- src/components/ui/ConfirmDialog.test.tsx src/lib/noteAutosave.test.ts src/views/NotesView.test.tsx src/components/tasks/TaskForm.test.tsx src/views/TasksView.test.tsx src/components/projects/ProjectDetail.test.tsx src/views/ProjectsView.test.tsx
```

Expected: all PASS.

- [ ] **Step 2: Run full gates**

Run:

```powershell
rtk npm run build
rtk npm run test:run
rtk npm run check:contrast
rtk npm run check:ui-patterns
```

Expected: all exit 0.

- [ ] **Step 3: Manual destructive-flow check using disposable data**

Run:

```powershell
rtk npm run tauri -- dev
```

Use disposable notes/tasks/projects. Verify:

```text
[ ] Note delete requires confirmation and removes only selected note.
[ ] Typing then deleting does not recreate or update deleted note later.
[ ] Task delete appears in edit form, not new-task form.
[ ] Task delete works from Tasks and Project detail.
[ ] Project delete keeps its tasks and notes but unassigns them.
[ ] Double-clicking Delete while busy sends one repository operation.
[ ] Escape, backdrop, and Cancel do nothing while busy.
[ ] Forced repository failure keeps entity visible and shows exact error.
```

Stop Tauri after verification.

- [ ] **Step 4: Check commits and worktree**

Run:

```powershell
rtk git log --oneline -6
rtk git status --short
```

Expected: six Plan 3 commits and preserved unrelated changes. Do not create an empty verification commit.
