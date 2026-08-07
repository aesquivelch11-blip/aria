# 08 — Drag reorder and width persistence

**What to build:** Drag Rows to reorder them — Manual row order persists and stays shared with the Board view (ADR-0002). Drag Columns to reorder them — the order is global (ADR-0007). Drag Column width handles — sizes persist to the View config.

**Blocked by:** 01 — Grid shell on AG Grid

**Status:** ready-for-agent

- [ ] Row drag reorders and persists; the Board view reflects the same Manual row order
- [ ] Column drag reorders and persists globally
- [ ] Width drag resizes live and persists per View config
- [ ] Behavior tests cover the persistence paths
