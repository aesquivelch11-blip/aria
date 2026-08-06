---
status: accepted
---

# Relations are outward-only links

The `relation` column links a database row **outward** to Aria's built-in entities (task, goal, note, project, checkpoint, mission). It is deliberately *not* a Notion-style row-to-row relation between two user databases.

- **No database-to-database links.** You cannot make a Books row point at an Authors row. This closes the on-ramp to rollups/aggregation (see ADR-0001) — the moment databases link to each other, users want computed values across them.
- **Forward consumption only.** A relation is read from the database side: you view the linked entity as a chip and filter/see by it inside the database. The link pays rent as a filterable, integrated column ("show books tied to *this goal*").
- **No reverse view.** Target entities do **not** display their inbound links. Standing on a Goal, you will not see "database rows linked to me." This is deliberately deferred and *not pre-committed* — it is a cross-tab feature (a reverse-lookup across all database cells, plus new sections in the Goals/Tasks/Notes views) that would grow this work well beyond the Databases tab. Revisit only if a concrete need appears, as its own pass, built on solid forward relations.

**Trade-off accepted:** the value of linking a row to a goal is consumed from the database side, not from the goal. If a goal-side "linked items" view is ever wanted, forward relations here are the foundation it would build on.
