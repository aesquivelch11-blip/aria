---
status: accepted
---

# Database directory is flat and manually ordered

The database list is a **flat, manually-ordered grid** — no folders, no pinning, no nested hierarchy, no directory-local search box. Order is set by drag-reordering the cards (wiring the dormant `sort_order` column via a new `reorderDatabases` repository function).

**Explicit no-s** (deliberate, will be re-suggested):
- **No folders/categories/nesting.** They are Notion-shaped complexity that ADR-0001 rejects, and they don't pay rent until there are far more databases than a life-tracker should have.
- **No pin/favorite/star.** Drag-reorder already covers "keep my daily-use databases on top" — a second ordering concept would be redundant.
- **No search box on the directory.** At handful-to-dozens scale the grid is scannable; instead, databases are indexed in the **global search palette** (they are missing from it today — only their rows are searchable), so find-by-name works where the user already looks.

Trade-off accepted: beyond dozens of databases this flat model will start to strain. The planned response is not "add folders" but "revisit scale" — folders remain out of scope until the strain is real.
