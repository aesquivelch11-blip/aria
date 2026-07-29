# Databases Plan 2: Library View

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the Databases sidebar entry, library grid view, and create/edit database forms.

**Architecture:** New lazy-loaded view (`DatabasesView.tsx`) following the same pattern as `ProjectsView.tsx`. Sidebar gets a new "databases" entry between Habits and Settings. The library view shows a grid of `InteractiveCard` components with a "+ New database" card at the end.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 4, Lucide icons

## Global Constraints

- Prefix all terminal commands with `rtk`
- Run `npm run check` before merging
- Use existing components: `PageContainer`, `PageHeader`, `InteractiveCard`, `InlineForm`, `EmptyState`, `Button`, `IconButton`, `InputField`
- Use `motion-inline-form-enter` for inline forms
- Use `motion-route-enter` for view transitions (already handled by App.tsx)
- Sentence case for all UI copy, no exclamation points
- No hardcoded hex colors, no `transition-all`, no bare `rounded` classes

---

## File Structure

| File | Action | Purpose |
|---|---|---|
| `src/components/layout/Sidebar.tsx` | Modify | Add "databases" to ViewId and NAV_ITEMS |
| `src/App.tsx` | Modify | Add lazy import and view entry for DatabasesView |
| `src/views/DatabasesView.tsx` | Create | Library view with grid of database cards |
| `src/components/databases/DatabaseForm.tsx` | Create | Create/edit database form with icon picker |
| `src/components/databases/IconPicker.tsx` | Create | Lucide icon picker component |

---

### Task 1: Add "databases" to sidebar navigation

**Files:**
- Modify: `src/components/layout/Sidebar.tsx`

**Interfaces:**
- Produces: `ViewId` now includes `"databases"`

- [ ] **Step 1: Read the current Sidebar.tsx**

Read `src/components/layout/Sidebar.tsx` to understand the pattern.

- [ ] **Step 2: Add "databases" to ViewId type**

Find the `ViewId` type definition and add `"databases"` between `"habits"` and `"settings"`:

```typescript
export type ViewId =
  | "home"
  | "goals"
  | "projects"
  | "tasks"
  | "notes"
  | "calendar"
  | "habits"
  | "databases"
  | "settings";
```

- [ ] **Step 3: Add Database icon import**

Add `Database` to the Lucide imports at the top of the file:

```typescript
import {
  Calendar,
  CheckSquare,
  CloudRain,
  Database,
  FolderKanban,
  ListChecks,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  StickyNote,
  Target,
} from "lucide-react";
```

- [ ] **Step 4: Add "databases" to NAV_ITEMS**

Add the new entry after "habits" and before the settings entry (which is handled separately in the JSX):

```typescript
const NAV_ITEMS: { id: ViewId; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "goals", label: "Goals", icon: Target },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "tasks", label: "Tasks", icon: CheckSquare },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "calendar", label: "Calendar", icon: Calendar },
  { id: "habits", label: "Habits", icon: ListChecks },
  { id: "databases", label: "Databases", icon: Database },
];
```

- [ ] **Step 5: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: There will be errors in `App.tsx` because the `views` Record doesn't include "databases" yet. That's expected — it will be fixed in Task 2.

- [ ] **Step 6: Commit**

```bash
rtk git add src/components/layout/Sidebar.tsx
rtk git commit -m "feat(nav): add databases to sidebar"
```

---

### Task 2: Create the IconPicker component

**Files:**
- Create: `src/components/databases/IconPicker.tsx`

**Interfaces:**
- Produces: `IconPicker` component with props `{ value: string; onChange: (icon: string) => void }`

- [ ] **Step 1: Create the IconPicker component**

Create `src/components/databases/IconPicker.tsx`:

```typescript
import {
  Book,
  Briefcase,
  Car,
  Coffee,
  Database,
  Dumbbell,
  Film,
  Gift,
  GraduationCap,
  Heart,
  Music,
  Palette,
  PawPrint,
  Pill,
  Plane,
  Shirt,
  ShoppingCart,
  Tv,
  Utensils,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../../lib/utils";

const ICON_OPTIONS: { name: string; icon: LucideIcon }[] = [
  { name: "Database", icon: Database },
  { name: "Book", icon: Book },
  { name: "Utensils", icon: Utensils },
  { name: "Car", icon: Car },
  { name: "Heart", icon: Heart },
  { name: "Wallet", icon: Wallet },
  { name: "Music", icon: Music },
  { name: "Film", icon: Film },
  { name: "Plane", icon: Plane },
  { name: "Pill", icon: Pill },
  { name: "Shirt", icon: Shirt },
  { name: "Gift", icon: Gift },
  { name: "Dumbbell", icon: Dumbbell },
  { name: "ShoppingCart", icon: ShoppingCart },
  { name: "Tv", icon: Tv },
  { name: "Coffee", icon: Coffee },
  { name: "PawPrint", icon: PawPrint },
  { name: "Briefcase", icon: Briefcase },
  { name: "GraduationCap", icon: GraduationCap },
  { name: "Palette", icon: Palette },
  { name: "Wrench", icon: Wrench },
];

interface IconPickerProps {
  value: string;
  onChange: (icon: string) => void;
}

export function IconPicker({ value, onChange }: IconPickerProps) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-text-secondary">
        Icon
      </label>
      <div className="flex flex-wrap gap-1">
        {ICON_OPTIONS.map(({ name, icon: Icon }) => (
          <button
            key={name}
            type="button"
            onClick={() => onChange(name)}
            aria-label={name}
            aria-pressed={value === name}
            className={cn(
              "pressable flex h-9 w-9 items-center justify-center rounded-button transition-colors duration-[var(--motion-duration-base)]",
              value === name
                ? "bg-accent-surface-selected border border-accent text-accent"
                : "border border-border text-text-tertiary hover:border-accent-border-hover hover:text-text",
            )}
          >
            <Icon size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function getIconComponent(name: string): LucideIcon {
  return ICON_OPTIONS.find((o) => o.name === name)?.icon ?? Database;
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No new errors (the App.tsx error from Task 1 still exists).

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/databases/IconPicker.tsx
rtk git commit -m "feat(ui): add IconPicker component for databases"
```

---

### Task 3: Create the DatabaseForm component

**Files:**
- Create: `src/components/databases/DatabaseForm.tsx`

**Interfaces:**
- Consumes: `IconPicker` from `./IconPicker`
- Produces: `DatabaseForm` component with props `{ initial?: { name: string; icon: string }; onSubmit: (name: string, icon: string) => void; onCancel: () => void; submitLabel: string }`

- [ ] **Step 1: Create the DatabaseForm component**

Create `src/components/databases/DatabaseForm.tsx`:

```typescript
import { useState } from "react";
import { Button } from "../ui/Button";
import { InlineForm } from "../ui/InlineForm";
import { TextInput } from "../ui/InputField";
import { IconPicker } from "./IconPicker";

interface DatabaseFormProps {
  initial?: { name: string; icon: string };
  onSubmit: (name: string, icon: string) => void;
  onCancel: () => void;
  submitLabel: string;
}

export function DatabaseForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel,
}: DatabaseFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [icon, setIcon] = useState(initial?.icon ?? "Database");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit(trimmed, icon);
  }

  return (
    <InlineForm
      title={initial ? "Edit database" : "New database"}
      onClose={onCancel}
      closeLabel="Cancel create database"
      headerAction={
        <Button onClick={handleSubmit} disabled={!name.trim()}>
          {submitLabel}
        </Button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <TextInput
          label="Name"
          value={name}
          onChange={setName}
          placeholder="e.g., Books, Subscriptions, Recipes"
          autoFocus
        />
        <IconPicker value={icon} onChange={setIcon} />
      </form>
    </InlineForm>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No new errors.

- [ ] **Step 3: Commit**

```bash
rtk git add src/components/databases/DatabaseForm.tsx
rtk git commit -m "feat(ui): add DatabaseForm component"
```

---

### Task 4: Create the DatabasesView

**Files:**
- Create: `src/views/DatabasesView.tsx`

**Interfaces:**
- Consumes: `getAllDatabases`, `createDatabase`, `updateDatabase`, `deleteDatabase`, `duplicateDatabase` from `src/db/repositories/databases.ts`; `DatabaseForm` from `src/components/databases/DatabaseForm`; `getIconComponent` from `src/components/databases/IconPicker`
- Produces: `DatabasesView` component (no props)

- [ ] **Step 1: Create the DatabasesView component**

Create `src/views/DatabasesView.tsx`:

```typescript
import { Database, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  createDatabase,
  deleteDatabase,
  duplicateDatabase,
  getAllDatabases,
  updateDatabase,
} from "../db/repositories/databases";
import type { Database as DatabaseType } from "../db/types";
import { DatabaseForm } from "../components/databases/DatabaseForm";
import { getIconComponent } from "../components/databases/IconPicker";
import { PageContainer } from "../components/layout/PageContainer";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { IconButton } from "../components/ui/IconButton";
import { InteractiveCard } from "../components/ui/InteractiveCard";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";

type DatabaseListItem = DatabaseType & {
  row_count: number;
  column_count: number;
};

function relativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function DatabasesView() {
  const [databases, setDatabases] = useState<DatabaseListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editingDb, setEditingDb] = useState<DatabaseListItem | null>(null);
  const [deletingDb, setDeletingDb] = useState<DatabaseListItem | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);

  const loadDatabases = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const list = await getAllDatabases();
      setDatabases(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load databases");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDatabases();
  }, [loadDatabases]);

  async function handleCreate(name: string, icon: string) {
    await createDatabase({ name, icon });
    setShowCreate(false);
    await loadDatabases();
  }

  async function handleEdit(name: string, icon: string) {
    if (!editingDb) return;
    await updateDatabase(editingDb.id, { name, icon });
    setEditingDb(null);
    await loadDatabases();
  }

  async function handleDelete() {
    if (!deletingDb) return;
    await deleteDatabase(deletingDb.id);
    setDeletingDb(null);
    await loadDatabases();
  }

  async function handleDuplicate(id: number) {
    setMenuOpenId(null);
    await duplicateDatabase(id);
    await loadDatabases();
  }

  if (loading) {
    return (
      <PageContainer>
        <PageHeader title="Databases" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="motion-skeleton h-32 rounded-lg bg-surface-elevated"
            />
          ))}
        </div>
      </PageContainer>
    );
  }

  if (error) {
    return (
      <PageContainer>
        <PageHeader title="Databases" />
        <LoadErrorNotice message={error} onRetry={loadDatabases} />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title="Databases"
        action={
          !showCreate && !editingDb ? (
            <Button onClick={() => setShowCreate(true)}>
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              New database
            </Button>
          ) : undefined
        }
      />

      {showCreate && (
        <DatabaseForm
          onSubmit={handleCreate}
          onCancel={() => setShowCreate(false)}
          submitLabel="Create"
        />
      )}

      {editingDb && (
        <DatabaseForm
          initial={{ name: editingDb.name, icon: editingDb.icon }}
          onSubmit={handleEdit}
          onCancel={() => setEditingDb(null)}
          submitLabel="Save"
        />
      )}

      {databases.length === 0 && !showCreate ? (
        <EmptyState
          icon={Database}
          title="No databases yet"
          description="Create your first database to start tracking anything"
          actionLabel="Create database"
          onAction={() => setShowCreate(true)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {databases.map((db) => {
            const Icon = getIconComponent(db.icon);
            return (
              <div key={db.id} className="relative">
                <InteractiveCard
                  className="flex h-full flex-col"
                  onClick={() => {
                    // TODO: navigate to database detail view (Plan 3)
                  }}
                >
                  <div className="mb-2 flex items-center gap-2">
                    <Icon
                      size={20}
                      strokeWidth={1.5}
                      className="text-accent"
                      aria-hidden="true"
                    />
                    <h3 className="text-lg font-semibold text-text">
                      {db.name}
                    </h3>
                  </div>
                  <p className="text-xs text-text-tertiary">
                    {db.row_count} {db.row_count === 1 ? "row" : "rows"} ·{" "}
                    {db.column_count}{" "}
                    {db.column_count === 1 ? "column" : "columns"}
                  </p>
                  <p className="mt-auto pt-2 text-xs text-text-tertiary">
                    Updated {relativeTime(db.updated_at)}
                  </p>
                </InteractiveCard>

                <div className="absolute right-2 top-2">
                  <IconButton
                    label={`Actions for ${db.name}`}
                    icon={
                      <MoreHorizontal
                        size={16}
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    }
                    size="sm"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpenId(menuOpenId === db.id ? null : db.id);
                    }}
                  />
                  {menuOpenId === db.id && (
                    <div className="absolute right-0 top-full z-20 mt-1 min-w-[160px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift">
                      <button
                        type="button"
                        className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                        onClick={() => {
                          setMenuOpenId(null);
                          setEditingDb(db);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                        onClick={() => handleDuplicate(db.id)}
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        className="w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface"
                        onClick={() => {
                          setMenuOpenId(null);
                          setDeletingDb(db);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          <InteractiveCard
            className="flex flex-col items-center justify-center border-dashed py-8"
            onClick={() => setShowCreate(true)}
          >
            <Plus
              size={24}
              strokeWidth={1.5}
              className="mb-2 text-text-tertiary"
              aria-hidden="true"
            />
            <span className="text-sm text-text-tertiary">New database</span>
          </InteractiveCard>
        </div>
      )}

      {deletingDb && (
        <ConfirmDialog
          title="Delete database"
          message={`Delete ${deletingDb.name} and all its rows? This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
          onCancel={() => setDeletingDb(null)}
          dangerous
        />
      )}
    </PageContainer>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors (the App.tsx error is fixed in the next task).

- [ ] **Step 3: Commit**

```bash
rtk git add src/views/DatabasesView.tsx
rtk git commit -m "feat(view): add DatabasesView library"
```

---

### Task 5: Wire DatabasesView into App.tsx

**Files:**
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `DatabasesView` from `./views/DatabasesView`

- [ ] **Step 1: Add lazy import for DatabasesView**

Add this import after the existing lazy imports (after line 31):

```typescript
const DatabasesView = lazy(() =>
  import("./views/DatabasesView").then((m) => ({ default: m.DatabasesView })),
);
```

- [ ] **Step 2: Add "databases" to the views Record**

Find the `views` Record (around line 117) and add the databases entry after habits:

```typescript
databases: (
  <Suspense fallback={<RouteSkeleton aria-label="Loading view" />}>
    <DatabasesView />
  </Suspense>
),
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 4: Run the full test suite**

Run: `rtk vitest run`
Expected: All tests pass.

- [ ] **Step 5: Run the design checks**

Run: `rtk npm run check:design`
Expected: All checks pass.

- [ ] **Step 6: Commit**

```bash
rtk git add src/App.tsx
rtk git commit -m "feat(app): wire DatabasesView into app router"
```

---

### Task 6: Click-to-navigate to database detail

**Files:**
- Modify: `src/views/DatabasesView.tsx`

**Interfaces:**
- This task adds a `selectedDatabaseId` state that, when set, renders a placeholder detail view. The real detail view is implemented in Plans 3 and 4.

- [ ] **Step 1: Add selectedDatabaseId state**

In `DatabasesView.tsx`, add a new state variable after the existing state declarations:

```typescript
const [selectedDatabaseId, setSelectedDatabaseId] = useState<number | null>(null);
```

- [ ] **Step 2: Update the InteractiveCard onClick**

Find the `InteractiveCard` for each database (inside the `.map()`) and update the onClick:

```typescript
onClick={() => setSelectedDatabaseId(db.id)}
```

- [ ] **Step 3: Add early return for selected database**

Add this early return after the error check and before the main return:

```typescript
if (selectedDatabaseId !== null) {
  const db = databases.find((d) => d.id === selectedDatabaseId);
  return (
    <PageContainer>
      <PageHeader
        title={db?.name ?? "Database"}
        action={
          <Button variant="ghost" onClick={() => setSelectedDatabaseId(null)}>
            Back to databases
          </Button>
        }
      />
      <p className="text-sm text-text-tertiary">
        Database detail view coming in Plan 3.
      </p>
    </PageContainer>
  );
}
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `rtk tsc`
Expected: No errors.

- [ ] **Step 5: Commit**

```bash
rtk git add src/views/DatabasesView.tsx
rtk git commit -m "feat(view): add click-to-select for database cards"
```

---

## Verification

After completing all tasks:

1. Run `rtk tsc` — no TypeScript errors
2. Run `rtk vitest run` — all tests pass
3. Run `rtk npm run check:design` — design contract passes
4. The Databases sidebar entry is visible and clickable
5. The library view shows a grid of database cards (empty state if no databases)
6. Create, edit, duplicate, and delete database flows work
7. Clicking a database card shows a placeholder detail view with a back button
