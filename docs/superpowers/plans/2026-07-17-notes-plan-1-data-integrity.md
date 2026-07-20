# Notes Plan 1 — Data Integrity & Core Layout (P0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop the three data-loss / broken-layout defects in the Notes tab: task-list checkboxes destroyed on save, the first keystroke after opening a note silently dropped, and the note list becoming invisible whenever a note is open at desktop width.

**Architecture:** Aria is a Tauri desktop app. Notes are stored as Markdown in SQLite. The editor (Tiptap) shows rich text; `markdownToHtml` / `htmlToMarkdown` bridge storage and editor. The Notes screen (`NotesView`) is a two-pane split (list + editor). These fixes touch the Markdown bridge, the editor's content-sync effect, and the split-pane responsive classes.

**Tech Stack:** React 18 + TypeScript, Tiptap 3, `marked` 18, `turndown` 7, Tailwind CSS v4, Vitest 2 + Testing Library (jsdom).

## Global Constraints

Apply to **every** task in this plan and in Notes Plans 2–5.

- Package manager is **npm**. Run all commands from the repo root `C:\Users\aesqu\projects\Life-tracker`.
- Run one test file: `npx vitest run <path>`. Run the whole suite: `npm run test:run`.
- Full quality gate (must pass before the final commit of each plan): `npm run check` — this runs `tsc && vite build`, then `check:contrast`, `check:ui-patterns`, `check:motion`, and `test:run`, in that order. If any step fails, the fix is not done.
- **Colors:** never write a raw hex in a component. Only use Tailwind color classes whose token is defined in `src/index.css` (`bg`, `surface`, `surface-elevated`, `border`, `text`, `text-secondary`, `text-tertiary`, `accent`, `accent-hover`, `accent-foreground`, `success`, `warning`, `danger`). `check:ui-patterns` fails the build on an undefined color token.
- **Breakpoint:** the desktop split point is the custom `desk:` variant (68rem / 1088px), **not** `lg:`. Do not introduce new `lg:` classes in `NotesView`.
- **Motion:** durations only via the CSS tokens (120/180/220ms, plus 500ms glow and 1.1s skeleton); easings only `--motion-ease-standard` / `--motion-ease-emphasized`; never `animation-delay`; never `transition-all`. (No motion changes in this plan; this constraint matters in Plan 5.)
- Commit messages use Conventional Commits, matching the repo (e.g. `fix(notes): …`, `test(notes): …`). Do not amend commits; make a new commit per task.
- Never run `git push`, `git reset --hard`, or delete files outside the ones named in a task.

---

### Task 1: Map Markdown task lists to Tiptap's task-list markup

**Problem being fixed:** `markdownToHtml` returns `marked`'s GFM output for `- [ ] item` as `<ul><li><input type="checkbox"> item</li></ul>`. Tiptap's TaskList/TaskItem extensions do **not** recognize that markup, so the editor renders the items as plain bullets and, when it serializes back, the checkbox is gone — permanently converting `- [x] Done` into `-   Done`. The fix rewrites `marked`'s checkbox lists into the exact structure Tiptap expects (`<ul data-type="taskList"><li data-type="taskItem" data-checked="…">`).

**Files:**
- Modify: `src/lib/markdown.ts`
- Test: `src/lib/markdown.test.ts`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `markdownToHtml(markdown: string): string` — unchanged signature; now returns task lists as `<ul data-type="taskList"><li data-type="taskItem" data-checked="true|false">…</li></ul>`. `htmlToMarkdown(html: string): string` is unchanged (its existing `taskListItem` turndown rule already handles the reverse direction). Plan 4 consumes neither.

- [ ] **Step 1: Write the failing tests**

Open `src/lib/markdown.test.ts`. It already has a `describe("Markdown conversion", …)` block. Add these two tests **inside** that existing `describe` block, after the last `it(...)` and before the closing `});` of the describe:

```ts
  it("maps GFM task lists to Tiptap taskList markup so checkbox state survives the editor", () => {
    const html = markdownToHtml("- [x] Done\n- [ ] Open");
    expect(html).toContain('data-type="taskList"');
    expect(html).toContain('data-type="taskItem"');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain('data-checked="false"');
  });

  it("leaves a plain bullet list unchanged", () => {
    const html = markdownToHtml("- one\n- two");
    expect(html).not.toContain('data-type="taskList"');
    expect(html).toContain("<li>one</li>");
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/markdown.test.ts`
Expected: FAIL. The first new test fails because `markdownToHtml` currently returns `<ul>\n<li><input checked="" disabled="" type="checkbox"> Done</li>…` — there is no `data-type="taskList"`.

- [ ] **Step 3: Implement the transform**

In `src/lib/markdown.ts`, add this helper function immediately **above** the existing `export function markdownToHtml`:

```ts
// marked emits GFM task lists as <ul><li><input type="checkbox"> text</li></ul>,
// which Tiptap's TaskList/TaskItem do not recognize. Rewrite pure checkbox lists
// into Tiptap's expected structure so checkbox state survives the editor round trip.
function upgradeTaskLists(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("ul").forEach((ul) => {
    const items = Array.from(ul.children).filter((el) => el.tagName === "LI");
    if (items.length === 0) return;
    const allTasks = items.every((li) => li.querySelector('input[type="checkbox"]'));
    if (!allTasks) return;
    ul.setAttribute("data-type", "taskList");
    items.forEach((li) => {
      const box = li.querySelector('input[type="checkbox"]');
      const checked = box ? box.hasAttribute("checked") : false;
      if (box) box.remove();
      const body = li.innerHTML.trim();
      li.setAttribute("data-type", "taskItem");
      li.setAttribute("data-checked", checked ? "true" : "false");
      li.innerHTML =
        `<label><input type="checkbox"${checked ? " checked" : ""}><span></span></label><div>${body}</div>`;
    });
  });
  return doc.body.innerHTML;
}
```

Then change `markdownToHtml` to run the transform. Replace this exact existing block:

```ts
export function markdownToHtml(markdown: string): string {
  if (!markdown) return "<p></p>";
  return marked.parse(markdown, { async: false }) as string;
}
```

with:

```ts
export function markdownToHtml(markdown: string): string {
  if (!markdown) return "<p></p>";
  const html = marked.parse(markdown, { async: false }) as string;
  return upgradeTaskLists(html);
}
```

(`DOMParser` is available in the browser at runtime and under jsdom in tests — the same file already uses it in `sanitizePastedHtml`, so no import is needed.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/lib/markdown.test.ts`
Expected: PASS — all tests in the file, including the pre-existing round-trip test (`preserves writing structure through Markdown to HTML and back`), which still asserts `[x] Done` and `[ ] Open` survive.

- [ ] **Step 5: Commit**

```bash
git add src/lib/markdown.ts src/lib/markdown.test.ts
git commit -m "fix(notes): preserve task-list checkboxes through the editor round trip"
```

---

### Task 2: Save the first edit after opening a note, and register the link extension once

**Problem being fixed (two defects in one file):**
1. **First edit swallowed (confirmed reproduced live).** After opening a note, the *first* keystroke is silently dropped — no save is scheduled — and only the *second* keystroke saves. Verified in the running app on a task-list note: typing one character left the mocked DB's save count at 0 after 1.4s (twice the 700ms debounce); a second character saved. Root cause: Tiptap 3's `setContent` emits an update by **default** (`emitUpdate` defaults to `true`), and `NoteEditor` sets `skipNextUpdate.current = true` to swallow that one programmatic update. But when the programmatic `setContent` is a no-op — which happens for any note whose Markdown doesn't round-trip byte-identically (task lists, and lists Turndown reformats): the editor is initialized with `markdownToHtml(content)`, the sync effect then fires because `content !== htmlToMarkdown(editor.getHTML())`, and it calls `setContent(markdownToHtml(content))` with content the editor already holds → no document change → no update emitted → the flag is never consumed → it swallows the user's *first real keystroke*. The fix removes the fragile `skipNextUpdate` flag entirely and calls `setContent` with an explicit `{ emitUpdate: false }` (confirmed valid in the installed `@tiptap/core` types), so the programmatic set never emits and there is nothing to skip; the first keystroke always saves.
2. **Duplicate `link` extension.** Tiptap 3's `StarterKit` already includes the `link` extension, and the code also adds a standalone `Link`, producing the console warning `Duplicate extension names found: ['link']`. The fix disables StarterKit's built-in link (`link: false`) so the standalone `Link.configure({ openOnClick: false })` is the single registration.

**Files:**
- Modify: `src/components/notes/NoteEditor.tsx`
- Create: `src/components/notes/NoteEditor.test.tsx`

**Interfaces:**
- Consumes: `markdownToHtml` / `htmlToMarkdown` from Task 1's file (unchanged signatures).
- Produces: `NoteEditor` component, same props `{ content: string; onChange: (markdown: string) => void; editable?: boolean }`. Plan 4 will add the link-form behavior to this same file and relies on the toolbar button with accessible name `"Edit link"` and the input with accessible name `"Link URL"` continuing to exist.

- [ ] **Step 1: Write the failing test (duplicate-extension guard)**

Create `src/components/notes/NoteEditor.test.tsx` with exactly:

```tsx
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NoteEditor } from "./NoteEditor";

describe("NoteEditor extension configuration", () => {
  afterEach(() => vi.restoreAllMocks());

  it("registers the link extension exactly once (no duplicate-extension warning)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<NoteEditor content="hello" onChange={() => {}} />);
    await screen.findByLabelText("Note content");
    const sawDuplicate = warn.mock.calls
      .map((args) => args.join(" "))
      .some((message) => message.includes("Duplicate extension names"));
    expect(sawDuplicate).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/components/notes/NoteEditor.test.tsx`
Expected: FAIL — `expect(sawDuplicate).toBe(false)` receives `true`, because Tiptap logs `[tiptap warn]: Duplicate extension names found: ['link']` on render.

- [ ] **Step 3: Fix the editor configuration**

In `src/components/notes/NoteEditor.tsx`:

3a. Change the React import on line 7 from:

```tsx
import { useEffect, useRef, useState } from "react";
```

to (drop `useRef`, which becomes unused):

```tsx
import { useEffect, useState } from "react";
```

3b. Delete this line (currently line 22):

```tsx
  const skipNextUpdate = useRef(false);
```

3c. In the `StarterKit.configure({ … })` call, disable the built-in link. Replace:

```tsx
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
```

with:

```tsx
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: false,
      }),
```

3d. Simplify `onUpdate` (remove the skip guard). Replace:

```tsx
    onUpdate: ({ editor }) => {
      if (skipNextUpdate.current) { skipNextUpdate.current = false; return; }
      const html = editor.getHTML();
      const md = htmlToMarkdown(html);
      onChange(md);
    },
```

with:

```tsx
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      const md = htmlToMarkdown(html);
      onChange(md);
    },
```

3e. Fix the external-content sync effect (remove the skip, tell `setContent` not to emit). Replace:

```tsx
  useEffect(() => {
    if (editor && content !== undefined) {
      const currentMd = htmlToMarkdown(editor.getHTML());
      if (content !== currentMd) {
        skipNextUpdate.current = true;
        editor.commands.setContent(markdownToHtml(content));
      }
    }
  }, [content, editor]);
```

with:

```tsx
  useEffect(() => {
    if (editor && content !== undefined) {
      const currentMd = htmlToMarkdown(editor.getHTML());
      if (content !== currentMd) {
        editor.commands.setContent(markdownToHtml(content), { emitUpdate: false });
      }
    }
  }, [content, editor]);
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/components/notes/NoteEditor.test.tsx`
Expected: PASS.

- [ ] **Step 5: Run the existing suites that touch this area**

Run: `npx vitest run src/lib/markdown.test.ts src/views/NotesView.test.tsx src/components/notes/NoteToolbar.test.tsx`
Expected: PASS (all). This confirms the editor change didn't break the surrounding wiring.

- [ ] **Step 6: Manually verify the first-edit-save fix in the running app**

The first-edit-save behavior cannot be unit-tested: driving Tiptap keystrokes under jsdom throws `getClientRects is not a function` (ProseMirror needs real layout). Verify it live. Use **either** method:

- **Method A (real app):** `npm run tauri dev` (requires the Rust toolchain). When the app opens, complete onboarding, go to the **Notes** tab, and open a note that contains a task item (create one with a line `- [ ] test` if none exists, then re-open it so its content re-syncs — task-list notes are the reliable repro because their Markdown does not round-trip identically). Then type **one** character. **Expected:** the status text next to the title shows `Saving…` within ~1s and then `Saved`. **Before this fix**, the first character produced no `Saving…` and no save at all (only the second character saved).
- **Method B (browser shim):** `npm run dev`, then load `http://localhost:1420` in a browser, run the shim from Appendix A in the devtools console (it seeds fake notes and stubs the Tauri backend), click **Notes**, open the "Weekly review" note, type one character, and confirm `Saving…` appears. Also confirm the console **no longer** prints `Duplicate extension names found: ['link']`.

If you cannot run a browser or the Tauri build in this environment, leave Step 6 unchecked and note in your handoff that a human must confirm the first-edit-save behavior.

- [ ] **Step 7: Commit**

```bash
git add src/components/notes/NoteEditor.tsx src/components/notes/NoteEditor.test.tsx
git commit -m "fix(notes): save the first edit after opening a note and dedupe the link extension"
```

---

### Task 3: Keep the note list visible when a note is open, on the correct breakpoint

**Problem being fixed:** In `NotesView`, when a note is open (`showMobileEditor === true`), the list `<aside>` gets `hidden lg:flex` but **no** `flex-col`. At desktop width the aside becomes a flex **row**, so the list collapses to a ~16px sliver hidden behind the editor — you cannot see or switch notes while editing. The fix adds `flex-col`. While here, migrate the split from the wrong `lg:` breakpoint to the design-system `desk:` breakpoint (the other views already use `desk:`; `lg:` is 1024px, `desk:` is the intended 1088px split point).

**Files:**
- Modify: `src/views/NotesView.tsx`
- Test: `src/views/NotesView.test.tsx`

**Interfaces:**
- Consumes: `NoteEditor` (Task 2), `markdownToHtml` (Task 1) indirectly. No new exports.
- Produces: `NotesView` — the list `<aside>` (role `complementary`, accessible name `"Notes list"`) carries `desk:flex-col` when a note is open. Later plans rely on the `desk:` breakpoint being the split point.

- [ ] **Step 1: Write the failing test**

Open `src/views/NotesView.test.tsx`. Add this new `describe` block at the **end** of the file (after the last existing `describe(...)`, before the file's final blank lines):

```tsx
describe("NotesView split layout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getAllNotes).mockResolvedValue(notes);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  it("keeps the notes list as a flex column when a note is open", async () => {
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    await screen.findByDisplayValue("First");
    const list = screen.getByRole("complementary", { name: "Notes list" });
    expect(list.className).toContain("desk:flex-col");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/views/NotesView.test.tsx -t "keeps the notes list as a flex column"`
Expected: FAIL — the aside's class is currently `min-h-0 border-border bg-surface lg:border-r hidden lg:flex`; it contains neither `desk:flex-col` nor any `desk:` class.

- [ ] **Step 3: Fix the responsive classes**

In `src/views/NotesView.tsx`, make these four edits (they convert `lg:` → `desk:` and add `desk:flex-col`):

3a. The grid wrapper. Replace:

```tsx
      <div className="mx-auto grid h-full max-w-7xl grid-cols-1 overflow-hidden rounded-card border border-border bg-surface-elevated lg:grid-cols-[280px_minmax(0,1fr)]">
```

with:

```tsx
      <div className="mx-auto grid h-full max-w-7xl grid-cols-1 overflow-hidden rounded-card border border-border bg-surface-elevated desk:grid-cols-[280px_minmax(0,1fr)]">
```

3b. The list `<aside>` classes. Replace:

```tsx
        className={cn(
          "min-h-0 border-border bg-surface lg:border-r",
          showMobileEditor && "hidden lg:flex",
          !showMobileEditor && "flex flex-col",
        )}
```

with:

```tsx
        className={cn(
          "min-h-0 border-border bg-surface desk:border-r",
          showMobileEditor && "hidden desk:flex desk:flex-col",
          !showMobileEditor && "flex flex-col",
        )}
```

3c. The editor `<section>` class. Replace:

```tsx
        className={"min-h-0 border-border bg-surface" + (showMobileEditor ? " block" : " hidden lg:block")}
```

with:

```tsx
        className={"min-h-0 border-border bg-surface" + (showMobileEditor ? " block" : " hidden desk:block")}
```

3d. The mobile "Back to notes" button. Replace:

```tsx
                  className="rounded-button text-text-tertiary hover:text-text lg:hidden pressable"
```

with:

```tsx
                  className="rounded-button text-text-tertiary hover:text-text desk:hidden pressable"
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/views/NotesView.test.tsx`
Expected: PASS — the new test passes, and every pre-existing NotesView test still passes (the `desk:` change does not alter roles or text the other tests assert).

- [ ] **Step 5: Run the full quality gate**

Run: `npm run check`
Expected: PASS — build, contrast, UI-pattern, motion, and the whole test suite all green. If `check:ui-patterns` complains about a color token, re-check that you only changed breakpoint prefixes, not color classes.

- [ ] **Step 6: Commit**

```bash
git add src/views/NotesView.tsx src/views/NotesView.test.tsx
git commit -m "fix(notes): keep the note list visible while editing and use the desk breakpoint"
```

---

## Self-Review checklist (run before handing off Plan 1)

- [ ] Task-list markdown maps to `data-type="taskList"` / `taskItem` / `data-checked` and plain lists are untouched (Task 1 tests green).
- [ ] `skipNextUpdate` is fully removed from `NoteEditor.tsx`, `setContent` is called with `{ emitUpdate: false }`, and `StarterKit.configure` includes `link: false` (Task 2).
- [ ] `NoteEditor.test.tsx` passes (no duplicate-extension warning).
- [ ] The aside has `desk:flex desk:flex-col` when a note is open, and no `lg:` classes remain in `NotesView.tsx` (Task 3). Verify with: `grep -n "lg:" src/views/NotesView.tsx` → no results.
- [ ] `npm run check` passes.
- [ ] First-edit-save confirmed live (Step 6 of Task 2) or explicitly flagged for a human.

---

## Appendix A — Browser shim for manual verification

The app is a Tauri desktop app; a plain browser has no SQL backend, so the Notes tab shows "Couldn't load notes." Paste this into the browser devtools console at `http://localhost:1420` (after `npm run dev`) to stub the Tauri backend with six seeded notes, then click the **Notes** nav item (and **Retry** if an error alert shows).

```js
(() => {
  const now = "2026-07-16 09:30:00";
  const db = {
    notes: [
      { id: 1, title: "Weekly review", content_markdown: "# Weekly review\n\n- [ ] Ship notes tab\n- [x] Fix toolbar", project_id: 1, created_at: now, updated_at: "2026-07-16 09:00:00" },
      { id: 2, title: "", content_markdown: "An untitled note.", project_id: null, created_at: now, updated_at: "2026-07-15 20:00:00" },
      { id: 3, title: "Groceries", content_markdown: "1. Eggs\n2. Spinach", project_id: null, created_at: now, updated_at: "2026-07-14 12:00:00" },
    ],
    projects: [{ id: 1, name: "Aria Redesign", status: "active", created_at: now, updated_at: now, description: "", goal_id: null }],
    nextId: 4,
  };
  const invoke = async (cmd, args) => {
    if (cmd === "plugin:sql|load") return args.db;
    if (cmd === "plugin:sql|select") {
      const q = args.query, v = args.values || [];
      if (/PRAGMA foreign_keys/i.test(q)) return [{ foreign_keys: 1 }];
      if (/FROM notes WHERE id = \$1/i.test(q)) return db.notes.filter((n) => n.id === v[0]);
      if (/FROM notes/i.test(q)) return [...db.notes].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      if (/FROM projects/i.test(q)) return db.projects;
      return [];
    }
    if (cmd === "plugin:sql|execute") {
      const q = args.query, v = args.values || [];
      if (/^INSERT INTO notes/i.test(q)) { const id = db.nextId++; const ts = new Date().toISOString().slice(0, 19).replace("T", " "); db.notes.push({ id, title: v[0], content_markdown: v[1], project_id: v[2], created_at: ts, updated_at: ts }); return [1, id]; }
      if (/^UPDATE notes SET/i.test(q)) { const n = db.notes.find((x) => x.id === v[0]); if (n) { const parts = q.match(/SET (.+) WHERE/i)[1].split(",").map((s) => s.trim()); for (const p of parts) { const m = p.match(/^(\w+) = \$(\d+)$/); if (m) n[m[1]] = v[Number(m[2]) - 1]; } n.updated_at = new Date().toISOString().slice(0, 19).replace("T", " "); } return [1, v[0]]; }
      if (/^DELETE FROM notes/i.test(q)) { db.notes = db.notes.filter((n) => n.id !== v[0]); return [1, 0]; }
      return [0, 0];
    }
    if (cmd === "plugin:dialog|open") return null;
    return null;
  };
  window.__TAURI_INTERNALS__ = { invoke, transformCallback: (cb) => { const id = Math.floor(Math.random() * 1e9); window["_" + id] = cb; return id; }, metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main" } } };
  localStorage.setItem("aria-onboarded", "true");
  return "shim installed, notes: " + db.notes.length;
})();
```
