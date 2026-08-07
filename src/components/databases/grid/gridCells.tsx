import type { CustomCellRendererProps } from "@ag-grid-community/react";
import { ExternalLink, MoreVertical } from "lucide-react";
// Display cell renderers for the Databases grid (ticket 01: basic display).
// Each renderer formats the raw stored string for one Column type; editors
// and interactive behaviors land with their tickets. Renderers read the
// column's config and relation titles from cellRendererParams, and the
// workspace seam callbacks from the grid context — never from the store.
import { useEffect, useRef, useState } from "react";
import type {
  DatabaseColumn,
  DatabaseColumnConfig,
  DatabaseRow,
  SelectOption,
} from "../../../db/types";
import { decodeRelationRefs } from "../../../lib/databaseViews";
import {
  formatCellCurrency,
  formatCellDate,
} from "../cellFormats";
import { GridMenuDivider, GridMenuItem, GridMenuPortal } from "./GridMenuPortal";

/** Row shape the grid renders: the Row plus a per-row column→value lookup. */
export interface GridRowData {
  row: DatabaseRow;
  cellValues: Map<number, string | null>;
}

/** Per-column extras passed through cellRendererParams. */
export interface GridCellParams {
  config: DatabaseColumnConfig;
  relationTitles: Map<string, string>;
}

/** Workspace seam callbacks passed through the grid context. */
export interface GridContext {
  relationTitles: Map<string, string>;
  onOpenRow: (rowId: number, trigger: HTMLElement) => void;
  onUpdateRowTitle: (rowId: number, title: string) => void;
  /** Commits for non-editable Cells (checkbox) through the same seam. */
  onCellValueChanged: (
    rowId: number,
    columnId: number,
    value: string | null,
  ) => void | Promise<void>;
  /** Column menu intents (ticket 06). */
  onChangeType: (column: DatabaseColumn) => void;
  onEditColumnConfig: (column: DatabaseColumn) => void;
  onRenameColumn: (column: DatabaseColumn, name: string) => void;
  onMoveColumn: (column: DatabaseColumn, direction: "left" | "right") => void;
  onRequestDeleteColumn: (column: DatabaseColumn) => void;
  /** Row menu intents (ticket 06). */
  onDuplicateRow: (rowId: number) => void;
  onRequestDeleteRow: (row: DatabaseRow) => void;
  /** Per-Cell save failures, keyed by `${rowId}:${columnId}`. */
  cellErrors: ReadonlyMap<string, string>;
}

export type GridCellProps = CustomCellRendererProps<
  GridRowData,
  string | null
> &
  GridCellParams;

function parseConfig(raw: string | undefined): DatabaseColumnConfig {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as DatabaseColumnConfig;
  } catch {
    return {};
  }
}

function Chip({ option }: { option: SelectOption }) {
  return (
    <span className="ag-chip">
      {option.color && (
        <span
          aria-hidden="true"
          className="ag-chip-dot"
          style={{ backgroundColor: option.color }}
        />
      )}
      {option.label}
    </span>
  );
}

function RatingStars({ value, max }: { value: number; max: number }) {
  return (
    <span className="ag-rating" aria-label={`${value} of ${max}`}>
      {Array.from({ length: max }, (_, i) => i + 1).map((rating) => (
        <svg
          key={rating}
          viewBox="0 0 16 16"
          aria-hidden="true"
          className={`ag-rating-star ${
            rating <= value ? "ag-rating-star-filled" : "ag-rating-star-empty"
          }`}
        >
          <path d="M8 1.5l2 4.05 4.47.65-3.23 3.15.76 4.45L8 11.6l-4 2.2.76-4.45L1.53 6.2 6 5.55z" />
        </svg>
      ))}
    </span>
  );
}

/* ── per-type renderers ───────────────────────────────────────────── */

export function TitleCell({ data, context }: GridCellProps) {
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [draft, setDraft] = useState(data?.row.title ?? "");
  const inputRef = useRef<HTMLInputElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  if (!data) return null;
  const { row } = data;
  const title = row.title;

  function commitTitle() {
    const trimmed = draft.trim();
    setEditing(false);
    if (!trimmed || trimmed === title) return;
    void context.onUpdateRowTitle(row.id, trimmed);
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        aria-label={`Title of ${title || "Untitled row"}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void commitTitle()}
        onKeyDown={(e) => {
          if (e.key === "Enter") void commitTitle();
          else if (e.key === "Escape") {
            setDraft(title);
            setEditing(false);
          }
        }}
        className="w-full rounded-sm border border-accent bg-surface-elevated px-1 py-0.5 text-sm font-medium text-text outline-none"
      />
    );
  }

  return (
    <span className="flex items-center gap-1">
      <button
        type="button"
        aria-label={`Open ${title}`}
        onClick={(event) => context.onOpenRow(data.row.id, event.currentTarget)}
        className="ag-cell-title block w-full truncate text-left text-text hover:text-accent"
      >
        {title || "Untitled"}
      </button>
      <button
        type="button"
        aria-label={`Rename row: ${title || "Untitled"}`}
        onClick={() => {
          setDraft(title);
          setEditing(true);
        }}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-button text-text-tertiary opacity-0 transition-opacity duration-[var(--motion-duration-base)] hover:bg-surface hover:text-text focus-visible:opacity-100"
      >
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          className="h-3 w-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="M11.5 2.5l2 2L6 12l-3 1 1-3z" />
        </svg>
      </button>
      <button
        ref={menuBtnRef}
        type="button"
        aria-label={`Row menu: ${title || "Untitled"}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-button text-text-tertiary opacity-0 transition-opacity duration-[var(--motion-duration-base)] hover:bg-surface hover:text-text focus-visible:opacity-100"
      >
        <MoreVertical size={12} strokeWidth={1.5} aria-hidden="true" />
      </button>
      {menuOpen && (
        <GridMenuPortal
          anchorRef={menuBtnRef}
          label={`Row menu: ${title || "Untitled"}`}
          onClose={() => setMenuOpen(false)}
        >
          <GridMenuItem
            onSelect={() => {
              setMenuOpen(false);
              context.onDuplicateRow(row.id);
            }}
          >
            Duplicate
          </GridMenuItem>
          <GridMenuDivider />
          <GridMenuItem
            danger
            onSelect={() => {
              setMenuOpen(false);
              context.onRequestDeleteRow(row);
            }}
          >
            Delete row
          </GridMenuItem>
        </GridMenuPortal>
      )}
    </span>
  );
}

const EMPTY_HINT = <span className="ag-cell-empty">Empty</span>;

/** Per-Cell save-failure indicator (ticket 02). Shown when the workspace's
 *  optimistic save for this Cell rejected; the canvas reverted the value. */
function CellErrorBadge({ props }: { props: GridCellProps }) {
  const { context, data, colDef } = props;
  const message =
    data && colDef?.colId
      ? context.cellErrors.get(`${data.row.id}:${colDef.colId}`)
      : undefined;
  if (!message) return null;
  return (
    <span
      role="alert"
      title={`Couldn't save: ${message}`}
      className="absolute right-1 top-0 flex h-full items-center text-danger"
      aria-label={`Couldn't save this cell: ${message}`}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5">
        <path
          d="M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm0 3v4M8 11.5v.01"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

/** Wrapper for editable cells: reserves the error-badge slot and shows the
 *  Empty hint when there is no value. */
function CellShell({
  props,
  children,
}: {
  props: GridCellProps;
  children?: React.ReactNode;
}) {
  return (
    <span className="relative block h-full">
      {children ?? EMPTY_HINT}
      <CellErrorBadge props={props} />
    </span>
  );
}

export function TextCell(props: GridCellProps) {
  const { value } = props;
  if (value == null || value === "") return <CellShell props={props} />;
  return (
    <CellShell props={props}>
      <span className="ag-cell-text text-sm text-text">{value}</span>
    </CellShell>
  );
}

export function NumberCell(props: GridCellProps) {
  const { value } = props;
  if (value == null || value === "") return <CellShell props={props} />;
  return (
    <CellShell props={props}>
      <span className="ag-cell-num text-sm text-text">{value}</span>
    </CellShell>
  );
}

export function DateCell(props: GridCellProps) {
  const { value } = props;
  if (value == null || value === "") return <CellShell props={props} />;
  return (
    <CellShell props={props}>
      <span className="ag-cell-num text-sm text-text">{formatCellDate(value)}</span>
    </CellShell>
  );
}

export function SelectCell({ value, config }: GridCellProps) {
  const option = config.options?.find((o) => o.id === value);
  if (!option) return EMPTY_HINT;
  return <Chip option={option} />;
}

export function MultiSelectCell({ value, config }: GridCellProps) {
  if (value == null || value === "") return EMPTY_HINT;
  let ids: string[] = [];
  try {
    const parsed = JSON.parse(value) as unknown;
    ids = Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return EMPTY_HINT;
  }
  const options = config.options ?? [];
  return (
    <span className="ag-tags">
      {ids.map((id) => {
        const option = options.find((o) => o.id === id);
        return option ? <Chip key={id} option={option} /> : null;
      })}
    </span>
  );
}

export function CheckboxCell({
  value,
  colDef,
  data,
  context,
  eGridCell,
}: GridCellProps) {
  const on = value === "1";
  const rowId = data?.row.id;
  const colId = colDef?.colId;
  const commit = (next: boolean) => {
    if (rowId == null || !colId) return;
    void context.onCellValueChanged(rowId, Number(colId), next ? "1" : "0");
  };

  // Space toggles when keyboard focus is on the Cell (grid cell nav), not
  // just on the checkbox input itself.
  useEffect(() => {
    const el = eGridCell;
    if (!el || rowId == null || !colId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Spacebar") {
        e.preventDefault();
        commit(!on);
      }
    };
    el.addEventListener("keydown", onKeyDown);
    return () => el.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eGridCell, rowId, colId, on]);

  return (
    <input
      type="checkbox"
      className="ag-check-input"
      checked={on}
      aria-label={colDef?.headerName ?? "Checkbox"}
      tabIndex={-1}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => commit(e.target.checked)}
    />
  );
}

export function RatingCell({ value, config }: GridCellProps) {
  const max = config.max ?? 5;
  const rating = Number(value);
  if (value == null || value === "" || Number.isNaN(rating)) {
    return <RatingStars value={0} max={max} />;
  }
  return <RatingStars value={rating} max={max} />;
}

export function UrlCell({ value }: GridCellProps) {
  if (value == null || value === "") return EMPTY_HINT;
  let hostname = value;
  try {
    hostname = new URL(value).hostname;
  } catch {
    // keep the raw string as the link text
  }
  return (
    <a
      href={value}
      target="_blank"
      rel="noopener noreferrer"
      className="ag-cell-url"
      onClick={(e) => e.stopPropagation()}
    >
      {hostname}
      <ExternalLink size={12} strokeWidth={1.5} aria-hidden="true" />
    </a>
  );
}

export function CurrencyCell({ value, config }: GridCellProps) {
  if (value == null || value === "") return EMPTY_HINT;
  return (
    <span className="ag-cell-num text-sm text-text">
      {formatCellCurrency(value, config.symbol, config.decimals)}
    </span>
  );
}

export function RelationCell({ value, relationTitles }: GridCellProps) {
  if (value == null || value === "") return EMPTY_HINT;
  const refs = decodeRelationRefs(value);
  if (refs.length === 0) return EMPTY_HINT;
  const shown = refs.slice(0, 2);
  return (
    <span className="ag-tags">
      {shown.map((ref) => (
        <span key={`${ref.entity_type}:${ref.entity_id}`} className="ag-chip">
          {relationTitles.get(`${ref.entity_type}:${ref.entity_id}`) ??
            `${ref.entity_type} #${ref.entity_id}`}
        </span>
      ))}
      {refs.length > 2 ? (
        <span className="rounded-full border border-border px-2 py-0.5 text-xs text-text-tertiary">
          +{refs.length - 2}
        </span>
      ) : null}
    </span>
  );
}

export { parseConfig };
