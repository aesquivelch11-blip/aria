import { MoreHorizontal, Plus, Table2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { applyDatabaseView, parseDatabaseViewConfig } from "../../lib/databaseViews";
import * as repo from "../../db/repositories/databases";
import type {
  Database,
  DatabaseCell,
  DatabaseColumn,
  DatabaseRow,
  DatabaseRowPatch,
  DatabaseView,
  DatabaseViewConfig,
  DatabaseViewType,
} from "../../db/types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { EmptyState } from "../ui/EmptyState";
import { IconButton } from "../ui/IconButton";
import { InlineForm } from "../ui/InlineForm";
import { InputField, SelectInput, TextInput } from "../ui/InputField";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { getIconComponent } from "./IconPicker";
import { DatabaseCanvas } from "./DatabaseCanvas";
import { DatabaseRecordPanel } from "./DatabaseRecordPanel";
import { DatabaseViewTabs } from "./DatabaseViewTabs";
import { DatabaseViewToolbar } from "./DatabaseViewToolbar";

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

  const [activeViewId, setActiveViewId] = useState<number | null>(null);
  const [config, setConfig] = useState<DatabaseViewConfig>(EMPTY_CONFIG);
  const [query, setQuery] = useState("");
  const [activeRowId, setActiveRowId] = useState<number | null>(null);
  const [recordTrigger, setRecordTrigger] = useState<HTMLElement | null>(null);
  const [rowDeleteTarget, setRowDeleteTarget] = useState<DatabaseRow | null>(
    null,
  );
  const [initialRowError, setInitialRowError] = useState(false);
  const initialRowHandledRef = useRef(false);
  const [editingCell, setEditingCell] = useState<{
    rowId: number;
    columnId: number;
  } | null>(null);

  const [showAddColumn, setShowAddColumn] = useState(false);
  const [addColumnType, setAddColumnType] =
    useState<DatabaseColumn["column_type"]>("text");
  const [deletingColumn, setDeletingColumn] = useState<DatabaseColumn | null>(
    null,
  );
  const [changingTypeCol, setChangingTypeCol] =
    useState<DatabaseColumn | null>(null);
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
        setViews(viewList);
        setQuery("");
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

  const { rows: visibleRows, visibleColumns } = useMemo(
    () => applyDatabaseView(rows, columns, cellsMap, config, query),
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

  async function handleUpdateViewConfig(next: DatabaseViewConfig) {
    if (!activeView) return;
    await repo.updateView(activeView.id, { config: JSON.stringify(next) });
    setConfig(next);
    setViews(await repo.getViews(databaseId));
  }

  async function handleCreateView(name: string, type: DatabaseViewType) {
    const next: DatabaseViewConfig = {
      visibleColumnIds: columns.map((c) => c.id),
      sort: [],
      filters: [],
      groupByColumnId:
        type === "board"
          ? (columns.find(
              (c) =>
                c.column_type === "select" || c.column_type === "multi_select",
            )?.id ?? null)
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
  }

  async function handleDuplicateView(viewId: number) {
    const newId = await repo.duplicateView(viewId);
    const fresh = await repo.getViews(databaseId);
    setViews(fresh);
    setActiveViewId(newId);
  }

  async function handleDeleteView(view: DatabaseView) {
    if (view.is_system === 1) return;
    await repo.deleteView(view.id);
    const fresh = await repo.getViews(databaseId);
    setViews(fresh);
    setActiveViewId(null);
  }

  async function handleSetDefaultView(viewId: number) {
    await repo.setDefaultView(databaseId, viewId);
    setViews(await repo.getViews(databaseId));
  }

  async function handleRenameViewCommit(name: string) {
    if (!renamingView) return;
    await repo.updateView(renamingView.id, { name });
    setRenamingView(null);
    setViews(await repo.getViews(databaseId));
  }

  // ── Row + cell mutations ──────────────────────────────────────────────

  async function handleAddRow() {
    const id = await repo.createRow(databaseId);
    await loadData({ silent: true });
    setRecordTrigger(null);
    setActiveRowId(id);
  }

  function handleOpenRow(rowId: number, trigger: HTMLElement) {
    setActiveRowId(rowId);
    setRecordTrigger(trigger);
  }

  async function handleUpdateRow(rowId: number, patch: DatabaseRowPatch) {
    await repo.updateRow(rowId, patch);
    // Update local rows so table reflects changes without full reload
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    );
  }

  async function handleUpdateCell(
    rowId: number,
    columnId: number,
    value: string | null,
  ) {
    await repo.upsertCell(rowId, columnId, value);
    const freshCells = await repo.getCells(rowId);
    setCellsMap((prev) => {
      const next = new Map(prev);
      next.set(rowId, freshCells);
      return next;
    });
  }

  async function handleDuplicateActiveRow(rowId: number) {
    const newId = await repo.duplicateRow(rowId);
    await loadData({ silent: true });
    setActiveRowId(newId);
  }

  function handleRequestDeleteRow(row: DatabaseRow) {
    setRowDeleteTarget(row);
  }

  async function handleConfirmDeleteRow() {
    if (!rowDeleteTarget) return;
    await repo.deleteRow(rowDeleteTarget.id);
    setRowDeleteTarget(null);
    setActiveRowId(null);
    await loadData({ silent: true });
  }

  async function handleBoardAddRow(groupId: string) {
    const rowId = await repo.createRow(databaseId);
    if (groupId !== "__uncategorized__" && config.groupByColumnId != null) {
      await repo.upsertCell(rowId, config.groupByColumnId, groupId);
    }
    await loadData({ silent: true });
    return rowId;
  }

  async function handleDuplicateRow(rowId: number) {
    await repo.duplicateRow(rowId);
    await loadData({ silent: true });
  }

  async function handleCellSave(
    rowId: number,
    columnId: number,
    value: string | null,
  ) {
    await repo.upsertCell(rowId, columnId, value);
    setEditingCell(null);
    await loadData({ silent: true });
  }

  // Open a deep-linked row after the first page load
  useEffect(() => {
    if (initialRowId == null || initialRowHandledRef.current) return;
    if (loading) return;
    initialRowHandledRef.current = true;
    let cancelled = false;
    void (async () => {
      let row = rows.find((r) => r.id === initialRowId) ?? null;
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
        setRecordTrigger(null);
        setActiveRowId(initialRowId);
      } else {
        setInitialRowError(true);
      }
      onInitialRowHandled?.();
    })();
    return () => {
      cancelled = true;
    };
    // ponytail: runs once per initialRowId via ref guard
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, initialRowId]);

  // ── Column mutations ──────────────────────────────────────────────────

  function openAddColumn(type: DatabaseColumn["column_type"]) {
    setAddColumnType(type);
    setShowAddColumn(true);
  }

  async function handleAddColumn(name: string, columnType: string) {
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
          : "{}",
    });
    setShowAddColumn(false);
    await loadData({ silent: true });
  }

  async function handleRenameColumn(columnId: number, name: string) {
    await repo.updateColumn(columnId, { name });
    await loadData({ silent: true });
  }

  async function handleDeleteColumn(column: DatabaseColumn) {
    await repo.deleteCellsForColumn(column.id);
    await repo.deleteColumn(column.id);
    setDeletingColumn(null);
    await loadData({ silent: true });
  }

  async function handleMoveColumn(columnId: number, direction: -1 | 1) {
    const idx = columns.findIndex((c) => c.id === columnId);
    if (idx < 0) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= columns.length) return;
    const newOrder = [...columns];
    [newOrder[idx], newOrder[targetIdx]] = [newOrder[targetIdx], newOrder[idx]];
    await repo.reorderColumns(
      databaseId,
      newOrder.map((c) => c.id),
    );
    await loadData({ silent: true });
  }

  async function handleTypeChange(columnId: number, newType: string) {
    const col = columns.find((c) => c.id === columnId);
    if (!col) return;

    const lossyConversions = new Set([
      "text->checkbox", "text->number", "text->date",
      "number->checkbox", "number->date",
      "date->checkbox", "date->number",
      "select->checkbox", "select->number",
      "multi_select->checkbox", "multi_select->number",
      "url->checkbox", "url->number",
      "currency->checkbox", "rating->checkbox",
    ]);

    const conversionKey = `${col.column_type}->${newType}`;
    if (lossyConversions.has(conversionKey)) {
      setChangingTypeCol({
        ...col,
        column_type: newType as DatabaseColumn["column_type"],
      });
    } else {
      await repo.updateColumn(columnId, {
        column_type: newType as DatabaseColumn["column_type"],
      });
      await loadData({ silent: true });
    }
  }

  async function confirmTypeChange() {
    if (!changingTypeCol) return;
    await repo.updateColumn(changingTypeCol.id, {
      column_type: changingTypeCol.column_type,
    });
    setChangingTypeCol(null);
    await loadData({ silent: true });
  }

  async function handleDuplicateDatabase() {
    await repo.duplicateDatabase(databaseId);
    onBack();
  }

  async function handleDeleteDatabase() {
    await repo.deleteDatabase(databaseId);
    onBack();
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="ghost" onClick={onBack}>
            ← Back to databases
          </Button>
          {Icon && (
            <Icon size={18} strokeWidth={1.5} className="text-accent" aria-hidden="true" />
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
            <div role="menu" className="absolute right-0 top-full z-20 mt-1 min-w-[160px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift">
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
            onSelect={setActiveViewId}
            onCreate={handleCreateView}
            onRename={setRenamingView}
            onDuplicate={handleDuplicateView}
            onDelete={handleDeleteView}
            onSetDefault={handleSetDefaultView}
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
          />
        </>
      )}

      <div className="min-h-0">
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
              No records match this view
            </h3>
            <p className="mt-1 max-w-xs text-sm text-text-tertiary">
              Adjust the active filters or search to see records again.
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
              databaseId,
              columns,
              visibleColumns,
              rows: visibleRows,
              cellsMap,
              sort: config.sort,
              editingCell,
              onSortChange: async (sort) => {
                try {
                  await handleUpdateViewConfig({ ...config, sort });
                } catch {
                  // toolbar surfaces errors; header sort keeps previous config
                }
              },
              onOpenRow: handleOpenRow,
              onEditCell: (rowId, columnId) =>
                setEditingCell({ rowId, columnId }),
              onCancelCellEdit: () => setEditingCell(null),
              onSaveCell: handleCellSave,
              onDuplicateRow: handleDuplicateRow,
              onRequestDeleteRow: handleRequestDeleteRow,
              onRenameColumn: handleRenameColumn,
              onChangeType: setChangingTypeCol,
              onMoveColumn: handleMoveColumn,
              onDeleteColumn: setDeletingColumn,
            }}
            boardProps={{
              databaseId,
              columns,
              rows: visibleRows,
              cellsMap,
              onRefresh: () => void loadData({ silent: true }),
              groupColumnId: config.groupByColumnId,
              onAddColumn: () => openAddColumn("select"),
              onAddRow: handleBoardAddRow,
              onOpenRow: handleOpenRow,
              onMoveCell: handleUpdateCell,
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
        <DatabaseRecordPanel
          row={activeRow}
          columns={columns}
          cells={cellsMap.get(activeRow.id) ?? []}
          onUpdateRow={(patch) => handleUpdateRow(activeRow.id, patch)}
          onUpdateCell={(columnId, value) =>
            handleUpdateCell(activeRow.id, columnId, value)
          }
          onDuplicate={() => handleDuplicateActiveRow(activeRow.id)}
          onDelete={() => handleRequestDeleteRow(activeRow)}
          onClose={() => setActiveRowId(null)}
          returnFocusTo={recordTrigger}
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
            <Button onClick={() => void confirmTypeChange()}>
              Change type
            </Button>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-text-tertiary">
              Changing from{" "}
              {columns.find((c) => c.id === changingTypeCol.id)?.column_type}{" "}
              to {changingTypeCol.column_type} may clear values that can't
              convert.
            </p>
            <InputField id="new-type" label="New type">
              <SelectInput
                id="new-type"
                value={changingTypeCol.column_type}
                onChange={(e) =>
                  setChangingTypeCol({
                    ...changingTypeCol,
                    column_type: e.target.value as DatabaseColumn["column_type"],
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
              </SelectInput>
            </InputField>
          </div>
        </InlineForm>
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

function AddColumnForm({
  initialType,
  onSubmit,
  onCancel,
}: {
  initialType: DatabaseColumn["column_type"];
  onSubmit: (name: string, type: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [type, setType] = useState(initialType);

  function handleSubmit(e: React.SyntheticEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim(), type);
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
            onChange={(e) => setType(e.target.value as DatabaseColumn["column_type"])}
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
      </form>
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
  const [saveError, setSaveError] = useState<string | null>(null);

  async function handleSave() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setSaveError(null);
    try {
      await onSave(name.trim());
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to rename view");
      setBusy(false);
    }
  }

  return (
    <InlineForm
      title={`Rename ${view.name}`}
      onClose={onCancel}
      closeLabel="Cancel rename view"
      headerAction={
        <Button onClick={() => void handleSave()} disabled={!name.trim() || busy}>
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
        {saveError && (
          <p role="alert" className="text-sm text-danger">
            {saveError}
          </p>
        )}
      </form>
    </InlineForm>
  );
}
