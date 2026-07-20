---
target: Notes tab (src/views/NotesView.tsx)
total_score: 22
p0_count: 3
p1_count: 2
timestamp: 2026-07-17T02-44-02Z
slug: src-views-notesview-tsx
---
Method: dual-agent (A: design review sub-agent · B: detector/browser sub-agent)

# Critique — Aria Notes Tab (src/views/NotesView.tsx)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2 | Save status stale across note switches; first edit never triggers it; import/export status invisible when a note is open |
| 2 | Match System / Real World | 3 | "Rule" button vs aria-label "Divider"; "Block code" jargon |
| 3 | User Control and Freedom | 3 | No Esc to close editor; no undo-after-delete |
| 4 | Consistency and Standards | 2 | Violates own DESIGN.md: no PageContainer/PageHeader, `lg:` split instead of `desk:`, off-scale text-xl header, link-form buttons missing `pressable` |
| 5 | Error Prevention | 1 | Two verified silent data-loss paths (first-edit swallow, task-list corruption) |
| 6 | Recognition Rather Than Recall | 1 | Note list invisible while a note is open at desktop width (P0-1) |
| 7 | Flexibility and Efficiency | 2 | No new-note/search shortcuts; toolbar = 15 raw tab stops, no roving tabindex |
| 8 | Aesthetic and Minimalist Design | 3 | Calm, handsome reading surface; crowded list header, triple-nested borders, permanent 16-button toolbar |
| 9 | Error Recovery | 3 | Inline "Save failed — retry" + load retry are real; failure replaces the aria-live span so it's never announced |
| 10 | Help and Documentation | 2 | Teaching empty state + shortcut tooltips; nothing else |
| **Total** | | **22/40** | **Acceptable — significant improvements needed** |

## Anti-Patterns Verdict

**LLM assessment:** mostly clean, one confirmed tell — the accent side-stripe. NoteListItem.tsx:31 active state `border-l-2 border-l-accent bg-accent/15` is the flagged pattern; the tinted fill alone says everything, and the 2px stripe shifts row text on selection. No gradient text, no glassmorphism, radii within contract, no eyebrows, no decorative motion. Empty state teaches the app model (good) — while advertising task lists, the one feature that corrupts data (P0-2).

**Deterministic scan:** CLI detector on NotesView.tsx + components/notes: exit 0, zero findings. Live-DOM detector (both list and editor-open states): 2 findings — `clipped-overflow-container` (root shell `div.overflow-hidden` clips a positioned child; consistent with the occluded New-note button, P1-1) and `skipped-heading` (h2 "Notes" → h4 note titles, no h3). Also observed: `[tiptap warn] Duplicate extension names found: ['link']` — Link extension registered twice in NoteEditor.

## Overall Impression

Materials premium — palette, prose typography, dialog craft, authored error paths. Room unusable: at the default 1200×800 window, opening any note hides the note list (P0-1), occludes the New-note button (P1-1), and editing any task-list note corrupts it (P0-2). A Bear/Linear-fluent user trusts this surface ~90 seconds. Most damage flows from three small defects, not taste.

## What's Working

1. **ConfirmDialog** — explicit verb labels, safe initial focus, verified focus trap + restore, busy guard on Esc/backdrop. Textbook destructive-action UX.
2. **`.note-prose` typography** (index.css:306–388) — serif headings + text-wrap balance, 1.72 line-height, correct code/quote/hr, survives unbroken-word torture, correct in both themes.
3. **Designed error paths** — inline "Save failed — retry" with real retry, load-error retry, readable import/export failures in danger color.

## Priority Issues

- **[P0] Note list invisible when a note is open (desktop).** NotesView.tsx:241 `showMobileEditor && "hidden lg:flex"` — missing `flex-col`. Aside computes flex-direction:row; list collapses to a ~16px sliver painted under the editor (editor's persisted enter-transform creates a stacking context). Cannot see or switch notes while editing. Fix: `"hidden lg:flex lg:flex-col"`. → $impeccable polish
- **[P0] Task lists silently destroyed on any edit.** markdown.ts:30 raw `marked.parse` GFM output doesn't match Tiptap TaskItem parseHTML → `- [ ]` renders as plain bullets; on autosave `- [x] Fix toolbar` became `-   Fix toolbar` (verified live). Data corruption vs the "Obsidian-compatible" pitch. Fix: map marked output to `<ul data-type="taskList"><li data-type="taskItem" data-checked>`; turndown side already handles reverse. → $impeccable harden
- **[P0] First edit after opening a note never saved.** NoteEditor.tsx:58 sets skipNextUpdate before setContent, but Tiptap setContent doesn't emit update by default — flag survives, swallows first real keystroke (verified live: keystroke → no save scheduled). Fires for any note that doesn't round-trip byte-identical (most). Fix: delete the skipNextUpdate mechanism. → $impeccable harden
- **[P1] New-note button renders outside its panel, unclickable.** NotesView.tsx:246–253 header min-content (~311px) overflows the 280px column (grid min-width:auto). Button rect breaches panel edge; hit-test lands on editor; fully occluded with a note open; still in tab order — invisible focus (WCAG 2.4.7). Fix: icon-only ghost Export/Import or overflow menu; min-w-0; relocate import/export status. → $impeccable layout
- **[P1] Toolbar wraps badly at default window; keyboard-hostile.** Lone "Redo" wraps at 1200px; mid-group split at 800px. role="toolbar" but 15 raw tab stops. Fix: roving tabindex + arrow keys; collapse trailing groups at narrow widths. → $impeccable layout / polish

## Persona Red Flags

**Alex (power user):** no Ctrl+N or any new-note shortcut and the button is dead when a note is open; can't switch notes while editing; Esc does nothing in editor; Undo/Redo waste toolbar space; Close X sits 36px from Delete.

**Sam (screen reader / keyboard):** tabs onto invisible occluded New-note button (focus paints under editor); 15 toolbar tab stops; save failure replaces the aria-live span → never announced; import/export status has no live region, auto-clears in 3s. Good: aria-live save status, labeled controls, aria-pressed toggles, global focus outline, dialog focus management.

**Riley (stress tester):** task-list note corrupted by touching it; one-keystroke edit then switch/quit = silent loss; refresh mid-edit loses ≤700ms typing (acceptable). Handled: long-word wrap, Untitled fallback, double-click guard, delete-during-save, both empty states (filter-empty lacks clear-filters action).

## Cognitive Load — 4/8 failed

Toolbar = 16 always-on options (groups ≤4, surface 16-wide); working memory (list invisible while editing); progressive disclosure (Import/Export permanent at top rank); grouping (library-level ops share cluster with item-level New note — that cluster's width causes P1-1). Worst decision point: list-panel header.

## Emotional Journey

Peak: 180ms editor enter + serif title. Destructive moment genuinely reassuring (dialog). Trust erosion: Saving…→Saved flicker with 11px title-field shift each cycle; "Saved" persists onto untouched notes. End: every exit is a jump cut — no exit vocabulary exists. Delight: none beyond the entry slide; glow-pulse never used here.

## Minor Observations

- List preview keeps `1.` markers, stray `---`, code fences.
- Turndown emits `-   ` three-space bullets + blank lines between items — ugly for Obsidian export.
- noteAutosave.ts default 1000ms vs wired 700ms — dead default.
- Delete dialog title text-base font-medium — light for the stakes; danger fill low-drama in dark theme; scrim bg-bg/40 faint; dialog uses bespoke shadow, not shadow-lift.
- Editor card in bordered grid in window chrome = three nested rounded borders.
- Link popover: `absolute left-3 top-full` pins form to toolbar far-left, ~900px from the Link button; empty "Set" silently closes; Set/Remove missing pressable + transition-colors. [P2]
- Save-status span unreserved width → 11px title shift; app-level saveStatus persists across notes. [P2]
- Contract drift: no PageContainer/PageHeader (DESIGN.md lists Notes in wide tier), lg: vs desk: split, text-xl off-scale, --editor-measure constrains title row only — title/prose left edges misalign. [P3]
- h2→h4 heading skip (detector + manual agree).
- Tiptap duplicate 'link' extension registration.
- Serif boundary respected; sanitizePastedHtml does real trust-boundary work.

## Questions to Consider

1. Why do Import/Export — monthly operations — occupy the most valuable 180px of the list panel at equal rank with New note? That crowding is the direct cause of the broken layout.
2. If Obsidian-compatible markdown storage is the contract, why isn't round-trip idempotence a tested invariant? One `expect(htmlToMarkdown(markdownToHtml(md))).toBe(md)` fixture over seeded notes would have caught P0-2 and the bullet noise.
3. Does a calm, premium notes surface want a permanent 16-button toolbar — or a selection bubble menu + markdown input rules, letting the serif page stand alone?

## Beauty & Motion Opportunities (within contract)

- Save moment: fixed-width status slot; "Saved" enters via motion-disclosure-enter; single motion-glow-pulse after a long burst — the missing micro-delight.
- Exits: add motion-overlay-exit / motion-dialog-exit (120ms fast token, reduced-motion registered) for delete dialog + link form — peak-end says spend 120ms here.
- List re-sort: defer re-sort until list loses/regains focus (Bear's answer) — zero motion, no teleporting rows.
- Task checkboxes (post P0-2): motion-task-check-enter/-ripple already in vocabulary, unused here — free on-contract delight.
- Empty state: motion-view-enter when a note closes so closing doesn't feel like a blink.
