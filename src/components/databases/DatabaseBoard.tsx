import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  useDroppable,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus } from "lucide-react";
import { useMemo } from "react";
import type {
  DatabaseCell,
  DatabaseColumn,
  DatabaseRow,
  SelectOption,
} from "../../db/types";
import { cn } from "../../lib/utils";
import { EmptyState } from "../ui/EmptyState";
import { CellRenderer } from "./CellRenderer";

export interface DatabaseBoardProps {
  databaseId: number;
  columns: DatabaseColumn[];
  rows: DatabaseRow[];
  cellsMap: Map<number, DatabaseCell[]>;
  onRefresh: () => void;
  groupColumnId: number | null;
  onAddColumn: () => void;
  onAddRow: (groupId: string) => Promise<number | undefined>;
  onOpenRow: (rowId: number, trigger: HTMLElement) => void;
  onMoveCell: (rowId: number, columnId: number, value: string | null) => Promise<void>;
  onReorderRows: (orderedIds: number[]) => Promise<void>;
  // False when a filter or search is active: within-column card order is the
  // shared manual order and must only be arranged on the full set (ADR-0002).
  // Cross-column drags (cell writes) are unaffected.
  canReorderRows?: boolean;
  // Per-view card fields (ADR-0002); undefined = first three non-empty.
  cardPropertyIds?: number[];
  // Falls back to `columns` for callers that don't pass visibility.
  visibleColumns?: DatabaseColumn[];
  relationTitles?: Map<string, string>;
}

function parseOptions(config: string): SelectOption[] {
  try {
    const parsed = JSON.parse(config) as { options?: SelectOption[] };
    return parsed.options ?? [];
  } catch {
    return [];
  }
}

function getCellVal(
  cellsMap: Map<number, DatabaseCell[]>,
  rowId: number,
  columnId: number,
): string | null {
  return cellsMap.get(rowId)?.find((c) => c.column_id === columnId)?.value ?? null;
}

export function resolveBoardDropGroup(
  groups: Map<string, { id: number }[]>,
  overId: string | number,
): string | null {
  const directGroup = String(overId);
  if (typeof overId === "string" && groups.has(directGroup)) return directGroup;

  const rowId = Number(overId);
  for (const [groupId, groupRows] of groups) {
    if (groupRows.some((row) => row.id === rowId)) return groupId;
  }
  return null;
}

function BoardCard({
  row,
  title,
  metadata,
  onOpen,
  relationTitles,
  canReorderRows,
}: {
  row: DatabaseRow;
  title: string;
  metadata: {
    columnId: number;
    value: string | null;
    columnType: string;
    config: string;
  }[];
  onOpen: (e: React.MouseEvent<HTMLButtonElement>) => void;
  relationTitles?: Map<string, string>;
  canReorderRows: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({ id: row.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      className={cn(
        "motion-sortable-item flex items-start gap-1 rounded-button bg-surface-elevated p-3 ring-1 ring-border/70 transition-[background-color,box-shadow] hover:bg-surface",
        isDragging && "relative z-10 opacity-80 shadow-lift",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={
          canReorderRows
            ? `Move: ${title}`
            : `Move: ${title} — clear filters and search to reorder rows`
        }
        title={
          canReorderRows ? undefined : "Clear filters and search to reorder rows"
        }
        className={cn(
          "-m-1 flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded-button text-text-tertiary hover:bg-surface hover:text-text active:cursor-grabbing",
          !canReorderRows && "opacity-40",
        )}
      >
        <GripVertical aria-hidden="true" size={14} strokeWidth={1.5} />
      </button>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open: ${title}`}
        className="min-w-0 flex-1 text-left"
      >
        <p className="text-sm text-text truncate">{title || "Untitled"}</p>
        {metadata.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {metadata.map((m) => (
              <span key={m.columnId} className="text-xs text-text-tertiary">
                <CellRenderer
                  columnType={m.columnType as DatabaseColumn["column_type"]}
                  config={m.config}
                  value={m.value}
                  relationTitles={relationTitles}
                />
              </span>
            ))}
          </div>
        )}
      </button>
    </div>
  );
}

function BoardColumn({
  groupId,
  label,
  color,
  count,
  rows,
  onAddRow,
  children,
}: {
  groupId: string;
  label: string;
  color?: string;
  count: number;
  rows: { id: number }[];
  onAddRow: (trigger: HTMLElement) => void;
  children: React.ReactNode;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: groupId });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex h-fit min-h-[200px] min-w-[280px] flex-col rounded-card border border-border bg-surface p-3 transition-colors duration-[var(--motion-duration-base)]",
        isOver && "border-accent-border-hover bg-accent-surface-subtle",
      )}
    >
      <div className="mb-3 flex items-center gap-2">
        {color && (
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
        )}
        <h4 className="text-xs font-medium text-text-tertiary">
          {label}{" "}
          <span className="text-text-disabled">({count})</span>
        </h4>
      </div>
      <SortableContext
        items={rows.map((r) => r.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-2">{children}</div>
      </SortableContext>
      <button
        type="button"
        onClick={(e) => onAddRow(e.currentTarget)}
        className="mt-2 flex w-full items-center justify-center gap-1 rounded-button border border-dashed border-border py-2 text-xs text-text-tertiary transition-colors duration-[var(--motion-duration-base)] hover:border-accent-border-hover hover:text-text"
      >
        <Plus size={12} strokeWidth={1.5} aria-hidden="true" />
        Add
      </button>
    </div>
  );
}

export function DatabaseBoard({
  databaseId,
  columns,
  rows,
  cellsMap,
  onRefresh,
  groupColumnId,
  onAddColumn,
  onAddRow,
  onOpenRow,
  onMoveCell,
  onReorderRows,
  canReorderRows = true,
  cardPropertyIds,
  visibleColumns,
  relationTitles,
}: DatabaseBoardProps) {
  // ADR-0002: the board groups by exactly one single-select column.
  const selectColumns = useMemo(
    () => columns.filter((c) => c.column_type === "select"),
    [columns],
  );

  const activeGroupCol = useMemo(
    () =>
      selectColumns.find((c) => c.id === groupColumnId) ?? selectColumns[0],
    [selectColumns, groupColumnId],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  if (!activeGroupCol) {
    return (
      <EmptyState
        icon={GripVertical}
        title="No select column"
        description="Add a select column to use board view"
        actionLabel="Add select column"
        onAction={onAddColumn}
      />
    );
  }

  const options = parseOptions(activeGroupCol.config);

  const groups = new Map<string, DatabaseRow[]>();
  groups.set("__uncategorized__", []);

  for (const opt of options) {
    groups.set(opt.id, []);
  }

  for (const row of rows) {
    const val = getCellVal(cellsMap, row.id, activeGroupCol.id);
    if (val && groups.has(val)) {
      // ponytail: guarded by groups.has above
      groups.get(val)?.push(row);
    } else if (val) {
      groups.set(val, [row]);
    } else {
      // ponytail: "__uncategorized__" is always seeded before this loop
      groups.get("__uncategorized__")?.push(row);
    }
  }

  if (groups.get("__uncategorized__")?.length === 0) {
    groups.delete("__uncategorized__");
  }

  function getRowTitle(row: DatabaseRow): string {
    return row.title || `Row ${row.id}`;
  }

  // ADR-0002: cards show exactly the view's picked columns (skipping
  // empty cells), or fall back to the first three non-empty columns.
  function getRowMetadata(row: DatabaseRow) {
    const candidates =
      cardPropertyIds !== undefined
        ? cardPropertyIds
            .map((id) => columns.find((c) => c.id === id))
            .filter(
              (c): c is DatabaseColumn =>
                c !== undefined && c.id !== activeGroupCol?.id,
            )
        : (visibleColumns ?? columns).filter(
            (c) => c.id !== activeGroupCol?.id,
          );
    const entries: {
      columnId: number;
      value: string | null;
      columnType: string;
      config: string;
    }[] = [];
    for (const col of candidates) {
      const value = getCellVal(cellsMap, row.id, col.id);
      if (value === null || value === "") continue;
      entries.push({
        columnId: col.id,
        value,
        columnType: col.column_type,
        config: col.config,
      });
      // The fallback is capped at three; an explicit pick is not.
      if (cardPropertyIds === undefined && entries.length === 3) break;
    }
    return entries;
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const draggedRowId = Number(active.id);
    const targetGroupId = resolveBoardDropGroup(groups, over.id);
    if (targetGroupId === null) return;

    const currentValue = getCellVal(cellsMap, draggedRowId, activeGroupCol.id);
    const currentGroup =
      currentValue && groups.has(currentValue)
        ? currentValue
        : "__uncategorized__";

    if (targetGroupId === currentGroup) {
      // Same column: only a card-over-card drop reorders (ADR-0002: the
      // board's order is always the manual sort_order). Reordering a
      // filtered subset would corrupt the shared order, so it is gated.
      if (!canReorderRows) return;
      if (typeof over.id !== "number") return;
      const overRowId = Number(over.id);
      const draggedIndex = rows.findIndex((r) => r.id === draggedRowId);
      const overIndex = rows.findIndex((r) => r.id === overRowId);
      if (draggedIndex < 0 || overIndex < 0) return;
      try {
        await onReorderRows(
          arrayMove(rows.map((r) => r.id), draggedIndex, overIndex),
        );
        onRefresh();
      } catch {
        // ponytail: retain current UI; next refresh restores persisted state
      }
      return;
    }

    // Between columns: write the group cell (the single-select value).
    const newValue =
      targetGroupId === "__uncategorized__" ? null : targetGroupId;
    try {
      await onMoveCell(draggedRowId, activeGroupCol.id, newValue);
      onRefresh();
    } catch {
      // ponytail: retain current UI; next refresh restores persisted state
    }
  }

  async function handleAddRow(groupId: string, trigger: HTMLElement) {
    const rowId = await onAddRow(groupId);
    if (rowId !== undefined) onOpenRow(rowId, trigger);
  }

  return (
    <div className="flex h-full">
      <div className="flex-1 overflow-x-auto pb-2">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <div className="flex gap-4">
            {Array.from(groups.entries()).map(([groupId, groupRows]) => {
              const opt = options.find((o) => o.id === groupId);
              const label = groupId === "__uncategorized__" ? "Uncategorized" : (opt?.label ?? groupId);
              const color = opt?.color;

              return (
                <BoardColumn
                  key={groupId}
                  groupId={groupId}
                  label={label}
                  color={color}
                  count={groupRows.length}
                  rows={groupRows}
                  onAddRow={(trigger) => void handleAddRow(groupId, trigger)}
                >
                  {groupRows.map((row) => (
                    <BoardCard
                      key={row.id}
                      row={row}
                      title={getRowTitle(row)}
                      metadata={getRowMetadata(row)}
                      relationTitles={relationTitles}
                      canReorderRows={canReorderRows}
                      onOpen={(e) => onOpenRow(row.id, e.currentTarget)}
                    />
                  ))}
                </BoardColumn>
              );
            })}
          </div>
        </DndContext>
      </div>
    </div>
  );
}
