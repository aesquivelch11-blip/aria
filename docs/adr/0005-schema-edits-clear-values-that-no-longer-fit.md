---
status: accepted
---

# Schema edits clear values that no longer fit

One principle governs every column schema change: **existing cell values are kept when they still fit the new shape and cleared when they don't — always behind a confirm that names how many cells will be cleared.** There is no undo anywhere in this tab, so a confirm is mandatory for any clear.

## Change column type

Any target type is allowed, including `relation`. On change:

- **Kept** when converting **to text** (cells are stored as strings, so text always fits) or **between numeric types** (number ↔ currency ↔ rating).
- **Cleared** for every other change.

## Edit column config

- **Rename** a select option — safe, no clear. Cells store the option *id*, not the label; rename only changes display.
- **Currency** symbol / decimals — safe, display-only.
- **Delete** a select option that cells use — those cells are cleared.
- **Shrink** rating max below values already entered — over-max cells are **cleared, not clamped**. Clearing keeps one consistent rule; clamping would silently rewrite data.

## Select must keep at least one option

Deleting the **last** remaining option of a select/multi-select is **blocked** — a zero-option select can hold nothing and is a dead-but-present control. If free text is what's wanted, the answer is changing the column type to text (which keeps the values), not emptying a select.
