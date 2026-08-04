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
  onGroupColumnChange: (columnId: number | null) => Promise<void>;
  onAddRow: (groupId: string) => Promise<number>;
  onOpenRow: (rowId: number, trigger: HTMLElement) => void;
  onMoveCell: (rowId: number, columnId: number, value: string | null) => Promise<void>;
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
}: {
  row: DatabaseRow;
  title: string;
  metadata: { value: string | null; columnType: string; config: string }[];
  onOpen: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({ id: row.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      className={cn(
        "motion-sortable-item flex items-start gap-1 rounded-button border border-border bg-surface-elevated p-3 hover:border-accent",
        isDragging && "relative z-10 opacity-80 shadow-lift",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Move: ${title}`}
        className="-m-1 flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded-button text-text-tertiary hover:bg-surface hover:text-text active:cursor-grabbing"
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
            {metadata.slice(0, 3).map((m, i) => (
              <span key={i} className="text-xs text-text-tertiary">
                <CellRenderer
                  columnType={m.columnType as DatabaseColumn["column_type"]}
                  config={m.config}
                  value={m.value}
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
        <h4 className="text-xs font-medium uppercase tracking-wide text-text-tertiary">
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
  onGroupColumnChange,
  onAddRow,
  onOpenRow,
  onMoveCell,
}: DatabaseBoardProps) {
  const selectColumns = useMemo(
    () => columns.filter((c) => c.column_type === "select" || c.column_type === "multi_select"),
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
        description="Add a select or multi-select column to use board view"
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
      groups.get(val)!.push(row);
    } else if (val) {
      groups.set(val, [row]);
    } else {
      groups.get("__uncategorized__")!.push(row);
    }
  }

  if (groups.get("__uncategorized__")?.length === 0) {
    groups.delete("__uncategorized__");
  }

  function getRowTitle(row: DatabaseRow): string {
    const firstTextCol = columns.find((c) => c.column_type === "text");
    if (!firstTextCol) return `Row ${row.id}`;
    return getCellVal(cellsMap, row.id, firstTextCol.id) ?? `Row ${row.id}`;
  }

  function getRowMetadata(row: DatabaseRow) {
    return columns
      .filter((c) => c.id !== activeGroupCol?.id && c.column_type !== "text")
      .slice(0, 3)
      .map((c) => ({
        value: getCellVal(cellsMap, row.id, c.id),
        columnType: c.column_type,
        config: c.config,
      }));
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const draggedRowId = Number(active.id);
    const targetGroupId = resolveBoardDropGroup(groups, over.id);
    if (targetGroupId !== null) {
      const newValue = targetGroupId === "__uncategorized__" ? null : targetGroupId;
      try {
        await onMoveCell(draggedRowId, activeGroupCol.id, newValue);
        onRefresh();
      } catch {
        // ponytail: retain current UI; next refresh restores persisted state
      }
    }
  }

  async function handleAddRow(groupId: string, trigger: HTMLElement) {
    const rowId = await onAddRow(groupId);
    onOpenRow(rowId, trigger);
  }

  return (
    <div className="flex h-full">
      <div className="flex-1 overflow-x-auto pb-2">
        {selectColumns.length > 1 && (
          <div className="mb-3 flex items-center gap-2">
            <span className="text-xs text-text-tertiary">Group by:</span>
            <select
              value={groupColumnId ?? ""}
              onChange={(e) =>
                void onGroupColumnChange(
                  e.target.value === "" ? null : Number(e.target.value),
                )
              }
              className="rounded-sm border border-border bg-surface-elevated px-2 py-1 text-xs text-text"
            >
              <option value="">No grouping</option>
              {selectColumns.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}
                </option>
              ))}
            </select>
          </div>
        )}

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
