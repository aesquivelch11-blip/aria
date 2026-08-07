# 09 — Polish and verification pass

**What to build:** The final gate. Dark mode is verified by eye in both themes (the prototype only exercised light). Motion micro-interactions land per Aria's language — hover reveals on the edge "+" buttons and Cells, gentle editor/menu entrance — nothing gratuitous. The repo's design gates pass, the browser verification checklist passes (truncation regression, edge "+" reachability, single-click editing), and the full check suite is green.

**Blocked by:** 02, 03, 04, 05, 06, 07, 08

**Status:** ready-for-agent

- [ ] Dark mode: grid surfaces, text, borders, and accents verified in both themes
- [ ] Motion matches Aria's language; no gratuitous animation
- [ ] `check:design` and full `npm run check` green
- [ ] Browser checklist: no truncation anywhere; edge "+" reachable in tall tables; single-click editing confirmed
- [ ] Truncation bug explicitly regression-checked: column menu on the last Column of a wide table
