---
status: accepted
---

# Board view is a starved kanban

The board (kanban) view is kept — kanban-by-status pays rent for life-tracking (a pipeline like To-read → Reading → Done) — but deliberately minimized per ADR-0001. Its final shape:

- **Groups by exactly one single-select column.** Multi-select grouping is disallowed outright (it silently destroyed a row's other selections on drag).
- **Inherits the table's visible columns and filter.**
- **Card content is per-view.** A view may pick which properties appear on its cards (`cardPropertyIds` in the view config); the fallback when unset is the first three non-empty properties. Empty cells render as nothing.
- **Drag** moves a card between columns (changes the group value) or reorders it within a column.
- **No sort.** Card order on a board is *always* manual.

Card order uses one shared "manual row order" (`sort_order`) — the same order the table shows when no explicit sort is applied. Wiring this also fixes the unused `reorderRows` repository function and gives the table drag-to-reorder. Because the board has no sort, the drag gesture is never conditionally disabled: it always works and always means one thing.

**Trade-off accepted:** you cannot have "board grouped by status with cards auto-sorted by due date." A computed order lives in the table; a hand-picked order lives on the board. This is deliberate — a future reader should not "add sort to the board" thinking it was an oversight.
