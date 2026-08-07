import { MoreHorizontal, Plus, Table2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as repo from "../../db/repositories/databases";
import { getSearchResultsForRefs } from "../../db/repositories/search";
import type {
  ColumnType,
  Database,
  DatabaseCell,
  DatabaseColumn,
  DatabaseColumnConfig,
  DatabaseRow,
  DatabaseRowPatch,
  DatabaseView,
  DatabaseViewConfig,
  DatabaseViewType,
  RelationRef,
  SelectOption,
} from "../../db/types";
import {
  canDeleteOption,
  typeChangeKeepsValues,
  valueAfterOptionDelete,
  valueAfterRatingMaxShrink,
} from "../../lib/databaseSchemaEdits";
import {
  applyDatabaseView,
  decodeRelationRefs,
  mergeReorderedColumnIds,
  parseDatabaseViewConfig,
} from "../../lib/databaseViews";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { EmptyState } from "../ui/EmptyState";
import { IconButton } from "../ui/IconButton";
import { InlineForm } from "../ui/InlineForm";
import { InputField, SelectInput, TextArea, TextInput } from "../ui/InputField";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { Notice } from "../ui/Notice";
import { DatabaseCanvas } from "./DatabaseCanvas";
import { DatabaseRowPanel } from "./DatabaseRowPanel";
import { DatabaseViewTabs } from "./DatabaseViewTabs";
import { DatabaseViewToolbar } from "./DatabaseViewToolbar";
import { getIconComponent } from "./IconPicker";

interface DatabaseWorkspaceProps {
  databaseId: number;
  onBack: () => void;
  initialRowId?: number | null;
  onInitialRowHandled?: () => void;
}

const EMPTY_CONFIG: DatabaseViewConfig = {
  visibleColumnIds: [],
  sort: [],
  filters: [],
  groupByColumnId: null,
};

// ponytail: nested catch so a failed title lookup falls back to the
// "task #4" format instead of failing the whole database load.
async function resolveRelationTitles(
  columns: DatabaseColumn[],
  cells: Map<number, DatabaseCell[]>,
): Promise<Map<string, string>> {
  const relationColumnIds = new Set(
    columns.filter((c) => c.column_type === "relation").map((c) => c.id),
  );
  if (relationColumnIds.size === 0) return new Map();
  const refs: RelationRef[] = [];
  for (const rowCells of cells.values()) {
    for (const cell of rowCells) {
      if (!relationColumnIds.has(cell.column_id)) continue;
      refs.push(...decodeRelationRefs(cell.value));
    }
  }
  const unique = Array.from(
    new Map(refs.map((r) => [`${r.entity_type}:${r.entity_id}`, r])).values(),
  );
  if (unique.length === 0) return new Map();
  try {
    const resolved = await getSearchResultsForRefs(unique);
    return new Map(
      resolved.map((r) => [`${r.entity_type}:${r.entity_id}`, r.title]),
    );
  } catch {
    return new Map();
  }
}

export function DatabaseWorkspace({
  databaseId,
  onBack,
  initialRowId = null,
  onInitialRowHandled,
}: DatabaseWorkspaceProps) {
  const [database, setDatabase] = useState<Database | null>(null);
  const [columns, setColumns] = useState<DatabaseColumn[]>([]);
  const [rows, setRows] = useState<DatabaseRow[]>([]);
  const [cellsMap, setCellsMap] = useState<Map<number, DatabaseCell[]>>(
    new Map(),
  );
  const [views, setViews] = useState<DatabaseView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [relationTitles, setRelationTitles] = useState<Map<string, string>>(
    new Map(),
  );
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [lastCellEdit, setLastCellEdit] = useState<{
    rowId: number;
    columnId: number;
    previousValue: string | null;
  } | null>(null);

  const [activeViewId, setActiveViewId] = useState<number | null>(null);
  const [config, setConfig] = useState<DatabaseViewConfig>(EMPTY_CONFIG);
  const [query, setQuery] = useState("");
  const [activeRowId, setActiveRowId] = useState<number | null>(null);
  const [panelTrigger, setPanelTrigger] = useState<HTMLElement | null>(null);
  const [rowDeleteTarget, setRowDeleteTarget] = useState<DatabaseRow | null>(
    null,
  );
  const [initialRowError, setInitialRowError] = useState(false);
  const initialRowHandledRef = useRef(false);

  const [showAddColumn, setShowAddColumn] = useState(false);
  const [addColumnType, setAddColumnType] =
    useState<DatabaseColumn["column_type"]>("text");
  const [deletingColumn, setDeletingColumn] = useState<DatabaseColumn | null>(
    null,
  );
  const [changingTypeCol, setChangingTypeCol] = useState<DatabaseColumn | null>(
    null,
  );
  // Non-null while the lossy-change confirm is open: the number of
  // non-empty cells the change will clear (ADR-0005).
  const [typeChangeClearCount, setTypeChangeClearCount] = useState<
    number | null
  >(null);
  const [editingColumn, setEditingColumn] = useState<DatabaseColumn | null>(
    null,
  );
  const [columnConfigPending, setColumnConfigPending] = useState<{
    columnId: number;
    config: string;
    affected: { rowId: number; value: string | null }[];
  } | null>(null);
  const [renamingView, setRenamingView] = useState<DatabaseView | null>(null);
  const [dbMenuOpen, setDbMenuOpen] = useState(false);
  const [deletingDb, setDeletingDb] = useState(false);

  const loadData = useCallback(
    async (opts?: { silent?: boolean }) => {
      try {
        if (!opts?.silent) setLoading(true);
        setError(null);
        const [db, cols, savedViews, loadedRows] = await Promise.all([
          repo.getDatabase(databaseId),
          repo.getColumns(databaseId),
          repo.getViews(databaseId),
          repo.getRows(databaseId),
        ]);
        if (!db) throw new Error("Database not found");
        let viewList = savedViews;
        if (viewList.length === 0) {
          await repo.createView({
            database_id: databaseId,
            name: "All items",
            view_type: "table",
            config: "{}",
          });
          viewList = await repo.getViews(databaseId);
        }
        const cells = await repo.getCellsForRows(loadedRows.map((r) => r.id));
        setDatabase(db);
        setColumns(cols);
        setRows(loadedRows);
        setCellsMap(cells);
        setRelationTitles(await resolveRelationTitles(cols, cells));
        setViews(viewList);
        // View memory: remembered → default → first. A remembered id that no
        // longer exists (view deleted elsewhere) falls back to default.
        const rememberedId = await repo.getLastActiveViewId(databaseId);
        const rememberedView =
          viewList.find((v) => v.id === rememberedId) ?? null;
        const fallbackView =
          viewList.find((v) => v.is_default === 1) ?? viewList[0] ?? null;
        setActiveViewId(rememberedView?.id ?? fallbackView?.id ?? null);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load database",
        );
      } finally {
        setLoading(false);
      }
    },
    [databaseId],
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeView = useMemo(() => {
    if (views.length === 0) return null;
    return (
      views.find((v) => v.id === activeViewId) ??
      views.find((v) => v.is_default === 1) ??
      views[0]
    );
  }, [views, activeViewId]);

  useEffect(() => {
    if (activeView) {
      setConfig(parseDatabaseViewConfig(activeView.config, columns));
    }
  }, [activeView, columns]);

  // The search query is per-view state: switching views must not leak it.
  useEffect(() => {
    setQuery("");
  }, [activeViewId]);

  const { rows: visibleRows, visibleColumns } = useMemo(
    () => applyDatabaseView(rows, columns, cellsMap, config, query),
    [rows, columns, cellsMap, config, query],
  );

  // ADR-0002: the board never sorts — card order is always the manual
  // sort_order order. Filters and search still apply.
  const { rows: boardRows } = useMemo(
    () =>
      applyDatabaseView(
        rows,
        columns,
        cellsMap,
        { ...config, sort: [] },
        query,
      ),
    [rows, columns, cellsMap, config, query],
  );

  const activeRow = useMemo(
    () => rows.find((r) => r.id === activeRowId) ?? null,
    [rows, activeRowId],
  );

  // Close database menu on outside click
  useEffect(() => {
    if (!dbMenuOpen) return;
    function handleClick(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-db-menu]")) setDbMenuOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setDbMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [dbMenuOpen]);

  // ── View mutations ────────────────────────────────────────────────────

  // ponytail: `rethrow` is only for handlers whose callers already surface
  // the rejection inline (per-cell error, row-panel autosave); everyone
  // else swallows so fire-and-forget onClick callers never see a rejection.
  async function wrapMutation<T>(
    fn: () => Promise<T>,
    rethrow = false,
  ): Promise<T> {
    setMutationError(null);
    try {
      return await fn();
    } catch (err) {
      setMutationError(
        err instanceof Error ? err.message : "Something went wrong",
      );
      if (rethrow) throw err;
      // ponytail: all non-rethrow callers return void; handleBoardAddRow
      // stays verbatim for its sentinel return.
      return undefined as T;
    }
  }

  async function handleUpdateViewConfig(next: DatabaseViewConfig) {
    if (!activeView) return;
    await wrapMutation(async () => {
      await repo.updateView(activeView.id, { config: JSON.stringify(next) });
      setConfig(next);
      setViews(await repo.getViews(databaseId));
    });
  }

  async function handleCreateView(name: string, type: DatabaseViewType) {
    await wrapMutation(async () => {
      const next: DatabaseViewConfig = {
        visibleColumnIds: columns.map((c) => c.id),
        sort: [],
        filters: [],
        groupByColumnId:
          type === "board"
            ? (columns.find((c) => c.column_type === "select")?.id ?? null)
            : null,
      };
      const id = await repo.createView({
        database_id: databaseId,
        name,
        view_type: type,
        config: JSON.stringify(next),
      });
      const fresh = await repo.getViews(databaseId);
      setViews(fresh);
      setActiveViewId(id);
      await repo.setLastActiveViewId(databaseId, id);
    });
  }

  async function handleDuplicateView(viewId: number) {
    await wrapMutation(async () => {
      const newId = await repo.duplicateView(viewId);
      const fresh = await repo.getViews(databaseId);
      setViews(fresh);
      setActiveViewId(newId);
      await repo.setLastActiveViewId(databaseId, newId);
    });
  }

  async function handleDeleteView(view: DatabaseView) {
    if (view.is_system === 1) return;
    await wrapMutation(async () => {
      await repo.deleteView(view.id);
      const fresh = await repo.getViews(databaseId);
      setViews(fresh);
      setActiveViewId(null);
    });
  }

  async function handleSelectView(viewId: number) {
    setActiveViewId(viewId);
    await wrapMutation(async () => {
      await repo.setLastActiveViewId(databaseId, viewId);
    });
  }

  async function handleSetDefaultView(viewId: number) {
    await wrapMutation(async () => {
      await repo.setDefaultView(databaseId, viewId);
      setViews(await repo.getViews(databaseId));
    });
  }

  async function handleChangeViewType(view: DatabaseView) {
    const nextType = view.view_type === "board" ? "table" : "board";
    await wrapMutation(async () => {
      const parsed = parseDatabaseViewConfig(view.config, columns);
      let nextConfig = parsed;
      // ADR-0002: the board groups by exactly one single-select column.
      // Switching to board drops a group-by that points at anything else;
      // a board without a select column shows its existing empty state.
      if (nextType === "board" && parsed.groupByColumnId != null) {
        const groupColumn = columns.find(
          (c) => c.id === parsed.groupByColumnId,
        );
        if (groupColumn?.column_type !== "select") {
          nextConfig = { ...parsed, groupByColumnId: null };
        }
      }
      await repo.updateView(view.id, {
        view_type: nextType,
        config: JSON.stringify(nextConfig),
      });
      setViews(await repo.getViews(databaseId));
    });
  }

  async function handleRenameViewCommit(name: string) {
    if (!renamingView) return;
    await wrapMutation(async () => {
      await repo.updateView(renamingView.id, { name });
      setRenamingView(null);
      setViews(await repo.getViews(databaseId));
    });
  }

  // ── Row + cell mutations ──────────────────────────────────────────────

  async function handleAddRow() {
    await wrapMutation(async () => {
      const id = await repo.createRow(databaseId);
      await loadData({ silent: true });
      setPanelTrigger(null);
      setActiveRowId(id);
    });
  }

  // Edge "+" row add (ticket 07): unlike handleAddRow, this stays in the
  // grid — no Row panel — so the new Row's Title Cell can be focused for
  // immediate typing.
  async function handleAddRowInline(): Promise<number | undefined> {
    return wrapMutation(async () => {
      const id = await repo.createRow(databaseId);
      await loadData({ silent: true });
      return id;
    });
  }

  function handleOpenRow(rowId: number, trigger: HTMLElement) {
    setActiveRowId(rowId);
    setPanelTrigger(trigger);
  }

  async function handleUpdateRow(rowId: number, patch: DatabaseRowPatch) {
    await wrapMutation(async () => {
      await repo.updateRow(rowId, patch);
      // Update local rows so table reflects changes without full reload
      setRows((prev) =>
        prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
      );
    }, true);
  }

  async function handleUpdateCell(
    rowId: number,
    columnId: number,
    value: string | null,
  ) {
    await wrapMutation(async () => {
      await repo.upsertCell(rowId, columnId, value);
      const freshCells = await repo.getCells(rowId);
      setCellsMap((prev) => {
        const next = new Map(prev);
        next.set(rowId, freshCells);
        return next;
      });
    });
  }

  async function handleDuplicateActiveRow(rowId: number) {
    await wrapMutation(async () => {
      const newId = await repo.duplicateRow(rowId);
      await loadData({ silent: true });
      setActiveRowId(newId);
    });
  }

  function handleRequestDeleteRow(row: DatabaseRow) {
    setRowDeleteTarget(row);
  }

  async function handleConfirmDeleteRow() {
    if (!rowDeleteTarget) return;
    await wrapMutation(async () => {
      await repo.deleteRow(rowDeleteTarget.id);
      setRowDeleteTarget(null);
      setActiveRowId(null);
      await loadData({ silent: true });
    });
  }

  async function handleBoardAddRow(
    groupId: string,
  ): Promise<number | undefined> {
    return wrapMutation(async () => {
      const rowId = await repo.createRow(databaseId);
      if (groupId !== "__uncategorized__" && config.groupByColumnId != null) {
        await repo.upsertCell(rowId, config.groupByColumnId, groupId);
      }
      await loadData({ silent: true });
      return rowId;
    });
  }

  async function handleCellSave(
    rowId: number,
    columnId: number,
    value: string | null,
  ) {
    const previousValue =
      cellsMap.get(rowId)?.find((c) => c.column_id === columnId)?.value ?? null;
    await wrapMutation(async () => {
      await repo.upsertCell(rowId, columnId, value);
      await loadData({ silent: true });
      setLastCellEdit({ rowId, columnId, previousValue });
    }, true);
  }

  async function handleUndoCellEdit() {
    if (!lastCellEdit) return;
    const { rowId, columnId, previousValue } = lastCellEdit;
    await wrapMutation(async () => {
      await repo.upsertCell(rowId, columnId, previousValue);
      setLastCellEdit(null);
      await loadData({ silent: true });
    });
  }

  // Open a deep-linked row after the first page load
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const onInitialRowHandledRef = useRef(onInitialRowHandled);
  onInitialRowHandledRef.current = onInitialRowHandled;
  useEffect(() => {
    if (initialRowId == null || initialRowHandledRef.current) return;
    if (loading) return;
    initialRowHandledRef.current = true;
    let cancelled = false;
    void (async () => {
      let row = rowsRef.current.find((r) => r.id === initialRowId) ?? null;
      if (!row) {
        const fetched = await repo.getRow(initialRowId);
        if (fetched && !cancelled) {
          row = fetched;
          setRows((prev) =>
            prev.some((r) => r.id === fetched.id) ? prev : [...prev, fetched],
          );
          const cells = await repo.getCells(fetched.id);
          if (!cancelled) {
            setCellsMap((prev) => {
              const next = new Map(prev);
              next.set(fetched.id, cells);
              return next;
            });
          }
        }
      }
      if (cancelled) return;
      if (row) {
        setPanelTrigger(null);
        setActiveRowId(initialRowId);
      } else {
        setInitialRowError(true);
      }
      onInitialRowHandledRef.current?.();
    })();
    return () => {
      cancelled = true;
    };
    // ponytail: runs once per initialRowId via ref guard; rows and
    // onInitialRowHandled are read through latest-refs so dep changes never
    // cancel an in-flight deep-link fetch.
  }, [loading, initialRowId]);

  // ── Column mutations ──────────────────────────────────────────────────

  function openAddColumn(type: DatabaseColumn["column_type"]) {
    setAddColumnType(type);
    setShowAddColumn(true);
  }

  // Edge "+" column add (ticket 07): the type picker adds the Column
  // immediately with a default name, unlike the toolbar's AddColumnForm.
  // The Column menu's Rename (ticket 06) covers retitling it.
  function handleAddColumnFromType(type: DatabaseColumn["column_type"]) {
    void handleAddColumn("New column", type, defaultColumnConfig(type));
  }

  async function handleAddColumn(
    name: string,
    columnType: string,
    config: string,
  ) {
    await wrapMutation(async () => {
      await repo.createColumn({
        database_id: databaseId,
        name,
        column_type: columnType as DatabaseColumn["column_type"],
        config:
          columnType === "relation"
            ? JSON.stringify({
                targets: [
                  "note",
                  "task",
                  "project",
                  "goal",
                  "checkpoint",
                  "mission",
                ],
              })
            : config,
      });
      setShowAddColumn(false);
      await loadData({ silent: true });
    });
  }

  async function handleDeleteColumn(column: DatabaseColumn) {
    await wrapMutation(async () => {
      await repo.deleteCellsForColumn(column.id);
      await repo.deleteColumn(column.id);
      setDeletingColumn(null);
      await loadData({ silent: true });
    });
  }

  async function handleRenameColumn(column: DatabaseColumn, name: string) {
    await wrapMutation(async () => {
      await repo.updateColumn(column.id, { name });
      setColumns((prev) =>
        prev.map((c) => (c.id === column.id ? { ...c, name } : c)),
      );
    });
  }

  // ADR-0007: Column order is global, not per-view, so a move reorders the
  // full Column list; mergeReorderedColumnIds keeps hidden Columns in their
  // absolute slots while the visible ones swap.
  async function handleMoveColumn(
    column: DatabaseColumn,
    direction: "left" | "right",
  ) {
    const index = visibleColumns.findIndex((c) => c.id === column.id);
    const swapIndex = direction === "left" ? index - 1 : index + 1;
    if (index === -1 || swapIndex < 0 || swapIndex >= visibleColumns.length) {
      return;
    }
    const reorderedVisible = [...visibleColumns];
    [reorderedVisible[index], reorderedVisible[swapIndex]] = [
      reorderedVisible[swapIndex],
      reorderedVisible[index],
    ];
    await handleReorderColumns(reorderedVisible.map((c) => c.id));
  }

  // Column drag reorder (ticket 08, ADR-0007: order is global). Also backs
  // the Column menu's Move left/right (ticket 06).
  async function handleReorderColumns(orderedVisibleIds: number[]) {
    const fullOrder = mergeReorderedColumnIds(columns, orderedVisibleIds);
    await wrapMutation(async () => {
      await repo.reorderColumns(databaseId, fullOrder);
      await loadData({ silent: true });
    });
  }

  // Column width-handle drag (ticket 08); persists to the View config like
  // any other view-config change.
  async function handleColumnWidthsChange(columnWidths: Record<string, number>) {
    await handleUpdateViewConfig({ ...config, columnWidths });
  }

  // ADR-0002: manual row order is one shared concept, so every drag gate must
  // stay in lockstep. The board omits the sort term because board views never
  // sort (config.sort is always empty for them).
  const canReorderTableRows =
    config.sort.length === 0 &&
    config.filters.length === 0 &&
    query.trim() === "";
  const canReorderBoardRows =
    config.filters.length === 0 && query.trim() === "";
  async function handleReorderRows(orderedIds: number[]) {
    // ADR-0002: manual order is one shared concept. Dragging a filtered or
    // searched subset would write 0..n-1 only for the visible rows and leave
    // hidden rows with stale positions, corrupting the order once the filter
    // clears — so hand-arranging only happens on the full set.
    if (!canReorderTableRows) return;
    await wrapMutation(async () => {
      await repo.reorderRows(databaseId, orderedIds);
      await loadData({ silent: true });
    });
  }

  // ADR-0005: editing a column's config keeps cells that still fit; cells
  // that stop fitting (deleted option, over-max rating) are rewritten or
  // cleared behind a confirm that names the count.
  async function handleSaveColumnConfig(
    columnId: number,
    config: string,
    meta: { deletedOptionIds: string[]; newRatingMax: number | null },
  ) {
    const column = columns.find((c) => c.id === columnId);
    if (!column) return;

    const affected: { rowId: number; value: string | null }[] = [];
    for (const [rowId, rowCells] of cellsMap) {
      const cell = rowCells.find((c) => c.column_id === columnId);
      if (!cell || cell.value === null || cell.value === "") continue;
      let next: string | null = cell.value;
      for (const optionId of meta.deletedOptionIds) {
        next = valueAfterOptionDelete(next, column.column_type, optionId);
      }
      if (meta.newRatingMax !== null) {
        next = valueAfterRatingMaxShrink(next, meta.newRatingMax);
      }
      if (next !== cell.value) affected.push({ rowId, value: next });
    }

    if (affected.length === 0) {
      await wrapMutation(async () => {
        await repo.updateColumn(columnId, { config });
        setEditingColumn(null);
        await loadData({ silent: true });
      });
      return;
    }
    setColumnConfigPending({ columnId, config, affected });
  }

  async function confirmColumnConfig() {
    if (!columnConfigPending) return;
    const { columnId, config, affected } = columnConfigPending;
    await wrapMutation(async () => {
      await repo.updateColumn(columnId, { config });
      for (const change of affected) {
        await repo.upsertCell(change.rowId, columnId, change.value);
      }
      setColumnConfigPending(null);
      setEditingColumn(null);
      await loadData({ silent: true });
    });
  }

  // ADR-0005: a type change keeps values that still fit (→text, numeric↔
  // numeric) and clears the rest behind a confirm that names the count.
  function countNonEmptyCells(columnId: number): number {
    let count = 0;
    for (const rowCells of cellsMap.values()) {
      const cell = rowCells.find((c) => c.column_id === columnId);
      if (cell && cell.value !== null && cell.value !== "") count += 1;
    }
    return count;
  }

  function requestTypeChange() {
    if (!changingTypeCol) return;
    const from = columns.find((c) => c.id === changingTypeCol.id);
    if (!from) return;
    if (typeChangeKeepsValues(from.column_type, changingTypeCol.column_type)) {
      setTypeChangeClearCount(null);
      void confirmTypeChange();
    } else {
      setTypeChangeClearCount(countNonEmptyCells(from.id));
    }
  }

  async function confirmTypeChange() {
    if (!changingTypeCol) return;
    const clearCells = typeChangeClearCount !== null;
    await wrapMutation(async () => {
      await repo.updateColumn(changingTypeCol.id, {
        column_type: changingTypeCol.column_type,
      });
      if (clearCells) {
        await repo.deleteCellsForColumn(changingTypeCol.id);
      }
      setChangingTypeCol(null);
      setTypeChangeClearCount(null);
      await loadData({ silent: true });
    });
  }

  async function handleDuplicateDatabase() {
    await wrapMutation(async () => {
      await repo.duplicateDatabase(databaseId);
      onBack();
    });
  }

  async function handleDeleteDatabase() {
    await wrapMutation(async () => {
      await repo.deleteDatabase(databaseId);
      onBack();
    });
  }

  // ── Render ────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="motion-skeleton h-9 w-64 rounded-card bg-surface-elevated" />
        <div className="motion-skeleton h-8 rounded-full bg-surface-elevated" />
        <div className="motion-skeleton h-8 rounded-card bg-surface-elevated" />
        <div className="motion-skeleton h-10 rounded-card bg-surface-elevated" />
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="motion-skeleton h-10 rounded-card bg-surface-elevated"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return <LoadErrorNotice message={error} onRetry={() => void loadData()} />;
  }

  const hasActiveFilters = config.filters.length > 0;
  const hasSearch = query.trim().length > 0;
  const hasNoVisibleRows = rows.length > 0 && visibleRows.length === 0;

  const Icon = database ? getIconComponent(database.icon) : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="ghost" onClick={onBack}>
            ← Back to databases
          </Button>
          {Icon && (
            <Icon
              size={18}
              strokeWidth={1.5}
              className="text-accent"
              aria-hidden="true"
            />
          )}
          <h2 className="text-lg font-semibold text-text">{database?.name}</h2>
          <span className="text-xs text-text-tertiary">
            {rows.length} {rows.length === 1 ? "row" : "rows"}
          </span>
        </div>
        <div data-db-menu className="relative">
          <IconButton
            label="Database actions"
            icon={
              <MoreHorizontal size={16} strokeWidth={1.5} aria-hidden="true" />
            }
            size="sm"
            variant="ghost"
            aria-expanded={dbMenuOpen}
            aria-haspopup="menu"
            onClick={() => setDbMenuOpen(!dbMenuOpen)}
          />
          {dbMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-20 mt-1 min-w-[160px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift"
            >
              <button
                type="button"
                className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                onClick={() => {
                  setDbMenuOpen(false);
                  void handleDuplicateDatabase();
                }}
              >
                Duplicate database
              </button>
              <button
                type="button"
                className="w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface"
                onClick={() => {
                  setDbMenuOpen(false);
                  setDeletingDb(true);
                }}
              >
                Delete database
              </button>
            </div>
          )}
        </div>
      </div>

      {activeView && (
        <>
          <DatabaseViewTabs
            views={views}
            activeViewId={activeView.id}
            onSelect={handleSelectView}
            onCreate={handleCreateView}
            onRename={setRenamingView}
            onDuplicate={handleDuplicateView}
            onDelete={handleDeleteView}
            onSetDefault={handleSetDefaultView}
            onChangeType={handleChangeViewType}
          />
          <DatabaseViewToolbar
            query={query}
            onQueryChange={setQuery}
            viewType={activeView.view_type}
            columns={columns}
            config={config}
            onConfigChange={handleUpdateViewConfig}
            onAddRow={handleAddRow}
            onAddColumn={() => openAddColumn("text")}
            onClearFilters={async () => {
              await handleUpdateViewConfig({ ...config, filters: [] });
            }}
            canUndoCellEdit={lastCellEdit !== null}
            onUndoCellEdit={() => void handleUndoCellEdit()}
            filteredRowCount={visibleRows.length}
            totalRowCount={rows.length}
          />
        </>
      )}

      {mutationError && (
        <div role="alert">
          <Notice tone="danger">{mutationError}</Notice>
        </div>
      )}

      <div className="relative min-h-[300px] flex-1">
        {activeView && rows.length === 0 ? (
          <EmptyState
            icon={Table2}
            title="No rows yet"
            description="Add your first row to get started"
            actionLabel="Add row"
            onAction={() => void handleAddRow()}
          />
        ) : activeView && hasNoVisibleRows ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Table2
              size={22}
              strokeWidth={1.5}
              className="mb-4 text-accent"
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-text">
              No rows match this view
            </h3>
            <p className="mt-1 max-w-xs text-sm text-text-tertiary">
              Adjust the active filters or search to see rows again.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {hasActiveFilters && (
                <Button
                  variant="secondary"
                  aria-label="Clear filters from no-results state"
                  onClick={() =>
                    void handleUpdateViewConfig({ ...config, filters: [] })
                  }
                >
                  Clear filters
                </Button>
              )}
              {hasSearch && (
                <Button variant="secondary" onClick={() => setQuery("")}>
                  Clear search
                </Button>
              )}
            </div>
          </div>
        ) : activeView ? (
          <DatabaseCanvas
            viewType={activeView.view_type}
            tableProps={{
              tableLabel: activeView?.name ?? database?.name ?? "Database rows",
              relationTitles,
              visibleColumns,
              rows: visibleRows,
              cellsMap,
              sort: config.sort,
              columnWidths: config.columnWidths ?? {},
              onSortChange: async (sort) => {
                // ponytail: handleUpdateViewConfig catches internally and
                // surfaces mutationError; header sort keeps the previous
                // config because setConfig only runs on success.
                await handleUpdateViewConfig({ ...config, sort });
              },
              onOpenRow: handleOpenRow,
              onUpdateRowTitle: (rowId, title) =>
                handleUpdateRow(rowId, { title }),
              onCellValueChanged: handleCellSave,
              onReorderRows: handleReorderRows,
              canReorderRows: canReorderTableRows,
              onReorderColumns: handleReorderColumns,
              onColumnWidthsChange: handleColumnWidthsChange,
              onChangeType: setChangingTypeCol,
              onEditColumnConfig: setEditingColumn,
              onRenameColumn: handleRenameColumn,
              onMoveColumn: handleMoveColumn,
              onRequestDeleteColumn: setDeletingColumn,
              onDuplicateRow: handleDuplicateActiveRow,
              onRequestDeleteRow: handleRequestDeleteRow,
              onAddColumn: handleAddColumnFromType,
              onAddRow: handleAddRowInline,
            }}
            boardProps={{
              databaseId,
              columns,
              visibleColumns,
              rows: boardRows,
              cellsMap,
              relationTitles,
              cardPropertyIds: config.cardPropertyIds,
              onRefresh: () => void loadData({ silent: true }),
              groupColumnId: config.groupByColumnId,
              onAddColumn: () => openAddColumn("select"),
              onAddRow: handleBoardAddRow,
              onOpenRow: handleOpenRow,
              onMoveCell: handleUpdateCell,
              onReorderRows: handleReorderRows,
              canReorderRows: canReorderBoardRows,
            }}
          />
        ) : null}
      </div>

      {initialRowError && (
        <div
          role="alert"
          className="rounded-card border border-border bg-surface-elevated px-3 py-2 text-sm text-text-secondary"
        >
          This row is no longer available.
        </div>
      )}

      {activeRow && (
        <DatabaseRowPanel
          row={activeRow}
          columns={columns}
          cells={cellsMap.get(activeRow.id) ?? []}
          relationTitles={relationTitles}
          onUpdateRow={(patch) => handleUpdateRow(activeRow.id, patch)}
          onUpdateCell={(columnId, value) =>
            handleUpdateCell(activeRow.id, columnId, value)
          }
          onDuplicate={() => handleDuplicateActiveRow(activeRow.id)}
          onDelete={() => handleRequestDeleteRow(activeRow)}
          onClose={() => setActiveRowId(null)}
          returnFocusTo={panelTrigger}
        />
      )}

      {showAddColumn && (
        <AddColumnForm
          initialType={addColumnType}
          onSubmit={handleAddColumn}
          onCancel={() => setShowAddColumn(false)}
        />
      )}

      {changingTypeCol && (
        <InlineForm
          title={`Change type: ${changingTypeCol.name}`}
          onClose={() => setChangingTypeCol(null)}
          closeLabel="Cancel type change"
          headerAction={
            <Button onClick={requestTypeChange}>Change type</Button>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-text-tertiary">
              Changing from{" "}
              {columns.find((c) => c.id === changingTypeCol.id)?.column_type} to{" "}
              {changingTypeCol.column_type} may clear values that can't convert.
            </p>
            <InputField id="new-type" label="New type">
              <SelectInput
                id="new-type"
                value={changingTypeCol.column_type}
                onChange={(e) =>
                  setChangingTypeCol({
                    ...changingTypeCol,
                    column_type: e.target
                      .value as DatabaseColumn["column_type"],
                  })
                }
              >
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="date">Date</option>
                <option value="select">Select</option>
                <option value="multi_select">Multi-select</option>
                <option value="checkbox">Checkbox</option>
                <option value="url">URL</option>
                <option value="currency">Currency</option>
                <option value="rating">Rating</option>
                <option value="relation">Relation</option>
              </SelectInput>
            </InputField>
          </div>
        </InlineForm>
      )}

      {changingTypeCol && typeChangeClearCount !== null && (
        <ConfirmDialog
          open={true}
          title="Clear values"
          message={`Changing this column's type clears ${typeChangeClearCount} ${typeChangeClearCount === 1 ? "cell" : "cells"} that can't convert.`}
          confirmLabel="Clear and change"
          onConfirm={() => void confirmTypeChange()}
          onCancel={() => setTypeChangeClearCount(null)}
        />
      )}

      {editingColumn && (
        <EditColumnForm
          column={editingColumn}
          onSave={(config, meta) =>
            handleSaveColumnConfig(editingColumn.id, config, meta)
          }
          onCancel={() => setEditingColumn(null)}
        />
      )}

      {columnConfigPending && (
        <ConfirmDialog
          open={true}
          title="Update column"
          message={`Saving will update ${columnConfigPending.affected.length} ${columnConfigPending.affected.length === 1 ? "cell" : "cells"} that reference removed options or exceed the new maximum.`}
          confirmLabel="Update"
          onConfirm={() => void confirmColumnConfig()}
          onCancel={() => setColumnConfigPending(null)}
        />
      )}

      {renamingView && (
        <RenameViewForm
          view={renamingView}
          onSave={handleRenameViewCommit}
          onCancel={() => setRenamingView(null)}
        />
      )}

      {deletingColumn && (
        <ConfirmDialog
          open={true}
          title="Delete column"
          message={`Delete ${deletingColumn.name}? All values in this column will be removed.`}
          confirmLabel="Delete"
          onConfirm={() => void handleDeleteColumn(deletingColumn)}
          onCancel={() => setDeletingColumn(null)}
        />
      )}

      {deletingDb && (
        <ConfirmDialog
          open={true}
          title="Delete database"
          message={`Delete ${database?.name} and all its rows? This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={() => void handleDeleteDatabase()}
          onCancel={() => setDeletingDb(false)}
        />
      )}

      {rowDeleteTarget && (
        <ConfirmDialog
          open={true}
          title="Delete row"
          message={`Delete ${rowDeleteTarget.title || "Untitled"}? This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={() => void handleConfirmDeleteRow()}
          onCancel={() => setRowDeleteTarget(null)}
        />
      )}
    </div>
  );
}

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

// Config for a Column created via the edge "+" picker (ticket 07), which
// skips AddColumnForm's fields entirely. select/multi_select start with no
// options and rating/currency start at AddColumnForm's own defaults; the
// Column menu's Edit config (ticket 06) covers the rest. relation's config
// is always overridden by handleAddColumn itself.
function defaultColumnConfig(type: DatabaseColumn["column_type"]): string {
  if (type === "select" || type === "multi_select") {
    return JSON.stringify({ options: [] });
  }
  if (type === "rating") return JSON.stringify({ max: 5 });
  if (type === "currency") return JSON.stringify({ symbol: "$", decimals: 2 });
  return "{}";
}

function slugify(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseOptions(text: string): SelectOption[] {
  const seenIds = new Map<string, number>();
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((label) => {
      const baseId = slugify(label);
      const count = seenIds.get(baseId) ?? 0;
      seenIds.set(baseId, count + 1);
      const id = count === 0 ? baseId : `${baseId}-${count + 1}`;
      return { id, label, color: "" };
    });
}

function AddColumnForm({
  initialType,
  onSubmit,
  onCancel,
}: {
  initialType: DatabaseColumn["column_type"];
  onSubmit: (name: string, type: string, config: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState(initialType);
  const [optionsText, setOptionsText] = useState("");
  const [max, setMax] = useState("5");
  const [symbol, setSymbol] = useState("$");
  const [decimals, setDecimals] = useState("2");

  function buildConfig(): string {
    if (type === "select" || type === "multi_select") {
      return JSON.stringify({ options: parseOptions(optionsText) });
    }
    if (type === "rating") {
      const clamped = Math.min(10, Math.max(1, Number(max) || 5));
      return JSON.stringify({ max: clamped });
    }
    if (type === "currency") {
      const clampedDecimals = Math.min(2, Math.max(0, Number(decimals) || 0));
      return JSON.stringify({ symbol, decimals: clampedDecimals });
    }
    return "{}";
  }

  function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim(), type, buildConfig());
  }

  return (
    <InlineForm
      title="Add column"
      onClose={onCancel}
      closeLabel="Cancel add column"
      headerAction={
        <Button onClick={handleSubmit} disabled={!name.trim()}>
          Add
        </Button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <InputField id="col-name" label="Name">
          <TextInput
            id="col-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Column name"
            autoFocus
          />
        </InputField>
        <InputField id="col-type" label="Type">
          <SelectInput
            id="col-type"
            value={type}
            onChange={(e) =>
              setType(e.target.value as DatabaseColumn["column_type"])
            }
          >
            <option value="text">Text</option>
            <option value="number">Number</option>
            <option value="date">Date</option>
            <option value="select">Select</option>
            <option value="multi_select">Multi-select</option>
            <option value="checkbox">Checkbox</option>
            <option value="url">URL</option>
            <option value="currency">Currency</option>
            <option value="rating">Rating</option>
            <option value="relation">Relation</option>
          </SelectInput>
        </InputField>
        {COLUMN_TYPE_HELP[type] && (
          <p className="text-xs text-text-tertiary">{COLUMN_TYPE_HELP[type]}</p>
        )}
        {(type === "select" || type === "multi_select") && (
          <InputField id="col-options" label="Options (one per line)">
            <TextArea
              id="col-options"
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              rows={3}
              placeholder={"Reading\nIn Progress"}
            />
          </InputField>
        )}
        {type === "rating" && (
          <InputField id="col-max" label="Maximum">
            <TextInput
              id="col-max"
              type="number"
              min={1}
              max={10}
              value={max}
              onChange={(e) => setMax(e.target.value)}
            />
          </InputField>
        )}
        {type === "currency" && (
          <div className="flex gap-3">
            <InputField id="col-symbol" label="Symbol" className="flex-1">
              <TextInput
                id="col-symbol"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
              />
            </InputField>
            <InputField id="col-decimals" label="Decimals" className="flex-1">
              <TextInput
                id="col-decimals"
                type="number"
                min={0}
                max={2}
                value={decimals}
                onChange={(e) => setDecimals(e.target.value)}
              />
            </InputField>
          </div>
        )}
      </form>
    </InlineForm>
  );
}

function EditColumnForm({
  column,
  onSave,
  onCancel,
}: {
  column: DatabaseColumn;
  onSave: (
    config: string,
    meta: { deletedOptionIds: string[]; newRatingMax: number | null },
  ) => Promise<void>;
  onCancel: () => void;
}) {
  const cfg = useMemo(() => {
    try {
      return JSON.parse(column.config) as DatabaseColumnConfig;
    } catch {
      return {};
    }
  }, [column.config]);
  const [options, setOptions] = useState<SelectOption[]>(cfg.options ?? []);
  const [symbol, setSymbol] = useState(cfg.symbol ?? "$");
  const [decimals, setDecimals] = useState(String(cfg.decimals ?? 2));
  const [max, setMax] = useState(String(cfg.max ?? 5));
  const [newOptionLabel, setNewOptionLabel] = useState("");
  const [busy, setBusy] = useState(false);

  function renameOption(id: string, label: string) {
    setOptions((prev) => prev.map((o) => (o.id === id ? { ...o, label } : o)));
  }

  function removeOption(id: string) {
    setOptions((prev) => prev.filter((o) => o.id !== id));
  }

  function addOption() {
    const label = newOptionLabel.trim();
    if (!label) return;
    setOptions((prev) => {
      const baseId = slugify(label);
      let id = baseId;
      let suffix = 2;
      while (prev.some((o) => o.id === id)) {
        id = `${baseId}-${suffix}`;
        suffix += 1;
      }
      return [...prev, { id, label, color: "" }];
    });
    setNewOptionLabel("");
  }

  async function handleSave() {
    if (busy) return;
    setBusy(true);
    try {
      if (
        column.column_type === "select" ||
        column.column_type === "multi_select"
      ) {
        const deletedOptionIds = (cfg.options ?? [])
          .filter((o) => !options.some((n) => n.id === o.id))
          .map((o) => o.id);
        // ponytail: nothing writes option colors today (parseOptions always
        // creates color: ""), so normalize on save to keep configs stable.
        await onSave(
          JSON.stringify({
            options: options.map(({ id, label }) => ({ id, label, color: "" })),
          }),
          {
            deletedOptionIds,
            newRatingMax: null,
          },
        );
      } else if (column.column_type === "rating") {
        const clamped = Math.min(10, Math.max(1, Number(max) || 5));
        await onSave(JSON.stringify({ max: clamped }), {
          deletedOptionIds: [],
          newRatingMax: clamped,
        });
      } else {
        const clampedDecimals = Math.min(2, Math.max(0, Number(decimals) || 0));
        await onSave(JSON.stringify({ symbol, decimals: clampedDecimals }), {
          deletedOptionIds: [],
          newRatingMax: null,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  const isSelect =
    column.column_type === "select" || column.column_type === "multi_select";

  return (
    <InlineForm
      title={`Edit column: ${column.name}`}
      onClose={onCancel}
      closeLabel="Cancel edit column"
      headerAction={
        <Button onClick={() => void handleSave()} disabled={busy}>
          Save
        </Button>
      }
    >
      <div className="space-y-4">
        {isSelect && (
          <div className="space-y-2">
            <p className="text-xs text-text-tertiary">
              Renaming an option is safe; deleting one clears the cells that use
              it.
            </p>
            {options.map((opt) => (
              <div key={opt.id} className="flex items-center gap-1">
                <TextInput
                  aria-label={`Option label: ${opt.label}`}
                  value={opt.label}
                  onChange={(e) => renameOption(opt.id, e.target.value)}
                />
                <button
                  type="button"
                  aria-label={`Delete option: ${opt.label}`}
                  disabled={!canDeleteOption(options.length)}
                  onClick={() => removeOption(opt.id)}
                  className="shrink-0 rounded-button p-1 text-text-tertiary hover:text-danger disabled:opacity-40"
                >
                  <X size={14} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
            ))}
            <div className="flex items-center gap-1">
              <TextInput
                aria-label="New option label"
                placeholder="New option"
                value={newOptionLabel}
                onChange={(e) => setNewOptionLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addOption();
                  }
                }}
              />
              <Button
                variant="secondary"
                onClick={addOption}
                disabled={!newOptionLabel.trim()}
              >
                Add
              </Button>
            </div>
          </div>
        )}
        {column.column_type === "rating" && (
          <InputField id="edit-col-max" label="Maximum">
            <TextInput
              id="edit-col-max"
              type="number"
              min={1}
              max={10}
              value={max}
              onChange={(e) => setMax(e.target.value)}
            />
          </InputField>
        )}
        {column.column_type === "currency" && (
          <div className="flex gap-3">
            <InputField id="edit-col-symbol" label="Symbol" className="flex-1">
              <TextInput
                id="edit-col-symbol"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
              />
            </InputField>
            <InputField
              id="edit-col-decimals"
              label="Decimals"
              className="flex-1"
            >
              <TextInput
                id="edit-col-decimals"
                type="number"
                min={0}
                max={2}
                value={decimals}
                onChange={(e) => setDecimals(e.target.value)}
              />
            </InputField>
          </div>
        )}
      </div>
    </InlineForm>
  );
}

function RenameViewForm({
  view,
  onSave,
  onCancel,
}: {
  view: DatabaseView;
  onSave: (name: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(view.name);
  const [busy, setBusy] = useState(false);

  async function handleSave() {
    if (!name.trim() || busy) return;
    setBusy(true);
    await onSave(name.trim());
  }

  return (
    <InlineForm
      title={`Rename ${view.name}`}
      onClose={onCancel}
      closeLabel="Cancel rename view"
      headerAction={
        <Button
          onClick={() => void handleSave()}
          disabled={!name.trim() || busy}
        >
          Save
        </Button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
        className="space-y-4"
      >
        <InputField id="rename-view-name" label="View name">
          <TextInput
            id="rename-view-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </InputField>
      </form>
    </InlineForm>
  );
}
