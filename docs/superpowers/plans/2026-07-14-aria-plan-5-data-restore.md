# Plan 5: Data Restore (Backup Import) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the existing JSON export a restore path: an "Import data (restore)" button in Settings that reads an `aria-backup-*.json` file, confirms the destructive replace, wipes all tables in FK-safe order, and re-inserts every row.

**Architecture:** `importAllData()` lives next to `exportAllData()` in `src/lib/dataExport.ts` and uses only already-installed plugins: `open`/`confirm` from `@tauri-apps/plugin-dialog`, `readTextFile` from `@tauri-apps/plugin-fs`, raw SQL via `getDb()`. The sqlx pool enforces SQLite foreign keys, so a dedicated `INSERT_ORDER` list (parents before children) drives inserts, and deletes run in the reverse order. The FTS5 `search_index` needs no special handling — the existing `*_ad`/`*_ai` triggers rebuild it row by row during delete/insert.

**Tech Stack:** Tauri 2 (`plugin-dialog`, `plugin-fs`, `plugin-sql`), React 18, TypeScript 5.5, Vitest 2 + Testing Library.

This is Plan 5 of a 6-plan series. Independent of the others. Notes: Plan 2 also edits `SettingsView.tsx`/`SettingsView.test.tsx` in a different section (anchors chosen so order doesn't matter). Plan 6 removes `note_tags` — `importAllData` deliberately omits `note_tags` from `INSERT_ORDER` (the table has no writers and never holds data), so these plans stay compatible in either execution order.

## Global Constraints

- Repo root: `C:\Users\aesqu\projects\Life-tracker`. Platform: Windows, PowerShell 7. Stay on the current branch (`aria-db-schema`).
- **Prefix every terminal command with `rtk`**.
- The working tree contains user-owned untracked directories (`docs/superpowers/plans/`, `.claude/`, `.commandcode/`, `.serena/`). **Never run** `git reset`, `git restore`, `git checkout -- <path>`, `git stash`, `git clean`, or any repo-wide formatter. Never `git add .` — stage only the exact files each task names.
- This plan adds **no** dependencies.
- Scanner rules (`npm run check:ui-patterns`): never write the word "glass" outside `src/components/search/SearchPalette.tsx` / `src/index.css`; never use `transition-all`, `animate-check-pop`, or `hover:shadow-lg`.
- After every task: `rtk npm run check:ui-patterns` and `rtk npm run check:contrast` must pass.
- Do not run `npm run tauri dev`. No Rust commands are needed in this plan.

---

## File Structure

| Path | Action | Responsibility |
|---|---|---|
| `src/lib/dataExport.ts` | Modify | Add `INSERT_ORDER` and `importAllData()`. |
| `src/lib/dataExport.test.ts` | Create | Unit-test the import logic (cancel, decline, bad file, order). |
| `src/views/SettingsView.tsx` | Modify | Import button + status line in the Data section. |
| `src/views/SettingsView.test.tsx` | Modify | Cover the restore flow. |
| `src-tauri/capabilities/default.json` | Modify | Add `dialog:allow-confirm` (explicit, so the confirm dialog can't fail on a permission gap). |

---

### Task 0: Baseline

- [ ] **Step 1: Baseline guardrails**

```powershell
rtk git status
rtk npm run check:ui-patterns
rtk npm run check:contrast
rtk npm run test:run
```

Expected: all pass. If not, STOP and report the failure before changing anything.

---

### Task 1: `importAllData()` — TDD

**Files:**
- Modify: `src/lib/dataExport.ts`
- Create: `src/lib/dataExport.test.ts`

**Interfaces:**
- Consumes: `getDb()` from `src/db/index.ts` (returns an object with `select(sql, params?)` and `execute(sql, params?)`); `open`/`confirm` from `@tauri-apps/plugin-dialog`; `readTextFile` from `@tauri-apps/plugin-fs`. Backup file shape (written by the existing `exportAllData`): `{ exportedAt: string, version: 1, data: Record<tableName, row[]> }`.
- Produces (used by Task 2): `importAllData(): Promise<boolean>` — `true` = restored, `false` = user cancelled (either dialog), throws on invalid file or DB error.

- [ ] **Step 1: Write the failing test**

Create `src/lib/dataExport.test.ts`:

```ts
import "../test/mocks/tauri-sql";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockExecute } from "../test/mocks/tauri-sql";

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  save: vi.fn(),
  confirm: vi.fn(),
  readTextFile: vi.fn(),
  writeTextFile: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: mocks.open,
  save: mocks.save,
  confirm: mocks.confirm,
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: mocks.readTextFile,
  writeTextFile: mocks.writeTextFile,
}));

import { importAllData } from "./dataExport";

describe("importAllData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.open.mockResolvedValue("C:/backups/aria-backup.json");
    mocks.confirm.mockResolvedValue(true);
    mocks.readTextFile.mockResolvedValue(
      JSON.stringify({
        exportedAt: "2026-07-14T00:00:00Z",
        version: 1,
        data: {
          missions: [{ id: 1, title: "Health", description: "", category: "Health", created_at: "2026-07-14" }],
          tasks: [{ id: 7, title: "Run", completed: 0 }],
        },
      }),
    );
    mockExecute.mockResolvedValue({ rowsAffected: 0 });
  });

  it("returns false when the file dialog is cancelled", async () => {
    mocks.open.mockResolvedValue(null);
    expect(await importAllData()).toBe(false);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("returns false when the user declines the confirmation", async () => {
    mocks.confirm.mockResolvedValue(false);
    expect(await importAllData()).toBe(false);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("rejects files that are not version-1 Aria backups", async () => {
    mocks.readTextFile.mockResolvedValue(JSON.stringify({ version: 2, data: {} }));
    await expect(importAllData()).rejects.toThrow("Not a valid Aria backup file.");
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it("wipes children before parents, then restores parents before children", async () => {
    expect(await importAllData()).toBe(true);

    const statements = mockExecute.mock.calls.map((call) => call[0] as string);
    const deleteTasks = statements.indexOf("DELETE FROM tasks");
    const deleteMissions = statements.indexOf("DELETE FROM missions");
    const insertMission = statements.findIndex((s) => s.startsWith("INSERT INTO missions"));
    const insertTask = statements.findIndex((s) => s.startsWith("INSERT INTO tasks"));

    expect(deleteTasks).toBeGreaterThanOrEqual(0);
    expect(deleteTasks).toBeLessThan(deleteMissions);
    expect(deleteMissions).toBeLessThan(insertMission);
    expect(insertMission).toBeLessThan(insertTask);

    expect(mockExecute).toHaveBeenCalledWith(
      "INSERT INTO tasks (id, title, completed) VALUES ($1, $2, $3)",
      [7, "Run", 0],
    );
  });
});
```

Notes: `import "../test/mocks/tauri-sql"` is the repo's established pattern (see `src/db/repositories/meta.test.ts`) — it mocks `@tauri-apps/plugin-sql` and exposes `mockExecute`/`mockSelect`.

- [ ] **Step 2: Run to verify it fails**

```powershell
rtk npx vitest run src/lib/dataExport.test.ts
```

Expected: FAIL — `importAllData` is not exported from `./dataExport`.

- [ ] **Step 3: Implement in `src/lib/dataExport.ts`**

1. Replace the import lines:

```ts
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { getDb } from "../db";
```

with:

```ts
import { confirm, open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { getDb } from "../db";
```

2. At the end of the file (after `exportAllData`), add:

```ts
// Parents before children so foreign keys resolve on insert; deletes run in reverse.
// ponytail: note_tags is omitted — the table has no writers and never holds data.
const INSERT_ORDER = [
  "_meta",
  "missions",
  "big_goals",
  "checkpoint_goals",
  "daily_systems",
  "daily_system_logs",
  "anti_goals",
  "projects",
  "notes",
  "check_ins",
  "tasks",
] as const;

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

interface BackupFile {
  version: number;
  data: Record<string, Record<string, unknown>[]>;
}

/**
 * Restores a backup written by exportAllData. Returns true when data was
 * restored, false when the user cancelled either dialog. Throws on invalid
 * files or DB errors. Replaces ALL existing data.
 */
export async function importAllData(): Promise<boolean> {
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "JSON", extensions: ["json"] }],
  });
  if (!path || typeof path !== "string") return false;

  const parsed = JSON.parse(await readTextFile(path)) as Partial<BackupFile>;
  if (parsed.version !== 1 || typeof parsed.data !== "object" || parsed.data === null) {
    throw new Error("Not a valid Aria backup file.");
  }

  const confirmed = await confirm(
    "Restoring this backup replaces ALL current data in Aria. This cannot be undone. Continue?",
    { title: "Restore backup", kind: "warning" },
  );
  if (!confirmed) return false;

  const db = await getDb();
  // Children first so no row ever references an already-deleted parent.
  // The FTS5 triggers clean up and repopulate search_index automatically.
  for (const table of [...INSERT_ORDER].reverse()) {
    await db.execute(`DELETE FROM ${table}`);
  }
  for (const table of INSERT_ORDER) {
    const rows = parsed.data[table];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const columns = Object.keys(row).filter((column) => IDENTIFIER.test(column));
      if (columns.length === 0) continue;
      const placeholders = columns.map((_, i) => `$${i + 1}`).join(", ");
      await db.execute(
        `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`,
        columns.map((column) => row[column]),
      );
    }
  }
  return true;
}
```

Table names come only from the hard-coded `INSERT_ORDER` allowlist and column names are regex-filtered, so no backup-file content reaches SQL unparameterized.

- [ ] **Step 4: Run to verify it passes**

```powershell
rtk npx vitest run src/lib/dataExport.test.ts
rtk npx tsc --noEmit
```

Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```powershell
rtk git add src/lib/dataExport.ts src/lib/dataExport.test.ts
rtk git commit -m "feat: importAllData restores a JSON backup in FK-safe order"
```

---

### Task 2: Settings — Import button + capability

**Files:**
- Modify: `src/views/SettingsView.tsx`
- Modify: `src/views/SettingsView.test.tsx`
- Modify: `src-tauri/capabilities/default.json`

**Interfaces:**
- Consumes: `importAllData()` from Task 1.

- [ ] **Step 1: Write the failing test**

In `src/views/SettingsView.test.tsx`:

1. In the `vi.hoisted` mocks object, after the line `exportAllData: vi.fn(),` add:

```tsx
  importAllData: vi.fn(),
```

2. Replace the dataExport mock factory:

```tsx
vi.mock("../lib/dataExport", () => ({
  exportAllData: mocks.exportAllData,
}));
```

with:

```tsx
vi.mock("../lib/dataExport", () => ({
  exportAllData: mocks.exportAllData,
  importAllData: mocks.importAllData,
}));
```

3. In `beforeEach`, after the line `mocks.exportAllData.mockResolvedValue("C:/backups/aria-backup.json");` add:

```tsx
    mocks.importAllData.mockReset();
    mocks.importAllData.mockResolvedValue(true);
```

4. At the end of the `describe` block, add:

```tsx
  it("restores a backup and reports the result", async () => {
    renderSettings();
    await waitFor(() => expect(mocks.isAuthenticated).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: /Import data/ }));

    await waitFor(() => expect(mocks.importAllData).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText("Backup restored. Restart Aria to reload all views."),
    ).toBeInTheDocument();
  });

  it("reports a cancelled restore", async () => {
    mocks.importAllData.mockResolvedValue(false);
    renderSettings();
    await waitFor(() => expect(mocks.isAuthenticated).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: /Import data/ }));

    expect(await screen.findByText("Restore cancelled.")).toBeInTheDocument();
  });
```

- [ ] **Step 2: Run to verify the new tests fail**

```powershell
rtk npx vitest run src/views/SettingsView.test.tsx
```

Expected: the two new tests FAIL — no Import button exists yet. Existing tests pass.

- [ ] **Step 3: Implement in `SettingsView.tsx`**

1. Add `Upload` to the lucide import. Replace:

```tsx
import { Calendar, CloudRain, Database, Download, Info, Keyboard, Moon, Power, Sun } from "lucide-react";
```

with:

```tsx
import { Calendar, CloudRain, Database, Download, Info, Keyboard, Moon, Power, Sun, Upload } from "lucide-react";
```

2. Extend the dataExport import. Replace:

```tsx
import { exportAllData } from "../lib/dataExport";
```

with:

```tsx
import { exportAllData, importAllData } from "../lib/dataExport";
```

3. Add a status state. After the line `const [exportStatus, setExportStatus] = useState<string | null>(null);` add:

```tsx
  const [importStatus, setImportStatus] = useState<string | null>(null);
```

4. Add the handler directly below the existing `handleExportData` function:

```tsx
  const handleImportData = async () => {
    setImportStatus("Restoring...");
    try {
      const restored = await importAllData();
      setImportStatus(restored ? "Backup restored. Restart Aria to reload all views." : "Restore cancelled.");
    } catch (importError) {
      setImportStatus(`Restore failed: ${importError}`);
    }
    setTimeout(() => setImportStatus(null), 6000);
  };
```

5. In the "Data" section JSX, replace:

```tsx
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <Button variant="secondary" onClick={handleExportData}>
                <Download size={14} strokeWidth={1.5} /> Export data (backup)
              </Button>
              {exportStatus && (
                <span role="status" className="text-xs text-text-tertiary">{exportStatus}</span>
              )}
            </div>
```

with:

```tsx
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <Button variant="secondary" onClick={handleExportData}>
                <Download size={14} strokeWidth={1.5} /> Export data (backup)
              </Button>
              {exportStatus && (
                <span role="status" className="text-xs text-text-tertiary">{exportStatus}</span>
              )}
              <Button variant="secondary" onClick={handleImportData}>
                <Upload size={14} strokeWidth={1.5} /> Import data (restore)
              </Button>
              {importStatus && (
                <span role="status" className="text-xs text-text-tertiary">{importStatus}</span>
              )}
            </div>
```

6. In `src-tauri/capabilities/default.json`, replace:

```json
    "dialog:default",
    "dialog:allow-open",
    "dialog:allow-save",
```

with:

```json
    "dialog:default",
    "dialog:allow-open",
    "dialog:allow-save",
    "dialog:allow-confirm",
```

(File paths picked through the dialog plugin are auto-added to the fs scope in Tauri v2, the same mechanism the existing export and notes import already rely on — no fs capability change needed.)

- [ ] **Step 4: Run to verify it passes**

```powershell
rtk npx vitest run src/views/SettingsView.test.tsx
rtk npx tsc --noEmit
rtk npm run check:ui-patterns
rtk npm run check:contrast
```

Expected: all pass.

- [ ] **Step 5: Commit**

```powershell
rtk git add src/views/SettingsView.tsx src/views/SettingsView.test.tsx src-tauri/capabilities/default.json
rtk git commit -m "feat: restore a JSON backup from Settings"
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

List the commits (`rtk git log --oneline -4`), confirm all four commands pass, and note explicitly that a real restore round-trip (export → wipe → import) needs one manual `npm run tauri dev` session on the user's machine.
