---
status: accepted
---

# Column order is global; views control visibility only

Column order is a property of the **database**, not of a view. Reordering a column by dragging its header affects every view. Per-view control is limited to **visibility** — which columns appear and in what (via the view's `visibleColumnIds`).

The toolbar's Properties-panel up/down reorder is removed; it was a second, per-view ordering mechanism that conflicted with global header drag-reorder. Two mechanisms for one thing is exactly the duplication ADR-0001 rejects.

Rationale: views in a life-tracker are different *lenses* over the same columns (All / Reading / Done) — they differ in filters and which columns show, not in column sequence. Per-view column order is Notion fidelity that doesn't pay rent here. Trade-off accepted: a view cannot show the same columns in a different order from another view.
