# 07 — Edge "+" affordances

**What to build:** The table grows from its edges, Notion-style. A ghost "+" at the header's right end reveals on hover and opens an inline picker of the ten Column types; picking one adds the Column. A ghost "+" at the bottom-left of the visible rows area (reachable without scrolling, even in tall tables) adds a Row and focuses its Title Cell for immediate typing.

**Blocked by:** 02 — Core cell editing

**Status:** ready-for-agent

- [ ] Column "+" reveals on header hover and keyboard focus; the picker lists all ten Column types; picking adds the Column
- [ ] Row "+" reveals via the bottom-left hot zone with zero scrolling in a tall table; clicking adds a Row and focuses its Title Cell
- [ ] Buttons are hidden by default, never cover Cells, and carry aria-labels
- [ ] Hover-reveal behavior browser-verified (not jsdom-testable)
