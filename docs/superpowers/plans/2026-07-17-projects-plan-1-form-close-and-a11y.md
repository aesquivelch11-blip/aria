# Projects Plan 1: Form Close Integrity + Form Accessibility

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The project form's X-close button routes through the same discard-confirmation flow as Cancel (no silent data loss), and the form's inputs get visible keyboard focus, associated labels, and a visible save-shortcut hint.

**Architecture:** `ProjectForm` already owns a `dirty` flag and a `requestDiscard` function (from `useDiscardConfirmation`). We expose `requestDiscard` to the parent via an optional ref prop, and `ProjectsView`'s X button calls it instead of force-closing. Separately, we fix `ProjectForm`'s input styling (a `focus:outline-none` class currently defeats the app's global focus outline) and add `htmlFor`/`id` label association.

**Tech Stack:** React 18 + TypeScript, Tailwind CSS 4, Vitest + @testing-library/react (jsdom). Repo root: `C:\Users\aesqu\projects\Life-tracker`. Windows / PowerShell.

## Global Constraints

- Prefix every shell command with `rtk` (e.g. `rtk npx vitest run <file>`). If `rtk` is not found, run the command without it.
- Do not modify any files other than the ones listed in each task.
- Never use `transition-all`, `focus-visible:ring`, or color classes that don't map to a `--color-*` token in `src/index.css` — `npm run check:ui-patterns` fails the build on these.
- The app's focus ring is global (`src/index.css:118-127` gives every `input:focus-visible` etc. a 2px accent outline). Components must NOT add their own rings or remove the outline.
- All motion must use the token durations 120/180/220ms via CSS vars (`--motion-duration-fast/base/slow`).
- Run tests with: `rtk npx vitest run <path>` from the repo root.

---

### Task 1: ProjectForm accessibility (labels, focus ring, shortcut hint)

**Files:**
- Modify: `src\components\projects\ProjectForm.tsx`
- Create (test): `src\components\projects\ProjectForm.test.tsx`

**Interfaces:**
- Consumes: existing `ProjectForm` props (`initial`, `goals`, `onSave`, `onCancel`).
- Produces: same component; no API change in this task. Task 2 adds a prop to this same file.

- [ ] **Step 1: Write the failing tests**

Create `src\components\projects\ProjectForm.test.tsx` with exactly:

```tsx
import type { ComponentProps } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProjectForm } from "./ProjectForm";

function renderForm(extra: Partial<ComponentProps<typeof ProjectForm>> = {}) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(
    <ProjectForm
      goals={[{ id: 1, title: "Health" }]}
      onSave={onSave}
      onCancel={onCancel}
      {...extra}
    />,
  );
  return { onSave, onCancel };
}

describe("ProjectForm accessibility", () => {
  it("associates every label with its field", () => {
    renderForm();
    expect(screen.getByLabelText("Name").tagName).toBe("INPUT");
    expect(screen.getByLabelText("Description").tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText("Linked Goal").tagName).toBe("SELECT");
  });

  it("does not strip the global focus outline from inputs", () => {
    renderForm();
    expect(screen.getByLabelText("Name").className).not.toContain("focus:outline-none");
  });

  it("shows the save-shortcut hint", () => {
    renderForm();
    expect(screen.getByText("Ctrl+Enter saves")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `rtk npx vitest run src/components/projects/ProjectForm.test.tsx`
Expected: 3 FAIL — `getByLabelText` throws (labels not associated), className contains `focus:outline-none`, hint text not found.

- [ ] **Step 3: Implement**

Replace the entire contents of `src\components\projects\ProjectForm.tsx` with:

```tsx
import { useId, useState } from "react";
import { Button } from "../ui/Button";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import type { Project } from "../../db/types";

export interface ProjectFormData {
  name: string;
  description: string;
  goal_id: number | null;
}

interface ProjectFormProps {
  initial?: Project | null;
  goals: { id: number; title: string }[];
  onSave: (data: ProjectFormData) => void;
  onCancel: () => void;
}

export function ProjectForm({ initial, goals, onSave, onCancel }: ProjectFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [goalId, setGoalId] = useState(initial?.goal_id?.toString() ?? "");
  const fieldId = useId();

  const dirty = name !== (initial?.name ?? "")
    || description !== (initial?.description ?? "")
    || goalId !== (initial?.goal_id?.toString() ?? "");

  const { requestDiscard, discardDialog } = useDiscardConfirmation({ dirty, onDiscard: onCancel });

  const inputClass = "w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-tertiary focus:border-accent";
  const labelClass = "mb-1 block text-xs font-medium text-text-secondary";

  const handleSave = () => {
    if (!name.trim()) return;
    onSave({ name: name.trim(), description, goal_id: goalId ? parseInt(goalId) : null });
  };

  return (
    <div className="space-y-4">
      {discardDialog}
      <div>
        <label htmlFor={`${fieldId}-name`} className={labelClass}>Name</label>
        <input id={`${fieldId}-name`} type="text" value={name} onChange={(e) => setName(e.target.value)} autoFocus
          placeholder="Project name" className={inputClass}
          onKeyDown={(e) => { if (e.key === "Enter" && e.ctrlKey) handleSave(); }} />
      </div>
      <div>
        <label htmlFor={`${fieldId}-description`} className={labelClass}>Description</label>
        <textarea id={`${fieldId}-description`} value={description} onChange={(e) => setDescription(e.target.value)}
          placeholder="What is this project about?" rows={3} className={inputClass} />
      </div>
      <div>
        <label htmlFor={`${fieldId}-goal`} className={labelClass}>Linked Goal</label>
        <select id={`${fieldId}-goal`} value={goalId} onChange={(e) => setGoalId(e.target.value)} className={inputClass}>
          <option value="">None</option>
          {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-2">
        <p className="mr-auto text-xs text-text-tertiary">Ctrl+Enter saves</p>
        <Button variant="ghost" onClick={requestDiscard}>Cancel</Button>
        <Button onClick={handleSave} disabled={!name.trim()}>Save</Button>
      </div>
    </div>
  );
}
```

Three deliberate changes from the previous version: (1) `focus:outline-none` removed from `inputClass` so the global `input:focus-visible` outline in `src/index.css` applies; (2) every label has `htmlFor` paired with a `useId`-derived input `id`; (3) the footer row gains the `Ctrl+Enter saves` hint pushed left with `mr-auto` (footer class changed from `flex justify-end gap-2` to `flex items-center gap-2`).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `rtk npx vitest run src/components/projects/ProjectForm.test.tsx`
Expected: 3 PASS.

- [ ] **Step 5: Commit**

```bash
rtk git add src/components/projects/ProjectForm.tsx src/components/projects/ProjectForm.test.tsx
rtk git commit -m "fix(projects): label association, global focus ring, save-shortcut hint in ProjectForm"
```

---

### Task 2: Route the X-close through the discard-confirmation flow

**Files:**
- Modify: `src\components\projects\ProjectForm.tsx` (as written in Task 1)
- Modify: `src\components\projects\ProjectForm.test.tsx`
- Modify: `src\views\ProjectsView.tsx`
- Modify: `src\views\ProjectsView.test.tsx`

**Interfaces:**
- Consumes: `requestDiscard` from `useDiscardConfirmation` (already inside `ProjectForm`).
- Produces: new optional prop on `ProjectForm`: `requestDiscardRef?: MutableRefObject<(() => void) | null>`. While the form is mounted, `requestDiscardRef.current` is a function that runs the discard flow (immediate `onCancel` when clean, confirmation dialog when dirty). On unmount it is reset to `null`.

- [ ] **Step 1: Write the failing tests**

Append to `src\components\projects\ProjectForm.test.tsx` (inside the same file, after the existing `describe` block):

```tsx
describe("ProjectForm requestDiscardRef", () => {
  it("closes immediately via the ref when the form is clean", () => {
    const ref = { current: null as (() => void) | null };
    const { onCancel } = renderForm({ requestDiscardRef: ref });
    expect(ref.current).not.toBeNull();
    ref.current!();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Discard changes?")).not.toBeInTheDocument();
  });

  it("asks for confirmation via the ref when the form is dirty", () => {
    const ref = { current: null as (() => void) | null };
    const { onCancel } = renderForm({ requestDiscardRef: ref });
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Draft" } });
    ref.current!();
    expect(screen.getByText("Discard changes?")).toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
```

In `src\views\ProjectsView.test.tsx`, replace the existing `ProjectForm` mock (currently at lines 24-31, the `vi.mock("../components/projects/ProjectForm", ...)` block) with:

```tsx
const requestDiscardSpy = vi.hoisted(() => vi.fn());
vi.mock("../components/projects/ProjectForm", () => ({
  ProjectForm: ({ initial, onSave, requestDiscardRef }: { initial?: any; onSave: (data: any) => void; requestDiscardRef?: { current: (() => void) | null } }) => {
    if (requestDiscardRef) requestDiscardRef.current = requestDiscardSpy;
    return (
      <div>
        Project form{initial ? ` (editing: ${initial.name})` : ""}
        <button type="button" onClick={() => onSave({ name: "Updated", description: "", goal_id: null, tags: [] })}>Save</button>
      </div>
    );
  },
}));
```

Then add this test inside the `describe("ProjectsView project management", ...)` block:

```tsx
it("routes the form's X button through the form's discard flow", async () => {
  render(<ProjectsView />);
  fireEvent.click(await screen.findByRole("button", { name: "New Project" }));
  fireEvent.click(screen.getByRole("button", { name: "Close project form" }));
  expect(requestDiscardSpy).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/Project form/)).toBeInTheDocument();
});
```

(The last assertion proves the X button no longer force-closes the form — closing now only happens through the discard flow.)

- [ ] **Step 2: Run the tests to verify they fail**

Run: `rtk npx vitest run src/components/projects/ProjectForm.test.tsx src/views/ProjectsView.test.tsx`
Expected: the two new `requestDiscardRef` tests FAIL (`ref.current` is null — prop doesn't exist yet) and the new X-button test FAILS (`requestDiscardSpy` never called). All pre-existing tests still PASS.

- [ ] **Step 3: Implement in ProjectForm**

In `src\components\projects\ProjectForm.tsx`:

Change the react import line to:

```tsx
import { useEffect, useId, useState, type MutableRefObject } from "react";
```

Add to `ProjectFormProps`:

```tsx
  requestDiscardRef?: MutableRefObject<(() => void) | null>;
```

Change the function signature to destructure it:

```tsx
export function ProjectForm({ initial, goals, onSave, onCancel, requestDiscardRef }: ProjectFormProps) {
```

Directly after the `const { requestDiscard, discardDialog } = useDiscardConfirmation(...)` line, add:

```tsx
  useEffect(() => {
    if (!requestDiscardRef) return;
    requestDiscardRef.current = requestDiscard;
    return () => { requestDiscardRef.current = null; };
  }, [requestDiscard, requestDiscardRef]);
```

- [ ] **Step 4: Implement in ProjectsView**

In `src\views\ProjectsView.tsx`:

The file already imports `useRef` (line 1). Add near the other state declarations (after line 37, `const [deleteBusy, ...]`):

```tsx
  const requestFormDiscardRef = useRef<(() => void) | null>(null);
```

Replace the X `IconButton` (line 153, `<IconButton label="Close project form" onClick={() => { setShowForm(false); setEditingProject(null); }} icon={<X size={18} />} />`) with:

```tsx
            <IconButton
              label="Close project form"
              onClick={() => {
                if (requestFormDiscardRef.current) requestFormDiscardRef.current();
                else { setShowForm(false); setEditingProject(null); }
              }}
              icon={<X size={18} />}
            />
```

Add the prop to the `<ProjectForm ... />` element (lines 155-160):

```tsx
          <ProjectForm
            initial={editingProject}
            goals={goals}
            onSave={handleSave}
            onCancel={() => { setShowForm(false); setEditingProject(null); }}
            requestDiscardRef={requestFormDiscardRef}
          />
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `rtk npx vitest run src/components/projects/ProjectForm.test.tsx src/views/ProjectsView.test.tsx`
Expected: ALL PASS (5 in ProjectForm.test, all pre-existing + 1 new in ProjectsView.test).

- [ ] **Step 6: Full check and commit**

Run: `rtk npm run test:run`
Expected: full suite PASS. If unrelated tests fail, report the failure — do not fix unrelated tests in this plan.

```bash
rtk git add src/components/projects/ProjectForm.tsx src/components/projects/ProjectForm.test.tsx src/views/ProjectsView.tsx src/views/ProjectsView.test.tsx
rtk git commit -m "fix(projects): route form X-close through discard confirmation"
```
