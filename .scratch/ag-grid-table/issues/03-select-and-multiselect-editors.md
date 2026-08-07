# 03 — Select and multi_select popup editors

**What to build:** Select and multi_select Cells open untruncated dropdown popups listing the Column's Select options by label — never raw ids. multi_select shows checkboxes with colored chips for the selected options; click-outside commits, Escape reverts, Enter commits.

**Blocked by:** 02 — Core cell editing

**Status:** ready-for-agent

- [ ] Dropdowns show option labels; no raw option ids anywhere in open or closed states
- [ ] multi_select: checkboxes toggle chips live; selection persists on commit
- [ ] Popups never truncate — browser-verified on the last Column and last Row of a wide/tall table
- [ ] Escape reverts; click-outside commits; Enter commits
- [ ] Behavior tests cover open, toggle, commit, and revert
