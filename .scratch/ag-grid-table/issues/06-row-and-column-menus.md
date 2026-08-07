# 06 — Row and column menus (portaled)

**What to build:** The ⋮ menus on Columns and Rows open as portaled popovers and can never truncate, in any scroll position. The Column menu offers sort (asc/desc/off), inline rename, change type, edit config, move left/right, and delete; the Row menu offers duplicate and delete. Destructive actions confirm; schema edits clear values that no longer fit (ADR-0005).

**Blocked by:** 02 — Core cell editing

**Status:** ready-for-agent

- [ ] Both menus open fully on the last Column and last Row of wide/tall tables — browser-verified (the old truncation bug class)
- [ ] Column menu: sort cycles, rename commits inline, type change clears values per ADR-0005, config opens, move left/right works, delete confirms
- [ ] Row menu: duplicate creates a copy, delete confirms
- [ ] Escape dismisses; menus have proper roles and labels
- [ ] Behavior tests cover each action and a11y roles
