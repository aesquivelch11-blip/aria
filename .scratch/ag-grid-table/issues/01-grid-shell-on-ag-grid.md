# 01 — Grid shell on AG Grid

**What to build:** The Databases tab renders its table with the new grid engine, fully skinned with Aria's design tokens (light mode), showing every Column with its type's basic display and the View's persisted widths. Everything that lives outside the grid — View tabs, type-aware filters and sort, the Board view, save paths, dialogs — keeps working exactly as before. The engine loads only when the Databases tab opens, never at app startup.

**Blocked by:** None — can start immediately.

**Status:** ready-for-agent

- [x] Table renders all ten Column types with correct basic display (text, formatted numbers, date, select labels, checkboxes, stars, url links, currency, relation titles where cheap)
- [x] Grid background, surfaces, borders, text, and accents map to Aria tokens — no hard-coded colors; token-contract and contrast checks pass
- [x] View tabs, filters, sort, Board view, and all workspace-owned behaviors keep working (workspace seam intact)
- [x] Column widths render from the View config
- [x] Grid chunk loads only with the Databases tab (bundle verified)
- [x] Old hand-rolled table code and its tests removed; workspace tests still green
