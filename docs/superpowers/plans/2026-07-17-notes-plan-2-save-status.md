# Notes Plan 2 — Save-Status Stability & Announcement (P2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the note editor's save indicator honest and calm: it must not jiggle the title on every keystroke, must not show "Saved" on a note the user never touched, and must announce save failures to assistive tech.

**Architecture:** `NotesView` owns a single `saveStatus` state (`idle | saving | saved | error`) rendered as a small text slot beside the note title. Two problems: the slot has no reserved width (so switching text shifts the title input ~11px each 700ms autosave cycle), and the status is app-level so it persists across note switches. Also, the error state currently *replaces* the `aria-live` region with a plain button, so screen readers never hear the failure. This plan reserves the slot width, keeps one persistent `aria-live` region across all states, and resets the status to `idle` whenever a different note becomes active.

**Tech Stack:** React 18 + TypeScript, Tailwind CSS v4, Vitest 2 + Testing Library (jsdom).

## Global Constraints

Identical to Notes Plan 1's "Global Constraints" section — npm, `npx vitest run <path>`, `npm run check` before the final commit, defined color tokens only, `desk:` not `lg:`, Conventional Commit messages, no `git push`. Assume all of them here.

Additional for this plan:
- `check:ui-patterns` requires every `text-*` color to be a defined token. `text-text-tertiary`, `text-danger`, `text-success` are all valid. Do **not** invent new tokens.

---

### Task 1: Reserve the status slot, keep one live region, and reset status on note change

**Files:**
- Modify: `src/views/NotesView.tsx`
- Test: `src/views/NotesView.test.tsx`

**Interfaces:**
- Consumes: the existing `saveStatus` state and `flushPendingSave` in `NotesView` (already present).
- Produces: no new exports. Behavioral contract: while a note is open there is always exactly one element with `aria-live="polite"` in the editor header; opening/switching to a note sets `saveStatus` to `idle`.

- [ ] **Step 1: Write the failing tests**

Open `src/views/NotesView.test.tsx`. Add this `describe` block at the **end** of the file:

```tsx
describe("NotesView save status", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notesRepo.getAllNotes).mockResolvedValue(notes);
    vi.mocked(notesRepo.updateNote).mockResolvedValue(undefined);
    vi.mocked(projectsRepo.getAllProjects).mockResolvedValue([]);
  });

  it("keeps a single persistent polite live region while a note is open", async () => {
    const { container } = render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    await screen.findByDisplayValue("First");
    expect(container.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
  });

  it("does not show a stale saving/saved indicator on a freshly opened note", async () => {
    render(<NotesView />);
    fireEvent.click(await screen.findByText("First"));
    await screen.findByDisplayValue("First");
    fireEvent.change(screen.getByLabelText("Note content"), { target: { value: "edited body" } });
    fireEvent.click(screen.getByText("Second"));
    await screen.findByDisplayValue("Second");
    expect(screen.queryByText("Saving…")).not.toBeInTheDocument();
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/views/NotesView.test.tsx -t "save status"`
Expected: FAIL.
- The first test fails because in the current code the `error` branch renders a `<button>` **instead of** the `aria-live` span, so the live region is not guaranteed to be the single persistent element — but more directly, the current markup is fine in idle so this test may pass; the one that reliably fails is the second.
- The second test fails because after switching notes the flushed save sets `saveStatus` to `"saved"` and nothing resets it, so "Saved" is shown on the freshly opened "Second" note.

(If the first test passes at this point, that is acceptable — it becomes a guard for the markup change in Step 3. The second test is the one that must be red now.)

- [ ] **Step 3: Reset status on every note change**

In `src/views/NotesView.tsx`, add `setSaveStatus("idle")` at three places where a different note becomes active.

3a. In the `initialNoteId` effect, the match branch. Replace:

```tsx
    if (match) {
      setActiveNote(match);
      setTitle(match.title);
      setContent(match.content_markdown);
      setShowMobileEditor(true);
    }
```

with:

```tsx
    if (match) {
      setActiveNote(match);
      setTitle(match.title);
      setContent(match.content_markdown);
      setSaveStatus("idle");
      setShowMobileEditor(true);
    }
```

3b. In `handleNewNote`, the `if (newNote)` branch. Replace:

```tsx
      if (newNote) {
        setActiveNote(newNote);
        setTitle("");
        setContent("");
        setShowMobileEditor(true);
      }
```

with:

```tsx
      if (newNote) {
        setActiveNote(newNote);
        setTitle("");
        setContent("");
        setSaveStatus("idle");
        setShowMobileEditor(true);
      }
```

3c. In `handleSelectNote`. Replace:

```tsx
  const handleSelectNote = async (note: Note) => {
    await flushPendingSave();
    setActiveNote(note);
    setTitle(note.title);
    setContent(note.content_markdown);
    setShowMobileEditor(true);
  };
```

with:

```tsx
  const handleSelectNote = async (note: Note) => {
    await flushPendingSave();
    setActiveNote(note);
    setTitle(note.title);
    setContent(note.content_markdown);
    setSaveStatus("idle");
    setShowMobileEditor(true);
  };
```

- [ ] **Step 4: Reserve the slot width and keep one live region across all states**

Still in `src/views/NotesView.tsx`, replace this entire block (the status/retry conditional in the editor header):

```tsx
                {saveStatus === "error" ? (
                  <button
                    type="button"
                    onClick={() => void flushPendingSave()}
                    className="rounded-button text-xs text-danger underline-offset-2 hover:underline pressable"
                  >
                    Save failed — retry
                  </button>
                ) : (
                  <span aria-live="polite" className="text-xs text-text-tertiary">
                    {saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved" : ""}
                  </span>
                )}
```

with (one always-present `aria-live` region; fixed min-width so the title never shifts during the normal saving→saved cycle; the error state renders the retry control *inside* the same live region so it is announced):

```tsx
                <span
                  aria-live="polite"
                  className="min-w-[4rem] shrink-0 text-right text-xs text-text-tertiary"
                >
                  {saveStatus === "error" ? (
                    <button
                      type="button"
                      onClick={() => void flushPendingSave()}
                      className="text-danger underline-offset-2 hover:underline pressable"
                    >
                      Save failed — retry
                    </button>
                  ) : saveStatus === "saving" ? (
                    "Saving…"
                  ) : saveStatus === "saved" ? (
                    "Saved"
                  ) : (
                    ""
                  )}
                </span>
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/views/NotesView.test.tsx`
Expected: PASS — the two new tests pass, and the pre-existing `NotesView save error retry` test (which asserts no "Save failed" text in idle state) still passes.

- [ ] **Step 6: Run the full quality gate**

Run: `npm run check`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/views/NotesView.tsx src/views/NotesView.test.tsx
git commit -m "fix(notes): stabilize and announce the save-status indicator"
```

---

## Deliberately not doing in this plan

- **Removing the unused `delayMs = 1000` default in `noteAutosave.ts`.** The call site already passes `700`, so the default is dead code, not a bug. Changing it risks nothing but adds churn to a well-tested file — skip (YAGNI). Revisit only if the default ever becomes the live value.
- **Animating the "Saved" text in.** Adding an entrance animation to a status that toggles every 700ms would re-introduce the very busyness this plan removes. The reserved width is the correct fix.

## Self-Review checklist

- [ ] `setSaveStatus("idle")` added in all three note-activation paths (initial effect, `handleNewNote`, `handleSelectNote`).
- [ ] Exactly one `aria-live="polite"` element renders when a note is open, in every status state including `error`.
- [ ] The status slot has a fixed `min-w-[4rem]`.
- [ ] `npm run check` passes.
