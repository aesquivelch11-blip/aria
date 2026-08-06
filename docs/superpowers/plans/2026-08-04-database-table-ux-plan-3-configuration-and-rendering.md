# Plan 3 — Database Table: Configuration & Rendering Hygiene (P1/P2 + lint debt)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking. **If a referenced line number no longer matches, locate the symbol by name** — earlier plans in this series may have shifted lines.

## Goal

Finish the database-table UX workstream with the P1/P2 configuration and rendering gaps, plus the scoped lint debt:

1. **Column setup is guided** — the Add Property form explains each type and captures the configuration that actually affects rendering (select options incl. colors, rating max, currency symbol/decimals).
2. **Rendering accuracy** — currency shows grouping separators; dates use the runtime locale; select/multi-select pills render their configured colors.
3. **Overflow cue only when needed** — the gradient at the right edge of the table shows only when columns actually overflow.
4. **Lint debt cleared** — the 18 biome errors in the databases folder fixed with zero behavior change.

## Architecture

No new components, no new dependencies. All changes are in-place:

- `AddColumnForm` lives in `DatabaseWorkspace.tsx` (line 775) — it already posts name + type to `handleAddColumn` (359); extend it to also produce a `config` JSON string. Column type descriptions come from a small static map inside `DatabaseWorkspace.tsx` (no new file).
- `CellRenderer.tsx` is the single render surface — currency (`:149`), date (`:85`), select pills (`:21`) all fixed there.
- The overflow cue is a render-only concern of `DatabaseTableCanvas.tsx` (lines 143–147).
- Lint fixes are mechanical, per-error, verified by biome itself.

## Tech Stack

React 18 + TypeScript (strict) + Vite + Tailwind v4 + Vitest + RTL + `userEvent`. Tauri IPC via `src/db/repositories/databases`; **no browser verification** (table never renders in a plain browser).

## Global Constraints

- Prefix every shell command with `rtk`.
- **No browser verification** — component tests + `tsc` + biome only.
- Do not modify files outside `src/components/databases/` (unrelated uncommitted work elsewhere). `src/db/types.ts` is read-only — `DatabaseColumnConfig` already has the fields needed (verify: `options`, `symbol`, `decimals`, `max`, `targets`).
- No new dependencies, no new tokens/classes beyond existing ones. Select colors are rendered with inline `style={{ backgroundColor }}` — this is the established precedent in `DatabaseBoard.tsx` (~line 160, group dots).
- TDD: failing test first, then implementation, then that task's validation commands.
- Do not commit unless the user asks.

## File Structure

| File | Role |
|---|---|
| `src/components/databases/DatabaseWorkspace.tsx` | AddColumnForm config inputs + type descriptions |
| `src/components/databases/CellRenderer.tsx` | currency/date formatting, select colors |
| `src/components/databases/DatabaseTableCanvas.tsx` | conditional overflow cue |
| `src/components/databases/CellEditor.tsx` | lint fixes |
| `src/components/databases/DatabaseRecordPanel.tsx` | lint fixes |
| `src/components/databases/DatabaseViewToolbar.tsx` | lint fixes |
| `src/components/databases/DatabaseBoard.tsx` | lint fixes |
| `src/components/databases/DatabaseTableCanvas.test.tsx` / `CellRenderer.test.tsx` / `DatabaseWorkspace.test.tsx` | new tests |

## Implementation Tasks

### Task 1 — Guided Add Property form (type descriptions + config capture)

- [ ] 1.1 Read `AddColumnForm` (`DatabaseWorkspace.tsx:775`–~836) and `handleAddColumn` (line 359). Confirm the type `<select>` options (lines ~718–723 and ~818–829 — the form is rendered twice: once from the empty-state path at 681 with `initialType`, once for the toolbar path) and the `DatabaseColumnConfig` shape in `src/db/types.ts` (read-only reference).
- [ ] 1.2 Add a static description map next to `AddColumnForm` (module scope):
  ```ts
  const COLUMN_TYPE_HELP: Partial<Record<ColumnType, string>> = {
    text: "Free-form text or a URL.",
    number: "A numeric value.",
    currency: "A monetary amount.",
    date: "A calendar date.",
    select: "One choice from a list you define.",
    multi_select: "Any number of choices from a list you define.",
    checkbox: "A yes/no toggle.",
    rating: "A star rating.",
    relation: "A link to a row in another database.",
  };
  ```
  Render the description for the currently selected type as a small `text-text-tertiary` paragraph under the type select.
- [ ] 1.3 When the selected type is `select` or `multi_select`, render a `<textarea>` (reuse `TextInput`/`InputField` from `src/components/ui/InputField.tsx`) labeled "Options (one per line)"; parse to `SelectOption[]` with `{ id: slugified label, label, color: "" }` (slugify: lowercase, non-alphanumerics → `-`; no colors yet — colors arrive via Task 3 rendering, and editing them is out of scope).
- [ ] 1.4 When the selected type is `rating`, render a number input "Maximum" (1–10, default 5) → `config.max`. When `currency`: "Symbol" (default `$`) and "Decimals" (0–2, default 2) → `config.symbol` / `config.decimals`. Other types produce `config: "{}"`.
- [ ] 1.5 `handleAddColumn` (359): change signature to accept `(name: string, columnType: string, config: string)` and pass the built config string through to `repo.createColumn` (read `repo.createColumn` in `src/db/repositories/databases.ts` first — it may already accept `config`).
- [ ] 1.6 **Tests first** (DatabaseWorkspace.test.tsx): (a) choosing `select` reveals the options textarea; submitting creates a column with `config` containing the parsed options (assert via the mocked `repo.createColumn` call args); (b) choosing `currency` reveals Symbol/Decimals inputs and the config carries them; (c) choosing `text` submits `"{}"`.
- [ ] 1.7 Validation: `rtk npm run test:run -- src/components/databases/DatabaseWorkspace.test.tsx` and `rtk npm run source:lint`.

### Task 2 — Currency grouping & runtime-locale dates

- [ ] 2.1 Read the currency branch in `CellRenderer.tsx` (line 149). Current output is an unformatted number with the symbol. Render `{symbol}{Number(value).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}` — grouping separators appear; `decimals` comes from `parseConfig(config)` (default 2). Handle `Number.isNaN` (use `Number.isNaN`, not `isNaN`) → render the raw value as today.
- [ ] 2.2 Read the date branch (line 85–91). It hard-codes `"en-US"`. Change to the runtime locale: `new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(d)` (same options as today). Leave `DatabaseRecordPanel.tsx:44-45` (`formatRecordDate`) unchanged — it is out of scope (record panel, not table).
- [ ] 2.3 **Tests first** (CellRenderer.test.tsx): currency 1234.5 with symbol `$` and decimals 2 renders `$1,234.50`; date renders via `Intl.DateTimeFormat(undefined, ...)` — compute the expected string in the test with the same API so the assertion is locale-robust (e.g. `new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date("2026-01-15"))`).
- [ ] 2.4 Validation: `rtk npm run test:run -- src/components/databases/CellRenderer.test.tsx` and `rtk npm run source:lint`.

### Task 3 — Select/multi-select pills render configured colors

- [ ] 3.1 Read `SelectPills` (CellRenderer.tsx 21–44). It currently renders the option label only (background `bg-accent-surface-selected`). When `option.color` is present, render a color dot before the label:
  ```tsx
  {option.color && (
    <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: option.color }} />
  )}
  ```
  (Inline style is the established pattern — see the board group dot in `DatabaseBoard.tsx` ~line 160.) Apply in both the `select` and `multi_select` branches.
- [ ] 3.2 **Tests first**: an option with `color: "#f59e0b"` renders a dot with that background; an option without color renders none. (Existing `CellRenderer.test.tsx` already covers pills — extend it.)
- [ ] 3.3 Validation: `rtk npm run test:run -- src/components/databases/CellRenderer.test.tsx` and `rtk npm run source:lint`.

### Task 4 — Overflow cue only when overflowing

- [ ] 4.1 Read the overflow wrapper in `DatabaseTableCanvas.tsx` (lines ~143–147): a gradient overlay (`data-table-overflow-cue`) is always rendered. Change to conditional: add a wrapper ref (`useRef<HTMLDivElement>(null)`) on the scroll container and state `const [overflowing, setOverflowing] = useState(false)`.
- [ ] 4.2 Measure in a `useEffect` on mount and whenever `visibleColumns`/`rows` change: `const el = ref.current; if (!el) return; setOverflowing(el.scrollWidth > el.clientWidth + 1);`. Also listen to the container's `scroll` event (re-check and clear when scrolled to the end). **Guard for jsdom:** in tests `scrollWidth === clientWidth` (no layout) so the cue simply does not render — no special handling needed beyond the initial `false` state.
- [ ] 4.3 Render the cue element only when `overflowing` (keep the existing markup/classes otherwise identical).
- [ ] 4.4 **Tests first**: assert the cue is absent with the default harness (no layout in jsdom). Then a manual verification route: expose nothing new — accept that the true-positive case is covered by code review, since jsdom cannot lay out. State this explicitly in the test comment.
- [ ] 4.5 Validation: `rtk npm run test:run -- src/components/databases/DatabaseTableCanvas.test.tsx` and `rtk npm run source:lint`.

### Task 5 — Scoped lint debt (18 errors, zero behavior change)

Fix **only** the listed files. After each fix run `rtk npx biome lint <file>` for that file. Do not fix lint errors elsewhere in the repo (132 pre-existing, unrelated).

- [ ] 5.1 `src/components/databases/CellEditor.tsx`
  - `:99` `isNaN(value)` → `Number.isNaN(value)`.
  - `:250` hook deps: the effect closes over `onSubmit` and `value` — add them to the dependency array (this effect handles the checkbox-toggle-on-mount behavior; verify tests still pass).
  - `:273` index-as-key: keys in a `.map` — replace with a stable per-item key (e.g. the option id; if ids can repeat, use `` `${option.id}-${index}` `` — but prefer the id alone).
- [ ] 5.2 `src/components/databases/DatabaseWorkspace.tsx`
  - `:312` hook deps (`onInitialRowHandled`, `rows.find`): read the effect; add the missing deps (`onInitialRowHandled`; derive `rows.find` result via `useMemo` or restructure so the effect depends on stable values). Verify the empty-state "create initial row" flow tests still pass.
- [ ] 5.3 `src/components/databases/DatabaseViewToolbar.tsx`
  - `:225` index-as-key → stable key (visible-column list; use `column.id`).
- [ ] 5.4 `src/components/databases/DatabaseBoard.tsx`
  - `:117` index-as-key → stable key (group list; use group id).
  - `:244`, `:248` non-null assertions (`!`): replace with a guard — e.g. `const found = ...; if (!found) return null/undefined;` or optional chaining, keeping behavior identical.
- [ ] 5.5 `src/components/databases/DatabaseRecordPanel.tsx`
  - `:103` hook deps: the effect depends on `row.id` only but reads `row.title`/`row.body` — add both to deps (this is the autosave scheduling effect; verify the record panel save tests pass, including the debounce ones).
  - `:172` `role="dialog"` on an `<aside>`: change the element to `<div role="dialog" aria-modal="true">` (keeps the DialogBackdrop/focus-trap pattern — do **not** convert to native `<dialog>`, that changes focus behavior). Verify the record panel focus-return test (`DatabaseRecordPanel.test.tsx:117`) still passes.
- [ ] 5.6 Validation: `rtk npm run test:run -- src/components/databases` (the whole databases test folder), then `rtk npx biome lint src/components/databases` must report **0 errors**.

### Task 6 — Final verification & critique re-run (optional, do last)

- [ ] 6.1 `rtk npm run build` — must pass.
- [ ] 6.2 `rtk npm run test:run` — full suite; report any pre-existing failures, do not fix unrelated ones.
- [ ] 6.3 `rtk npm run check` — if it fails only on unrelated pre-existing items (e.g. the known 132 lint errors outside `src/components/databases/`), report that and stop. Do not attempt to fix the whole repo.
- [ ] 6.4 If `rtk node "C:\Users\aesqu\.opencode\skills\impeccable\scripts\detect.mjs" --target src/components/databases/DatabaseTableCanvas.tsx` runs cleanly, record the new score in the critique snapshot (`.impeccable/critique/2026-08-04T07-48-39Z__src-components-databases-databasetablecanvas-tsx.md`, trend line). If the script is unavailable, skip — do not substitute browser-based checks.

## Out of Scope (deliberately)

- Board view, record panel, view tabs — only the lint items above touch them, and only mechanically.
- Relation target configuration in Add Property (relation columns keep current defaults) — `ponytail: relation targets remain defaults; add a target picker if users need scoped relations`.
- Editing relation/select colors after creation (only capture-on-create).
- Virtualization of long tables — revisit only if a perf budget check (`npm run perf:*`) shows a problem.
