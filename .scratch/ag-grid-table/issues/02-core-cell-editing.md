# 02 — Core cell editing (text, number, date)

**What to build:** Cells edit on a single click (Notion/Airtable semantics). Text, number, and date Cells open their editors in place; Enter commits through the existing optimistic save path (per-Cell save status and errors stay visible), Escape reverts. Tab/arrow keys navigate Cells; Enter opens the editor from keyboard.

**Blocked by:** 01 — Grid shell on AG Grid

**Status:** ready-for-agent

- [ ] Single click opens the correct editor for text, number, and date Cells
- [ ] Enter commits and persists; a failed save surfaces the per-Cell error; Escape reverts
- [ ] Date editor matches Aria's existing date interaction patterns
- [ ] Tab/arrow navigation between Cells works; editor open/close via Enter/Escape
- [ ] Behavior tests cover open, commit, revert, and save-failure for each type
