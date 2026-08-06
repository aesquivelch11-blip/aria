---
status: accepted
---

# Databases tab: simplicity is the senior partner

The Databases tab replicates Notion's database concept, but when "more capable, like Notion" and "quieter, less overwhelming" collide, **less overwhelming wins by default**. We apply a two-tier rule:

- **Baseline table mechanics** (typed columns, cell editing, filter, sort, find) must just work and stay simple. They are table stakes and don't have to justify themselves.
- **Power features** (anything that adds a new concept, mode, or surface) are guilty until proven innocent: they survive only if they serve Aria's **life-tracking** purpose, and then only in the lightest form that works.

Consequence: features are **cut or starved by default** rather than finished for parity's sake (see ADR-0002 for the board view). Rollups and formula columns are explicitly out of scope — they are generic power-tool features that do not pay rent for life-tracking. "Less overwhelming" is interpreted as *every visible control actually works*, not *fewer clicks than Notion*.
