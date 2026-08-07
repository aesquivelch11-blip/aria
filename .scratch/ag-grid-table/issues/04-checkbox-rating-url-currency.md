# 04 — Checkbox, rating, url, and currency Cells

**What to build:** The remaining simple Cell types work end to end: checkbox Cells toggle on click and on Space without entering edit mode; rating Cells render stars and pick a value by clicking a star; url Cells render as a clean link and open; currency Cells format with the Column's configured symbol and decimals.

**Blocked by:** 02 — Core cell editing

**Status:** ready-for-agent

- [ ] Checkbox toggles on click and on Space; carries an aria-label; never enters edit mode
- [ ] Rating renders stars; clicking a star picks and commits the value
- [ ] url renders as a link and opens in the app's existing link handling
- [ ] Currency formats per the Column's symbol and decimals config
- [ ] Behavior tests cover toggle, pick, and format
