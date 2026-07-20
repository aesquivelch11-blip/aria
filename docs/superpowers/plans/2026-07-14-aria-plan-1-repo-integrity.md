# Plan 1: Repo Integrity Quick Fixes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the committed tree buildable again by tracking the untracked `EmptyState.tsx` that six committed views import, and remove one dead import that ships noise.

**Architecture:** No behavior changes. One `git add` for a file that already exists and works, plus one dead-import deletion. This is Plan 1 of a 6-plan series (Plans 2–6 live in this same directory); it has no dependencies on the others and should run first.

**Tech Stack:** React 18, TypeScript 5.5, Vitest 2, git.

## Global Constraints

- Repo root: `C:\Users\aesqu\projects\Life-tracker`. Platform: Windows, PowerShell 7. Stay on the current branch (`aria-db-schema`).
- **Prefix every terminal command with `rtk`** (e.g. `rtk git status`, `rtk npm run test:run`). `rtk` passes unknown commands through unchanged; always safe.
- The working tree contains user-owned untracked directories (`docs/superpowers/plans/`, `.claude/`, `.commandcode/`, `.serena/`). **Never run** `git reset`, `git restore`, `git checkout -- <path>`, `git stash`, `git clean`, or any repo-wide formatter. Never `git add .` — stage only the exact files each task names.
- This plan adds **no** dependencies.
- Scanner rules (`npm run check:ui-patterns`): never write the word "glass" outside `src/components/search/SearchPalette.tsx` / `src/index.css`; never use `transition-all`, `animate-check-pop`, or `hover:shadow-lg`.
- After every task: `rtk npm run check:ui-patterns` and `rtk npm run check:contrast` must pass.
- Do not run `npm run tauri dev`. No Rust commands are needed in this plan.

---

## File Structure

| Path | Action | Responsibility |
|---|---|---|
| `src/components/ui/EmptyState.tsx` | Commit (already exists) | Shared empty-state UI used by 6 views; currently untracked, breaking fresh clones. |
| `src/views/GoalsView.tsx` | Modify | Remove the unused `useState as useState2` import on line 19. |

---

### Task 0: Baseline

- [ ] **Step 1: Confirm starting state**

```powershell
rtk git status
```

Expected: branch `aria-db-schema`; untracked entries include `src/components/ui/EmptyState.tsx`, `docs/superpowers/plans/`, `.claude/`, `.commandcode/`, `.serena/`. No modified tracked files.

- [ ] **Step 2: Baseline guardrails**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
```

Expected: all pass. If not, STOP and report the failure before changing anything.

---

### Task 1: Track `EmptyState.tsx`

The committed versions of `src/views/HomeView.tsx`, `GoalsView.tsx`, `TasksView.tsx`, `NotesView.tsx`, `ProjectsView.tsx`, and `src/components/projects/ProjectDetail.tsx` all import `../components/ui/EmptyState` (e.g. `src/views/HomeView.tsx:12`), but the file is untracked — a fresh `git clone` of this branch does not compile.

**Files:**
- Commit: `src/components/ui/EmptyState.tsx`

**Interfaces:**
- Produces: `EmptyState({ icon, title, description, actionLabel?, onAction?, className? })` — already consumed by the six files above; nothing else changes.

- [ ] **Step 1: Verify the file exists with the expected content**

Open `src/components/ui/EmptyState.tsx`. It must contain exactly this (if the file is missing, create it with exactly this content):

```tsx
import type { LucideIcon } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "./Button";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, actionLabel, onAction, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center py-12 text-center", className)}>
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent/10">
        <Icon size={22} strokeWidth={1.5} className="text-accent" />
      </div>
      <h3 className="mb-1 font-serif text-base text-text">{title}</h3>
      <p className="mb-5 max-w-xs text-sm text-text-tertiary">{description}</p>
      {actionLabel && onAction && (
        <Button variant="secondary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Type-check and run the suite**

```powershell
rtk npx tsc --noEmit
rtk npm run test:run
```

Expected: both pass.

- [ ] **Step 3: Commit ONLY this file**

```powershell
rtk git add src/components/ui/EmptyState.tsx
rtk git commit -m "fix: track EmptyState component referenced by committed views"
```

Expected: commit created. `rtk git status` no longer lists `EmptyState.tsx` as untracked.

---

### Task 2: Remove the dead `useState2` import in GoalsView

`src/views/GoalsView.tsx:19` contains `import { useState as useState2 } from "react";`. The alias `useState2` is never used anywhere in the file (the real `useState` is imported on line 1). `noUnusedLocals` is `false` in `tsconfig.json`, so this compiles — it is pure dead code.

**Files:**
- Modify: `src/views/GoalsView.tsx`

**Interfaces:**
- Consumes: nothing.
- Produces: no API change.

- [ ] **Step 1: Delete the import line**

In `src/views/GoalsView.tsx`, delete this entire line (line 19, directly below `import { RitualLauncher } from "../components/goals/rituals/RitualLauncher";`):

```tsx
import { useState as useState2 } from "react";
```

Do not change anything else in the file.

- [ ] **Step 2: Verify**

```powershell
rtk npx vitest run src/views/GoalsView.test.tsx
rtk npx tsc --noEmit
rtk npm run check:ui-patterns
rtk npm run check:contrast
```

Expected: all pass.

- [ ] **Step 3: Commit**

```powershell
rtk git add src/views/GoalsView.tsx
rtk git commit -m "chore: drop unused useState2 import in GoalsView"
```

---

### Task 3: Final verification

- [ ] **Step 1: Run everything**

```powershell
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
rtk npx tsc --noEmit
```

Expected: all pass.

- [ ] **Step 2: Report**

List the two commits (`rtk git log --oneline -3`) and confirm `rtk git status` shows `src/components/ui/EmptyState.tsx` is now tracked and `GoalsView.tsx` has no `useState2` import.
