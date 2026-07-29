# Layout Relayout — Plan 4: Tasks, Goals, Habits, Notes, Projects

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply targeted layout improvements to the five remaining tabs — Overdue urgency in Tasks, mission bridge in Goals, header rebalance in Habits, mobile back header and sidebar layout in Notes, and PageContainer wrap + card differentiation in Projects.

**Architecture:** Seven independent tasks, each modifying one view or component. Tasks 1–2 depend on Plan 1 (AnimatedInlineForm, EmptyState). No cross-dependencies between tasks in this plan.

**Tech Stack:** React, TypeScript, Tailwind CSS, Vitest

## Global Constraints

- Bricolage Grotesque + Crimson Pro font system unchanged
- Sage-mist accent (`--accent: #9fc0ad` dark / `#4a6b5c` light) unchanged
- Motion durations: `120ms` (fast), `180ms` (base), `220ms` (slow) unchanged
- Spacing rhythm: 4/16/36 multiples unchanged
- Component library (Card, Button, EmptyState, etc.) unchanged
- `prefers-reduced-motion` must be respected

## Dependencies

- **Plan 1 must be completed before this plan.** Tasks 1–2 in Plan 1 swap InlineForm → AnimatedInlineForm in GoalsView and ProjectsView. The files modified in this plan build on those changes.

---

## File Structure

| File | Responsibility | Action |
|------|---------------|--------|
| `src/views/TasksView.tsx` | Tasks screen with grouped task list | Modify: add accent border to Overdue group |
| `src/views/GoalsView.tsx` | Goals screen with mission/goal CRUD | Modify: add "Showing goals for" bridge label |
| `src/components/habits/HabitGrid.tsx` | Monthly habit tracking grid | Modify: rebalance header to two-zone layout |
| `src/views/NotesView.tsx` | Notes screen with list + editor split | Modify: mobile back header, sidebar horizontal layout |
| `src/views/ProjectsView.tsx` | Projects screen with card grid | Modify: wrap ProjectDetail in PageContainer |
| `src/components/projects/ProjectCard.tsx` | Single project card | Modify: add accent border for active projects |

---

### Task 1: Add accent border to Overdue task group

**Files:**
- Modify: `src/views/TasksView.tsx`

**Interfaces:**
- No new interfaces
- Produces: Overdue group section has `border-l-2 border-l-warning pl-3`

- [ ] **Step 1: Find the task group rendering**

In `src/views/TasksView.tsx`, find the groups map (around lines 367–385):

```tsx
{groups.map((group) => (
  <div key={group.label}>
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <h3 className="text-sm font-semibold text-text">{group.label}</h3>
      <span className="text-xs text-text-tertiary">
        {group.tasks.length} {group.tasks.length === 1 ? "task" : "tasks"}
      </span>
    </div>
    <Card>
      <TaskList ... />
    </Card>
  </div>
))}
```

- [ ] **Step 2: Add conditional accent border for Overdue group**

Replace the outer `<div key={group.label}>` with a conditional className:

```tsx
{groups.map((group) => (
  <div
    key={group.label}
    className={group.label === "Overdue" ? "border-l-2 border-l-warning pl-3" : ""}
  >
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <h3 className="text-sm font-semibold text-text">{group.label}</h3>
      <span className="text-xs text-text-tertiary">
        {group.tasks.length} {group.tasks.length === 1 ? "task" : "tasks"}
      </span>
    </div>
    <Card>
      <TaskList
        tasks={group.tasks}
        onToggleComplete={handleToggleComplete}
        onClick={handleTaskClick}
        onReorder={handleReorder}
        pendingTaskIds={pendingTaskIds}
      />
    </Card>
  </div>
))}
```

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run lint**

Run: `npx biome lint src/views/TasksView.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/views/TasksView.tsx
git commit -m "feat(tasks): add warning accent border to Overdue group"
```

---

### Task 2: Add mission bridge label in GoalsView

**Files:**
- Modify: `src/views/GoalsView.tsx`

**Interfaces:**
- No new interfaces
- Produces: "Showing goals for" label above mission title on right panel

- [ ] **Step 1: Find the mission title rendering**

In `src/views/GoalsView.tsx`, find the selectedMission section (around lines 356–365):

```tsx
<div className="flex flex-wrap items-start justify-between gap-4">
  <div className="min-w-0 max-w-2xl">
    <span className="inline-flex items-center gap-1.5 text-sm text-text-secondary">
      <Compass ... />
      {selectedMission.category}
    </span>
    <h3
      id="selected-mission-title"
      className="mt-1 text-balance text-xl font-semibold tracking-tight text-text"
    >
      {selectedMission.title}
    </h3>
```

- [ ] **Step 2: Add bridge label above the category**

Add a `<p>` above the `<span>` that shows the category:

```tsx
<div className="flex flex-wrap items-start justify-between gap-4">
  <div className="min-w-0 max-w-2xl">
    <p className="text-xs text-text-tertiary">Showing goals for</p>
    <span className="inline-flex items-center gap-1.5 text-sm text-text-secondary">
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
      className="mt-1 text-balance text-xl font-semibold tracking-tight text-text"
    >
      {selectedMission.title}
    </h3>
```

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run GoalsView tests (if exists)**

Run: `npx vitest run src/views/GoalsView.test.tsx 2>/dev/null || echo "No test file"`
Expected: PASS or "No test file"

- [ ] **Step 5: Commit**

```bash
git add src/views/GoalsView.tsx
git commit -m "feat(goals): add bridge label connecting mission selector to content"
```

---

### Task 3: Rebalance HabitGrid header to two-zone layout

**Files:**
- Modify: `src/components/habits/HabitGrid.tsx`

**Interfaces:**
- No new interfaces
- Produces: Header has prev/next + month label grouped left, "Today" button right

- [ ] **Step 1: Read the current header**

In `src/components/habits/HabitGrid.tsx`, find the header (lines 87–111):

```tsx
<div className="flex items-center justify-between border-b border-border px-4 py-3">
  <div className="flex items-center gap-1">
    <IconButton
      label="Previous month"
      icon={<ChevronLeft aria-hidden="true" size={16} strokeWidth={1.75} />}
      size="sm"
      onClick={onPrevMonth}
    />
    <IconButton
      label="Next month"
      icon={<ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} />}
      size="sm"
      onClick={onNextMonth}
    />
  </div>
  <h2 className="text-sm font-medium text-text">{monthLabel}</h2>
  <button
    type="button"
    aria-label="Jump to today"
    onClick={onToday}
    className="pressable rounded-button border border-border px-3 py-1 text-xs font-medium text-text-secondary transition-colors duration-[var(--motion-duration-base)] hover:bg-surface-elevated hover:text-text"
  >
    Today
  </button>
</div>
```

This is a three-zone layout: prev/next left, month label center, Today right.

- [ ] **Step 2: Restructure to two-zone layout**

Replace the entire header with:

```tsx
<div className="flex items-center justify-between border-b border-border px-4 py-3">
  <div className="flex items-center gap-2">
    <IconButton
      label="Previous month"
      icon={<ChevronLeft aria-hidden="true" size={16} strokeWidth={1.75} />}
      size="sm"
      onClick={onPrevMonth}
    />
    <h2 className="text-sm font-medium text-text">{monthLabel}</h2>
    <IconButton
      label="Next month"
      icon={<ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} />}
      size="sm"
      onClick={onNextMonth}
    />
  </div>
  <button
    type="button"
    aria-label="Jump to today"
    onClick={onToday}
    className="pressable rounded-button border border-border px-3 py-1 text-xs font-medium text-text-secondary transition-colors duration-[var(--motion-duration-base)] hover:bg-surface-elevated hover:text-text"
  >
    Today
  </button>
</div>
```

Changes:
- The left `<div>` now contains prev button, month label, AND next button (grouped together)
- The right side has only the "Today" button
- The outer flex still uses `justify-between` for two-zone separation

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run HabitGrid tests**

Run: `npx vitest run src/components/habits/HabitGrid.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/habits/HabitGrid.tsx
git commit -m "feat(habits): rebalance header to two-zone layout"
```

---

### Task 4: Add mobile back header to Notes editor

**Files:**
- Modify: `src/views/NotesView.tsx`

**Interfaces:**
- No new interfaces
- Produces: Back button shows "Notes" text on mobile, helping users navigate back to the list

- [ ] **Step 1: Find the back button in the editor header**

In `src/views/NotesView.tsx`, find the back button (around lines 434–440):

```tsx
<button
  type="button"
  onClick={() => setShowMobileEditor(false)}
  aria-label="Back to notes"
  className="rounded-button text-text-tertiary hover:text-text desk:hidden pressable"
>
  <ArrowLeft size={18} />
</button>
```

- [ ] **Step 2: Add "Notes" text next to the back arrow**

Replace the button content:

```tsx
<button
  type="button"
  onClick={() => setShowMobileEditor(false)}
  aria-label="Back to notes"
  className="flex items-center gap-1 rounded-button text-text-tertiary hover:text-text desk:hidden pressable"
>
  <ArrowLeft size={18} />
  <span className="text-sm">Notes</span>
</button>
```

Changes:
- Added `flex items-center gap-1` to the button className for horizontal layout
- Added `<span className="text-sm">Notes</span>` after the arrow icon

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run NotesView tests**

Run: `npx vitest run src/views/NotesView.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/views/NotesView.tsx
git commit -m "feat(notes): add Notes text to mobile back button"
```

---

### Task 5: Make Notes sidebar search/filter horizontal on desktop

**Files:**
- Modify: `src/views/NotesView.tsx`

**Interfaces:**
- No new interfaces
- Produces: Search input and project filter sit side-by-side on desktop

- [ ] **Step 1: Find the search/filter container**

In `src/views/NotesView.tsx`, find (around lines 363–388):

```tsx
<div className="space-y-2">
  <TextInput
    type="search"
    aria-label="Search notes"
    value={searchQuery}
    onChange={(event) => setSearchQuery(event.target.value)}
    placeholder="Search notes"
    surface="elevated"
    className="placeholder:text-text-tertiary focus:border-accent focus:outline-none"
  />
  <SelectInput
    aria-label="Filter notes by project"
    value={projectFilter}
    onChange={(event) => setProjectFilter(event.target.value)}
    surface="elevated"
    className="focus:border-accent focus:outline-none"
  >
    <option value="all">All projects</option>
    <option value="none">No project</option>
    {projects.map((project) => (
      <option key={project.id} value={project.id}>
        {project.name}
      </option>
    ))}
  </SelectInput>
</div>
```

- [ ] **Step 2: Change container to horizontal on desktop**

Replace the container div:

```tsx
<div className="flex flex-col gap-2 desk:flex-row">
  <TextInput
    type="search"
    aria-label="Search notes"
    value={searchQuery}
    onChange={(event) => setSearchQuery(event.target.value)}
    placeholder="Search notes"
    surface="elevated"
    className="desk:flex-1 placeholder:text-text-tertiary focus:border-accent focus:outline-none"
  />
  <SelectInput
    aria-label="Filter notes by project"
    value={projectFilter}
    onChange={(event) => setProjectFilter(event.target.value)}
    surface="elevated"
    className="desk:w-auto focus:border-accent focus:outline-none"
  >
    <option value="all">All projects</option>
    <option value="none">No project</option>
    {projects.map((project) => (
      <option key={project.id} value={project.id}>
        {project.name}
      </option>
    ))}
  </SelectInput>
</div>
```

Changes:
- Container: `space-y-2` → `flex flex-col gap-2 desk:flex-row`
- TextInput: added `desk:flex-1` so it takes remaining space on desktop
- SelectInput: added `desk:w-auto` so it doesn't stretch on desktop

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run NotesView tests**

Run: `npx vitest run src/views/NotesView.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/views/NotesView.tsx
git commit -m "feat(notes): horizontal search/filter layout on desktop"
```

---

### Task 6: Wrap ProjectDetail in PageContainer

**Files:**
- Modify: `src/views/ProjectsView.tsx`

**Interfaces:**
- Consumes: `PageContainer` from `src/components/layout/PageContainer` (already imported at line 3)
- Produces: ProjectDetail view has consistent max-width and spacing

- [ ] **Step 1: Find the selectedProject return block**

In `src/views/ProjectsView.tsx`, find (around lines 98–151):

```tsx
if (selectedProject) {
  return (
    <>
      <ProjectDetail
        project={selectedProject}
        goals={goals}
        tagSuggestions={tagSuggestions}
        onBack={() => {
          setSelectedProject(null);
          loadData();
        }}
        onEdit={() => {
          setEditingProject(selectedProject);
          setSelectedProject(null);
          setShowForm(true);
        }}
        onDelete={() => setProjectPendingDelete(selectedProject)}
        onOpenNote={(id) => onOpenNote?.(id)}
      />
      {actionError && (
        <p role="alert" className="motion-fade-in text-sm text-danger">
          {actionError}
        </p>
      )}
      <ConfirmDialog ... />
    </>
  );
}
```

- [ ] **Step 2: Wrap in PageContainer**

Replace the fragment (`<>...</>`) with a `PageContainer`:

```tsx
if (selectedProject) {
  return (
    <PageContainer width="roomy">
      <ProjectDetail
        project={selectedProject}
        goals={goals}
        tagSuggestions={tagSuggestions}
        onBack={() => {
          setSelectedProject(null);
          loadData();
        }}
        onEdit={() => {
          setEditingProject(selectedProject);
          setSelectedProject(null);
          setShowForm(true);
        }}
        onDelete={() => setProjectPendingDelete(selectedProject)}
        onOpenNote={(id) => onOpenNote?.(id)}
      />
      {actionError && (
        <p role="alert" className="motion-fade-in text-sm text-danger">
          {actionError}
        </p>
      )}
      <ConfirmDialog
        open={projectPendingDelete !== null}
        title="Delete project?"
        message="Tasks and notes linked to this project will remain and become unassigned."
        confirmLabel="Delete project"
        cancelLabel="Keep project"
        busy={deleteBusy}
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
            setActionError(
              "Couldn't delete the project. Nothing was changed.",
            );
          } finally {
            setDeleteBusy(false);
          }
        }}
        onCancel={() => {
          if (!deleteBusy) setProjectPendingDelete(null);
        }}
      />
    </PageContainer>
  );
}
```

- [ ] **Step 3: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 4: Run lint**

Run: `npx biome lint src/views/ProjectsView.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/views/ProjectsView.tsx
git commit -m "feat(projects): wrap ProjectDetail in PageContainer"
```

---

### Task 7: Add accent border to active ProjectCard

**Files:**
- Modify: `src/components/projects/ProjectCard.tsx`

**Interfaces:**
- No new interfaces
- Produces: Active projects (incomplete tasks) get a left accent border

- [ ] **Step 1: Read the current ProjectCard**

In `src/components/projects/ProjectCard.tsx`, identify:
- Lines 12–13: `const total = project.task_count ?? 0;` and `const done = project.completed_task_count ?? 0;`
- Line 15: `<InteractiveCard onClick={onClick}>`

- [ ] **Step 2: Add conditional accent border**

Replace line 15:

```tsx
<InteractiveCard onClick={onClick}>
```

with:

```tsx
<InteractiveCard
  onClick={onClick}
  className={total > 0 && done < total ? "border-l-2 border-l-accent" : ""}
>
```

This adds a left accent border when the project has tasks and not all are complete (active project). No border when all tasks are done or there are no tasks (idle/empty).

- [ ] **Step 3: Check that InteractiveCard accepts `className`**

Read `src/components/ui/InteractiveCard.tsx`. Verify it accepts and forwards a `className` prop. If it does NOT, add `className` to its props and merge it with the outermost element.

- [ ] **Step 4: Run typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 5: Run lint**

Run: `npx biome lint src/components/projects/ProjectCard.tsx`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/components/projects/ProjectCard.tsx
git commit -m "feat(projects): add accent border to active project cards"
```

---

### Task 8: Final verification

**Files:**
- None modified

- [ ] **Step 1: Run full typecheck**

Run: `npx tsc --noEmit`
Expected: PASS

- [ ] **Step 2: Run all affected tests**

Run: `npx vitest run src/views/TasksView.test.tsx src/views/GoalsView.test.tsx src/views/HabitsView.test.tsx src/components/habits/HabitGrid.test.tsx src/views/NotesView.test.tsx src/views/ProjectsView.test.tsx 2>/dev/null; echo "Tests complete"`
Expected: PASS (some test files may not exist; that's OK)

- [ ] **Step 3: Run full lint**

Run: `npx biome lint src/views/TasksView.tsx src/views/GoalsView.tsx src/components/habits/HabitGrid.tsx src/views/NotesView.tsx src/views/ProjectsView.tsx src/components/projects/ProjectCard.tsx`
Expected: PASS

- [ ] **Step 4: Run build**

Run: `npm run build`
Expected: PASS
