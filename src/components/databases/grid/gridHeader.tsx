import type { IHeaderParams } from "@ag-grid-community/core";
import { ArrowDown, ArrowUp, MoreVertical } from "lucide-react";
// Custom header for the Databases grid: the View owns sorting (ADR-0004),
// so the header is a calm click-to-cycle control (asc → desc → off) that
// reports the next rules through the workspace seam. The column menu (⋮)
// offers sort, rename, change type, config, move, and delete (ticket 06).
import { useEffect, useRef, useState } from "react";
import type { DatabaseColumn, DatabaseSortRule } from "../../../db/types";
import type { GridContext, GridRowData } from "./gridCells";
import { GridMenuDivider, GridMenuItem, GridMenuPortal } from "./GridMenuPortal";

export type SortDir = "ASC" | "DESC" | null;

export interface AriaHeaderParams {
  sortDir: SortDir;
  onSort: (dir: "ASC" | "DESC" | null) => void;
  /** Absent for the fixed Title column, which has no menu (ticket 06: menus
   *  cover data Columns; Title rename lives on the Row's own title cell). */
  column?: DatabaseColumn;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
}

export function AriaHeader(
  props: IHeaderParams<GridRowData, GridContext> & AriaHeaderParams,
) {
  const { sortDir, onSort, column, canMoveLeft, canMoveRight, context } =
    props;
  const {
    onChangeType,
    onEditColumnConfig,
    onRenameColumn,
    onMoveColumn,
    onRequestDeleteColumn,
  } = context;
  const hostRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(column?.name ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function commitRename() {
    if (!column) return;
    const trimmed = draft.trim();
    setEditing(false);
    if (!trimmed || trimmed === column.name) {
      setDraft(column.name);
      return;
    }
    onRenameColumn(column, trimmed);
  }

  useEffect(() => {
    // AG Grid's React integration commits header components before they are
    // attached to the header cell, and refreshes wipe attributes it manages
    // (aria-sort included) after a column-defs change. Retry briefly for the
    // attachment, then keep the attribute pinned with a cell observer.
    const ariaSort =
      sortDir === "ASC"
        ? "ascending"
        : sortDir === "DESC"
          ? "descending"
          : "none";
    let attempts = 0;
    let timer = 0;
    let observer: MutationObserver | null = null;
    const apply = () => {
      const cell = hostRef.current?.closest(".ag-header-cell");
      if (!cell) return;
      cell.setAttribute("aria-sort", ariaSort);
      if (!observer) {
        observer = new MutationObserver(() => {
          if (cell.getAttribute("aria-sort") !== ariaSort) {
            cell.setAttribute("aria-sort", ariaSort);
          }
        });
        observer.observe(cell, {
          attributes: true,
          attributeFilter: ["aria-sort"],
        });
      }
    };
    apply();
    if (!hostRef.current?.closest(".ag-header-cell")) {
      const retry = () => {
        if (hostRef.current?.closest(".ag-header-cell")) apply();
        else if (attempts++ < 20) timer = window.setTimeout(retry, 50);
      };
      timer = window.setTimeout(retry, 50);
    }
    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  }, [sortDir]);

  const dir = sortDir ?? null;

  return (
    <div ref={hostRef} className="flex h-full w-full items-center gap-1">
      {editing ? (
        <input
          ref={inputRef}
          type="text"
          aria-label={`Rename column: ${column?.name ?? ""}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitRename();
            else if (e.key === "Escape") {
              setDraft(column?.name ?? "");
              setEditing(false);
            }
          }}
          className="min-w-0 flex-1 rounded-sm border border-accent bg-surface px-1 py-0.5 text-xs font-medium text-text outline-none"
        />
      ) : (
        <button
          type="button"
          className="ag-header-sort-btn"
          onClick={() =>
            onSort(sortDir === null ? "ASC" : sortDir === "ASC" ? "DESC" : null)
          }
        >
          <span className="truncate">{props.displayName}</span>
          {dir === "ASC" ? (
            <ArrowUp size={10} strokeWidth={2} aria-hidden="true" />
          ) : dir === "DESC" ? (
            <ArrowDown size={10} strokeWidth={2} aria-hidden="true" />
          ) : null}
        </button>
      )}
      {column && (
        <>
          <button
            ref={menuBtnRef}
            type="button"
            aria-label={`Column menu: ${column.name}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-button text-text-tertiary opacity-0 transition-opacity hover:bg-surface hover:text-text focus-visible:opacity-100"
          >
            <MoreVertical size={12} strokeWidth={1.5} aria-hidden="true" />
          </button>
          {menuOpen && (
            <GridMenuPortal
              anchorRef={menuBtnRef}
              label={`Column menu: ${column.name}`}
              onClose={() => setMenuOpen(false)}
            >
              <GridMenuItem
                onSelect={() => {
                  setMenuOpen(false);
                  onSort("ASC");
                }}
              >
                Sort ascending
              </GridMenuItem>
              <GridMenuItem
                onSelect={() => {
                  setMenuOpen(false);
                  onSort("DESC");
                }}
              >
                Sort descending
              </GridMenuItem>
              {sortDir !== null && (
                <GridMenuItem
                  onSelect={() => {
                    setMenuOpen(false);
                    onSort(null);
                  }}
                >
                  Clear sort
                </GridMenuItem>
              )}
              <GridMenuDivider />
              <GridMenuItem
                onSelect={() => {
                  setMenuOpen(false);
                  setEditing(true);
                }}
              >
                Rename
              </GridMenuItem>
              <GridMenuItem
                onSelect={() => {
                  setMenuOpen(false);
                  onChangeType(column);
                }}
              >
                Change type
              </GridMenuItem>
              <GridMenuItem
                onSelect={() => {
                  setMenuOpen(false);
                  onEditColumnConfig(column);
                }}
              >
                Edit config
              </GridMenuItem>
              <GridMenuItem
                disabled={!canMoveLeft}
                onSelect={() => {
                  setMenuOpen(false);
                  onMoveColumn(column, "left");
                }}
              >
                Move left
              </GridMenuItem>
              <GridMenuItem
                disabled={!canMoveRight}
                onSelect={() => {
                  setMenuOpen(false);
                  onMoveColumn(column, "right");
                }}
              >
                Move right
              </GridMenuItem>
              <GridMenuDivider />
              <GridMenuItem
                danger
                onSelect={() => {
                  setMenuOpen(false);
                  onRequestDeleteColumn(column);
                }}
              >
                Delete column
              </GridMenuItem>
            </GridMenuPortal>
          )}
        </>
      )}
    </div>
  );
}

/** Next rules array for one column, keeping the view's other rules. */
export function nextSortRules(
  sort: DatabaseSortRule[],
  columnId: number | "title",
  dir: "ASC" | "DESC" | null,
): DatabaseSortRule[] {
  const others = sort.filter((rule) => rule.columnId !== columnId);
  if (dir === null) return others;
  return [{ columnId, dir }, ...others];
}
