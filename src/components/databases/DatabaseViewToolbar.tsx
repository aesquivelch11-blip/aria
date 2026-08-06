import {
  ArrowDown,
  ArrowUp,
  Columns3,
  Filter,
  FolderKanban,
  Plus,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  ColumnType,
  DatabaseColumn,
  DatabaseFilterOperator,
  DatabaseFilterRule,
  DatabaseSortRule,
  DatabaseViewConfig,
  DatabaseViewType,
} from "../../db/types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";
import { InputField, SelectInput, TextInput } from "../ui/InputField";

interface DatabaseViewToolbarProps {
  query: string;
  onQueryChange: (query: string) => void;
  viewType: DatabaseViewType;
  columns: DatabaseColumn[];
  config: DatabaseViewConfig;
  onConfigChange: (next: DatabaseViewConfig) => Promise<void>;
  onAddRow: () => Promise<void>;
  onAddColumn: () => void;
  onClearFilters: () => Promise<void>;
  canUndoCellEdit: boolean;
  onUndoCellEdit: () => void;
  filteredRowCount: number;
  totalRowCount: number;
}

type Panel = "filter" | "sort" | "properties" | "group" | null;

const OPERATORS_BY_TYPE: Record<ColumnType, DatabaseFilterOperator[]> = {
  text: ["is", "is_not", "contains", "is_empty", "is_not_empty"],
  url: ["is", "is_not", "contains", "is_empty", "is_not_empty"],
  select: ["is", "is_not", "contains", "is_empty", "is_not_empty"],
  multi_select: ["is", "is_not", "contains", "is_empty", "is_not_empty"],
  number: ["is", "is_not", "is_empty", "is_not_empty"],
  currency: ["is", "is_not", "is_empty", "is_not_empty"],
  rating: ["is", "is_not", "is_empty", "is_not_empty"],
  checkbox: ["is", "is_not", "is_empty", "is_not_empty"],
  date: ["is", "is_not", "before", "after", "is_empty", "is_not_empty"],
  relation: ["is", "is_not", "is_empty", "is_not_empty"],
};

function typeOf(columnId: number | "title", columns: DatabaseColumn[]): ColumnType {
  if (columnId === "title") return "text";
  return columns.find((c) => c.id === columnId)?.column_type ?? "text";
}

const TITLE_RULE: DatabaseFilterRule = {
  columnId: "title",
  operator: "is",
  value: null,
};
const TITLE_SORT: DatabaseSortRule = { columnId: "title", dir: "ASC" };

export function DatabaseViewToolbar({
  query,
  onQueryChange,
  viewType,
  columns,
  config,
  onConfigChange,
  onAddRow,
  onAddColumn,
  onClearFilters,
  canUndoCellEdit,
  onUndoCellEdit,
  filteredRowCount,
  totalRowCount,
}: DatabaseViewToolbarProps) {
  const [openPanel, setOpenPanel] = useState<Panel>(null);
  const [savingError, setSavingError] = useState<string | null>(null);

  const selectColumns = columns.filter(
    (c) => c.column_type === "select" || c.column_type === "multi_select",
  );
  const showGroup = viewType === "board" && selectColumns.length > 0;

  const rowCountLabel =
    filteredRowCount === totalRowCount
      ? `${totalRowCount} ${totalRowCount === 1 ? "row" : "rows"}`
      : `${filteredRowCount} of ${totalRowCount} ${totalRowCount === 1 ? "row" : "rows"}`;

  // Close popover on outside click
  useEffect(() => {
    if (openPanel === null) return;
    function handleClick(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-toolbar-popover]")) setOpenPanel(null);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [openPanel]);

  async function applyConfig(next: DatabaseViewConfig) {
    setSavingError(null);
    try {
      await onConfigChange(next);
    } catch (err) {
      setSavingError(
        err instanceof Error ? err.message : "Failed to save view",
      );
    }
  }

  function togglePanel(panel: Panel) {
    setSavingError(null);
    setOpenPanel(openPanel === panel ? null : panel);
  }

  const editableSort =
    config.sort.length > 0 ? config.sort : [TITLE_SORT];

  const activeChips: {
    key: string;
    label: string;
    onClear: () => void;
  }[] = [
    ...config.sort.map((rule) => {
      const colName =
        rule.columnId === "title"
          ? "Title"
          : (columns.find((c) => c.id === rule.columnId)?.name ??
            String(rule.columnId));
      return {
        key: `sort-${rule.columnId}-${rule.dir}`,
        label: `Sorted by ${colName} ${rule.dir === "ASC" ? "↑" : "↓"}`,
        onClear: () =>
          applyConfig({
            ...config,
            sort: config.sort.filter((r) => r !== rule),
          }),
      };
    }),
    ...config.filters.map((rule) => {
      const colName =
        rule.columnId === "title"
          ? "Title"
          : (columns.find((c) => c.id === rule.columnId)?.name ??
            String(rule.columnId));
      const label = `${colName} ${rule.operator.replace(/_/g, " ")}${
        rule.value != null && rule.value !== "" ? ` ${rule.value}` : ""
      }`;
      return {
        key: `filter-${rule.columnId}-${rule.operator}-${rule.value ?? ""}`,
        label,
        onClear: () =>
          applyConfig({
            ...config,
            filters: config.filters.filter((r) => r !== rule),
          }),
      };
    }),
  ];

  return (
    <div data-toolbar-popover className="relative">
      <div className="flex flex-wrap items-center gap-2">
        <TextInput
          aria-label="Search this database"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search"
          density="compact"
          className="min-w-0 flex-1 basis-40"
        />
        <Button
          variant="ghost"
          className={cn(
            config.filters.length > 0 && "text-accent hover:text-accent-hover",
          )}
          onClick={() => togglePanel("filter")}
        >
          <Filter size={14} strokeWidth={1.75} aria-hidden="true" />
          Filter
        </Button>
        <Button
          variant="ghost"
          className={cn(
            config.sort.length > 0 && "text-accent hover:text-accent-hover",
          )}
          onClick={() => togglePanel("sort")}
        >
          <SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />
          Sort
        </Button>
        {canUndoCellEdit && (
          <IconButton
            label="Undo cell edit"
            icon={<Undo2 size={14} strokeWidth={1.75} aria-hidden="true" />}
            size="sm"
            variant="ghost"
            onClick={onUndoCellEdit}
          />
        )}
        <Button variant="ghost" onClick={() => togglePanel("properties")}>
          <Columns3 size={14} strokeWidth={1.75} aria-hidden="true" />
          Properties
        </Button>
        {showGroup && (
          <Button variant="ghost" onClick={() => togglePanel("group")}>
            <FolderKanban size={14} strokeWidth={1.75} aria-hidden="true" />
            Group
          </Button>
        )}
        {config.filters.length > 0 && (
          <Button
            variant="ghost"
            className="text-danger hover:text-danger"
            onClick={() => void onClearFilters()}
          >
            <X size={14} strokeWidth={1.75} aria-hidden="true" />
            Clear filters
          </Button>
        )}
        <Button onClick={() => void onAddRow()}>
          <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
          New row
        </Button>
      </div>

      <p className="pt-1 text-xs text-text-tertiary" aria-live="polite">
        {rowCountLabel}
      </p>

      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-elevated px-2 py-0.5 text-xs text-text-secondary"
            >
              {chip.label}
              <button
                type="button"
                aria-label={`Clear ${chip.label}`}
                onClick={chip.onClear}
                className="text-text-tertiary hover:text-danger"
              >
                <X size={10} strokeWidth={2} aria-hidden="true" />
              </button>
            </span>
          ))}
          {activeChips.length > 1 && (
            <button
              type="button"
              aria-label="Clear all sort and filters"
              onClick={() => applyConfig({ ...config, sort: [], filters: [] })}
              className="text-xs text-text-tertiary underline hover:text-text"
            >
              Clear all
            </button>
          )}
        </div>
      )}

      {openPanel !== null && (
        <div className="absolute left-0 top-full z-30 mt-1 w-80 max-w-full rounded-card border border-border bg-surface-elevated p-3 shadow-lift">
          {openPanel === "filter" && (
            <div className="space-y-3">
              {config.filters.map((rule, i) => (
                <FilterRow
                  key={`filter-${rule.columnId}-${i}`}
                  index={i}
                  rule={rule}
                  columns={columns}
                  onChange={(next) =>
                    applyConfig({
                      ...config,
                      filters: config.filters.map((r, j) =>
                        j === i ? next : r,
                      ),
                    })
                  }
                  onRemove={() =>
                    applyConfig({
                      ...config,
                      filters: config.filters.filter((_, j) => j !== i),
                    })
                  }
                />
              ))}
              {config.filters.length === 0 && (
                <p className="text-xs text-text-tertiary">No filters yet</p>
              )}
              <Button
                variant="secondary"
                onClick={() =>
                  applyConfig({
                    ...config,
                    filters: [...config.filters, TITLE_RULE],
                  })
                }
              >
                Add filter
              </Button>
            </div>
          )}

          {openPanel === "sort" && (
            <div className="space-y-3">
              {editableSort.map((rule, i) => (
                <div
                  key={rule.columnId === "title" ? "title" : rule.columnId}
                  className="space-y-1.5"
                >
                  <InputField
                    id={`sort-prop-${i}`}
                    label={i === 0 ? "Sort property" : `Sort property ${i + 1}`}
                  >
                    <SelectInput
                      id={`sort-prop-${i}`}
                      value={rule.columnId}
                      onChange={(e) =>
                        applyConfig({
                          ...config,
                          sort: editableSort.map((r, j) =>
                            j === i
                              ? {
                                  ...r,
                                  columnId:
                                    e.target.value === "title"
                                      ? "title"
                                      : Number(e.target.value),
                                }
                              : r,
                          ),
                        })
                      }
                    >
                      <option value="title">Title</option>
                      {columns.map((col) => (
                        <option key={col.id} value={col.id}>
                          {col.name}
                        </option>
                      ))}
                    </SelectInput>
                  </InputField>
                  <InputField
                    id={`sort-dir-${i}`}
                    label={
                      i === 0 ? "Sort direction" : `Sort direction ${i + 1}`
                    }
                  >
                    <SelectInput
                      id={`sort-dir-${i}`}
                      value={rule.dir}
                      onChange={(e) =>
                        applyConfig({
                          ...config,
                          sort: editableSort.map((r, j) =>
                            j === i
                              ? { ...r, dir: e.target.value as "ASC" | "DESC" }
                              : r,
                          ),
                        })
                      }
                    >
                      <option value="ASC">Ascending</option>
                      <option value="DESC">Descending</option>
                    </SelectInput>
                  </InputField>
                </div>
              ))}
              <Button
                variant="secondary"
                disabled={config.sort.length >= 2}
                onClick={() =>
                  applyConfig({ ...config, sort: [...config.sort, TITLE_SORT] })
                }
              >
                Add sort
              </Button>
            </div>
          )}

          {openPanel === "properties" && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm text-text">
                <input type="checkbox" checked disabled />
                Title
              </label>
              {columns.map((col, i) => {
                const index = config.visibleColumnIds.indexOf(col.id);
                const visible = index !== -1;
                return (
                  <div key={col.id} className="flex items-center gap-1">
                    <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-text">
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={(e) => {
                          const ids = e.target.checked
                            ? [...config.visibleColumnIds, col.id]
                            : config.visibleColumnIds.filter(
                                (id) => id !== col.id,
                              );
                          applyConfig({ ...config, visibleColumnIds: ids });
                        }}
                      />
                      <span className="truncate">{col.name}</span>
                    </label>
                    <button
                      type="button"
                      aria-label={`Move up: ${col.name}`}
                      disabled={!visible || index === 0}
                      onClick={() => moveVisibleColumn(index, -1)}
                      className="rounded-button p-1 text-text-tertiary hover:text-text disabled:opacity-40"
                    >
                      <ArrowUp size={12} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move down: ${col.name}`}
                      disabled={!visible || index === config.visibleColumnIds.length - 1}
                      onClick={() => moveVisibleColumn(index, 1)}
                      className="rounded-button p-1 text-text-tertiary hover:text-text disabled:opacity-40"
                    >
                      <ArrowDown
                        size={12}
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                );
              })}
              <Button variant="secondary" className="mt-2 w-full" onClick={onAddColumn}>
                <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                Add property
              </Button>
            </div>
          )}

          {openPanel === "group" && (
            <div className="space-y-1">
              {viewType === "table" && (
              <button
                type="button"
                aria-pressed={config.groupByColumnId === null}
                onClick={() =>
                  applyConfig({ ...config, groupByColumnId: null })
                }
                className={cn(
                  "w-full rounded-button px-3 py-1.5 text-left text-sm transition-colors duration-[var(--motion-duration-base)]",
                  config.groupByColumnId === null
                    ? "bg-accent-surface-selected text-accent"
                    : "text-text hover:bg-surface",
                )}
              >
                No grouping
              </button>
              )}
              {selectColumns.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  aria-pressed={config.groupByColumnId === col.id}
                  onClick={() =>
                    applyConfig({ ...config, groupByColumnId: col.id })
                  }
                  className={cn(
                    "w-full rounded-button px-3 py-1.5 text-left text-sm transition-colors duration-[var(--motion-duration-base)]",
                    config.groupByColumnId === col.id
                      ? "bg-accent-surface-selected text-accent"
                      : "text-text hover:bg-surface",
                  )}
                >
                  {col.name}
                </button>
              ))}
            </div>
          )}

          {savingError && (
            <p role="alert" className="mt-3 border-t border-border pt-2 text-sm text-danger">
              {savingError}
            </p>
          )}
        </div>
      )}
    </div>
  );

  function moveVisibleColumn(index: number, dir: -1 | 1) {
    if (index === -1) return;
    const target = index + dir;
    const ids = [...config.visibleColumnIds];
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    applyConfig({ ...config, visibleColumnIds: ids });
  }
}

function FilterRow({
  rule,
  columns,
  onChange,
  onRemove,
  index,
}: {
  rule: DatabaseFilterRule;
  index: number;
  columns: DatabaseColumn[];
  onChange: (next: DatabaseFilterRule) => void;
  onRemove: () => void;
}) {
  const colType = typeOf(rule.columnId, columns);
  const operators = OPERATORS_BY_TYPE[colType] ?? ["is", "is_not"];
  const needsValue =
    rule.operator !== "is_empty" && rule.operator !== "is_not_empty";

  // ponytail: text/url values debounce so typing doesn't write the config to
  // the database per keystroke; select/date/checkbox controls stay immediate.
  const isDebounced = colType === "text" || colType === "url";
  const [draftValue, setDraftValue] = useState(rule.value ?? "");
  const debounceTimer = useRef<number | undefined>(undefined);
  const ruleIdRef = useRef(`${rule.columnId}-${rule.operator}`);

  // ponytail: cancel pending debounce when the rule identity changes so
  // stale closures can't overwrite operator/column switches. The value-only
  // case must NOT reset the timer (the timer callback IS the value write).
  const currentId = `${rule.columnId}-${rule.operator}`;
  if (ruleIdRef.current !== currentId) {
    window.clearTimeout(debounceTimer.current);
    ruleIdRef.current = currentId;
  }

  useEffect(() => {
    setDraftValue(rule.value ?? "");
  }, [rule.value]);

  useEffect(() => {
    return () => window.clearTimeout(debounceTimer.current);
  }, []);

  function handleValueChange(value: string) {
    setDraftValue(value);
    if (!isDebounced) {
      onChange({ ...rule, value });
      return;
    }
    window.clearTimeout(debounceTimer.current);
    debounceTimer.current = window.setTimeout(() => {
      onChange({ ...rule, value });
    }, 300);
  }

  return (
    <div className="space-y-1.5 rounded-card border border-border p-2">
      <div className="flex items-start gap-2">
        <InputField id={`filter-prop-${index}`} label="Property" className="min-w-0 flex-1">
          <SelectInput
            id={`filter-prop-${index}`}
            value={rule.columnId}
            onChange={(e) => {
              const columnId =
                e.target.value === "title" ? "title" : Number(e.target.value);
              const nextType = typeOf(columnId, columns);
              const validOps = OPERATORS_BY_TYPE[nextType] ?? ["is", "is_not"];
              const operator = validOps.includes(rule.operator)
                ? rule.operator
                : validOps[0];
              onChange({ ...rule, columnId, operator });
            }}
            density="compact"
          >
            <option value="title">Title</option>
            {columns.map((col) => (
              <option key={col.id} value={col.id}>
                {col.name}
              </option>
            ))}
          </SelectInput>
        </InputField>
        <button
          type="button"
          aria-label="Remove filter"
          onClick={onRemove}
          className="mt-5 rounded-button p-1 text-text-tertiary hover:text-danger"
        >
          <X size={14} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      <InputField id={`filter-op-${index}`} label="Operator">
        <SelectInput
          id={`filter-op-${index}`}
          value={rule.operator}
          onChange={(e) =>
            onChange({
              ...rule,
              operator: e.target.value as DatabaseFilterOperator,
            })
          }
          density="compact"
        >
          {operators.map((op) => (
            <option key={op} value={op}>
              {op.replace(/_/g, " ")}
            </option>
          ))}
        </SelectInput>
      </InputField>
      {needsValue && (
        <InputField id={`filter-val-${index}`} label="Value">
          <TextInput
            id={`filter-val-${index}`}
            value={draftValue}
            onChange={(e) => handleValueChange(e.target.value)}
            density="compact"
          />
        </InputField>
      )}
    </div>
  );
}
