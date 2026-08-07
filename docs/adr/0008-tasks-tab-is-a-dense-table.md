---
status: accepted
---

# Tasks tab: the list is a dense table with hover previews

The Tasks tab used one card-wrapped, padded row per task — a lot of vertical
space for a single line of information. The layout is now **one dense table**
per filter view: column headers (Task, Due, Project, Tags), a group label row
per section (Overdue, Today, Upcoming, Someday), and ~36px rows.

Three decisions shaped it:

- **A table over cards.** Cards maximized each row's visual weight; a table
  makes scanning the day's list — the tab's primary job — a single glance.
  The Project column also surfaced information the cards never showed.
- **Hover previews, not hover edits.** Hovering a row (200ms intent delay)
  opens a read-only popover with notes, project, goal, recurrence, and tags.
  Clicking a row still opens the edit form exactly as before — the preview is
  purely additive, so the edit path gains no friction and nothing regresses.
  The popover is mouse-only and hidden from the accessibility tree: every
  piece of it is one click away in the edit form.
- **Drag-reorder survived inside the table.** Reordering stays per-group
  (one `SortableContext` per group under a single `DndContext`; a drop
  landing in another group is a no-op), and drags suppress the hover preview
  so it never paints over a row being moved.

Guidance for future changes: the table is the scan surface, the preview is
the glance, and the edit form is the authoring surface. Do not reintroduce
per-task cards in the Tasks tab, and do not make the preview interactive —
an interactive popover would need a hover gap, focus, and dismissal contract
that the one-click edit form already satisfies.
