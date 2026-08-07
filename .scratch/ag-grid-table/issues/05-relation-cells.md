# 05 — Relation Cells

**What to build:** Relation Cells display the target entity's human title (from the search index) instead of an id; a picker opens from the Cell and changes the target. Relations stay one-way outward links per ADR-0003 — target entities never show inbound links. Unset Relations show a calm empty state.

**Blocked by:** 02 — Core cell editing

**Status:** ready-for-agent

- [ ] Cell shows the target's human title; never an id
- [ ] Picker opens from the Cell; choosing a target commits the change
- [ ] Outward-only semantics preserved (ADR-0003); unset state renders cleanly
- [ ] Behavior tests cover display, change, and unset
