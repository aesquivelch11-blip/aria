import type { IHeaderParams } from "@ag-grid-community/core";
import { ArrowDown, ArrowUp } from "lucide-react";
// Custom header for the Databases grid: the View owns sorting (ADR-0004),
// so the header is a calm click-to-cycle control (asc → desc → off) that
// reports the next rules through the workspace seam. The column menu (⋮)
// joins this header in the menus ticket.
import { useEffect, useRef } from "react";
import type { DatabaseSortRule } from "../../../db/types";
import type { GridRowData } from "./gridCells";

export type SortDir = "ASC" | "DESC" | null;

export interface AriaHeaderParams {
  sortDir: SortDir;
  onSort: (dir: "ASC" | "DESC" | null) => void;
}

export function AriaHeader(props: IHeaderParams<GridRowData>) {
  const { sortDir, onSort } = props as IHeaderParams<GridRowData> &
    AriaHeaderParams;
  const hostRef = useRef<HTMLDivElement>(null);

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
    <div ref={hostRef} className="flex h-full w-full items-center">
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
