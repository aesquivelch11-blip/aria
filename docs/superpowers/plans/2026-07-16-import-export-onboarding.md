# Plan 4: Import/Export Errors + First-Launch Copy

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the Import/Export error handling (stringified `[object Object]` messages, P1/P2) and improve the first-launch empty-state copy so it teaches the app model (P3 onboarding).

**Architecture:** `ImportExportButtons.tsx` catches errors and currently does `` `Export failed: ${e}` `` which stringifies an Error object poorly. Replace with `e instanceof Error ? e.message : String(e)`. The first-launch copy lives in `NotesView.tsx` (the `EmptyState` for "no active note") and the sidebar "No notes yet" message. We update the editor EmptyState description to name Markdown/tasks/projects, and keep the sidebar message as the primary CTA. No new files.

**Tech Stack:** React 18, TypeScript, Tailwind v4 tokens, Vitest + @testing-library/react.

## Global Constraints

- All colors/spacing from design tokens. NEVER hardcode hex. (DESIGN.md)
- Errors inline, `text-danger` on `bg-danger/10` with `border-danger/40` — but ImportExportButtons uses a transient `status` span; keep it as `text-text-tertiary` for neutral status and only the error path should read as an error. Use `text-danger` for the failed status string. (DESIGN.md)
- Copy must be plain, calm, premium. No jargon. (DESIGN.md identity)
- Run terminal commands prefixed with `rtk` (GUARDRAILS.md).
- After changes run `rtk npm run check` and ensure it passes.

---

### Task 1: Fix Import/Export error messages (P1/P2)

**Files:**
- Modify: `src/components/notes/ImportExportButtons.tsx:14-16, 26-28` (error branches)

**Interfaces:**
- Consumes: `exportNotesToFolder`, `importNotesFromFolder` (from `../../lib/notesPort`) which reject with `unknown`.
- Produces: human-readable error strings; failed status rendered in `text-danger`.

- [ ] **Step 1: Add a safe error-message helper and use it**

At the top of `ImportExportButtons.tsx` (after imports), add:
```tsx
function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
```

Replace the two `catch` blocks. Current (lines 14-16):
```tsx
    } catch (e) {
      setStatus(`Export failed: ${e}`);
    }
```
New:
```tsx
    } catch (e) {
      setStatus(`Export failed: ${errorMessage(e)}`);
    }
```

Current (lines 26-28):
```tsx
    } catch (e) {
      setStatus(`Import failed: ${e}`);
    }
```
New:
```tsx
    } catch (e) {
      setStatus(`Import failed: ${errorMessage(e)}`);
    }
```

- [ ] **Step 2: Render failed status in danger color**

Current (line 40):
```tsx
      {status && <span className="text-xs text-text-tertiary">{status}</span>}
```

New (danger when the status starts with "Export failed" or "Import failed"):
```tsx
      {status && (
        <span
          className={
            "text-xs " +
            (status.startsWith("Export failed") || status.startsWith("Import failed")
              ? "text-danger"
              : "text-text-tertiary")
          }
        >
          {status}
        </span>
      )}
```

- [ ] **Step 3: Write a failing test for error rendering**

Create `src/components/notes/ImportExportButtons.test.tsx`:
```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ImportExportButtons } from "./ImportExportButtons";

vi.mock("../../lib/notesPort", () => ({
  exportNotesToFolder: vi.fn(),
  importNotesFromFolder: vi.fn(),
}));

import { exportNotesToFolder, importNotesFromFolder } from "../../lib/notesPort";

describe("ImportExportButtons errors", () => {
  it("shows a readable message (not [object Object]) on export failure", async () => {
    vi.mocked(exportNotesToFolder).mockRejectedValueOnce(new Error("disk full"));
    render(<ImportExportButtons />);
    fireEvent.click(screen.getByRole("button", { name: /export/i }));
    expect(await screen.findByText("Export failed: disk full")).toBeInTheDocument();
  });

  it("renders the failed status in danger color", async () => {
    vi.mocked(exportNotesToFolder).mockRejectedValueOnce(new Error("disk full"));
    render(<ImportExportButtons />);
    fireEvent.click(screen.getByRole("button", { name: /export/i }));
    const status = await screen.findByText(/Export failed/);
    expect(status.className).toContain("text-danger");
  });

  it("shows success count on export", async () => {
    vi.mocked(exportNotesToFolder).mockResolvedValueOnce(3);
    render(<ImportExportButtons />);
    fireEvent.click(screen.getByRole("button", { name: /export/i }));
    expect(await screen.findByText("Exported 3 notes.")).toBeInTheDocument();
  });
});
```

- [ ] **Step 4: Run the new test to verify it fails before the fix**

Run: `rtk npm run test:run src/components/notes/ImportExportButtons.test.tsx`
Expected: the first test FAILS with the old code (status would be "Export failed: Error: disk full" or "[object Object]"). After Step 1-2 it PASSES with exactly "Export failed: disk full".

- [ ] **Step 5: Run full check**

Run: `rtk npm run check`
Expected: exit 0.

- [ ] **Step 6: Commit**

```bash
rtk git add src/components/notes/ImportExportButtons.tsx src/components/notes/ImportExportButtons.test.tsx
rtk git commit -m "fix(notes): readable import/export error messages in danger color"
```

---

### Task 2: Improve first-launch empty-state copy (P3)

**Files:**
- Modify: `src/views/NotesView.tsx:346-355` (editor EmptyState), `:263` (sidebar "No notes yet")

**Interfaces:**
- Consumes: `EmptyState` component (props: `icon`, `title`, `description`, `actionLabel`, `onAction`), `handleNewNote`.
- Produces: a first-launch editor empty state that names what Aria notes can do (Markdown, task lists, projects).

- [ ] **Step 1: Update the editor EmptyState description**

Current (lines 346-355):
```tsx
          <div className="flex h-full items-center justify-center p-6">
            <EmptyState
              icon={PenLine}
              title="Select a note"
              description="Choose a note from the list or start a new one."
              actionLabel="New note"
              onAction={handleNewNote}
            />
          </div>
```

New (teach the app model; keep title short and calm):
```tsx
          <div className="flex h-full items-center justify-center p-6">
            <EmptyState
              icon={PenLine}
              title="Start writing"
              description="Notes support Markdown, task lists, and project organization. Pick one from the list or create your first."
              actionLabel="New note"
              onAction={handleNewNote}
            />
          </div>
```

- [ ] **Step 2: Keep the sidebar message as the primary CTA (no change needed)**

The sidebar "No notes yet. Create one to get started." (line 263) is the correct primary call to action. Leave it unchanged — the editor EmptyState is the secondary guidance. Do NOT duplicate the "No notes yet" wording in the editor pane (avoids the competing-message issue from the critique).

- [ ] **Step 3: Verify the existing test still expects "Select a note"**

The NotesView test at `NotesView.test.tsx` line 118 asserts `screen.getByText("Select a note")`. Since we changed the title to "Start writing", update that assertion.

In `NotesView.test.tsx`, change line 118:
```tsx
    expect(screen.getByText("Select a note")).toBeInTheDocument();
```
to:
```tsx
    expect(screen.getByText("Start writing")).toBeInTheDocument();
```

Also check line 307 and 357 reference "Select a note" — update those to "Start writing" as well:
- Line 307: `expect(screen.getByText("Select a note")).toBeInTheDocument();` → `"Start writing"`
- Line 357/358 area: the editor motion test queries `getByRole("region", { name: "Note editor" })` — unaffected. But the deletion test at line 307 uses "Select a note". Update it.

Search the whole test file for `"Select a note"` and replace all occurrences with `"Start writing"`.

- [ ] **Step 4: Run the NotesView tests**

Run: `rtk npm run test:run src/views/NotesView.test.tsx`
Expected: all pass with the updated copy.

- [ ] **Step 5: Verify build + guardrails**

Run: `rtk npm run check`
Expected: exit 0.

- [ ] **Step 6: Commit**

```bash
rtk git add src/views/NotesView.tsx src/views/NotesView.test.tsx
rtk git commit -m "fix(notes): teach app model in first-launch empty state"
```

---

## Self-Review (Plan 4)

1. **Spec coverage:** Import/Export error strings ✓ (Task 1), danger color ✓ (Task 1), first-launch copy ✓ (Task 2). All Plan-4 findings covered.
2. **Placeholder scan:** No TBD. Real code + tests. The "Empty note" preview wording from the critique is handled in Plan 2 (NoteListItem) — not here.
3. **Type consistency:** `errorMessage(e: unknown): string` used in both catch blocks. `status` string format "Export failed: <msg>" matches the danger-color check in Task 1 Step 2. Test file mocks `../../lib/notesPort` with the same export names used by the component. Consistent.
