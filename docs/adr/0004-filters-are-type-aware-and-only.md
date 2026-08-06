---
status: accepted
---

# Filters are type-aware and AND-only

Filters were effectively broken: the value control was a plain text box that matched the raw stored cell value, so filtering a select/multi-select/relation/checkbox column required typing internal ids or JSON. The redesign:

- **Type-aware value controls.** The filter value input matches the column type — an option picker for select/multi-select, an entity picker for relation, a toggle for checkbox, a date control for date, a number field for number/currency/rating, a text field for text/url. You filter by *picking a real value*, never by typing an id.
- **AND-only.** Multiple filter rules combine with AND. No OR groups, no nested/compound conditions — that is power-user territory that breaks "less overwhelming" (ADR-0001).
- **Operator set:**
  - All types: `is`, `is_not`, `is_empty`, `is_not_empty`
  - Text / URL only: `contains` (kept — it is view-persistent, distinct from the ephemeral global search box)
  - Number / currency / rating: `>`, `<`, `≥`, `≤`
  - Date: `range` — a single operator with optional start and/or end bounds (start only = on-or-after, end only = on-or-before, both = between), inclusive. This replaces `before`/`after` **in the toolbar**. `before`/`after` are retained in the engine's operator union so any previously-saved view still evaluates; the UI simply no longer offers them.

Evaluation stays client-side over the in-memory rows/cells (unchanged from today); only the value semantics and controls change so matches are by real value/id rather than raw text.
