import { useEffect, useRef, useState } from "react";
import type {
  DatabaseCell,
  DatabaseColumn,
  DatabaseRow,
  DatabaseRowPatch,
} from "../../db/types";
import {
  createAutosaveController,
  type AutosaveController,
} from "../../lib/noteAutosave";
import { Button } from "../ui/Button";
import { DialogBackdrop } from "../ui/DialogSurface";
import { CellEditor } from "./CellEditor";
import { CellRenderer } from "./CellRenderer";
import { NoteEditor } from "../notes/NoteEditor";

export interface DatabaseRecordPanelProps {
  row: DatabaseRow;
  columns: DatabaseColumn[];
  cells: DatabaseCell[];
  relationTitles?: Map<string, string>;
  onUpdateRow: (patch: DatabaseRowPatch) => Promise<void>;
  onUpdateCell?: (
    columnId: number,
    value: string | null,
  ) => Promise<void>;
  onDuplicate: () => Promise<void>;
  onDelete: () => void;
  onClose: () => Promise<void> | void;
  returnFocusTo?: HTMLElement | null;
}

interface RowSnapshot {
  rowId: number;
  title: string;
  body: string;
}

type SaveStatus = "idle" | "saving" | "saved" | "error";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function formatRecordDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

export function DatabaseRecordPanel({
  row,
  columns,
  cells,
  relationTitles,
  onUpdateRow,
  onUpdateCell,
  onDuplicate,
  onDelete,
  onClose,
  returnFocusTo,
}: DatabaseRecordPanelProps) {
  const [title, setTitle] = useState(row.title);
  const [body, setBody] = useState(row.body);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [editingColumnId, setEditingColumnId] = useState<number | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const savedTimerRef = useRef<number | null>(null);

  const onUpdateRowRef = useRef(onUpdateRow);
  onUpdateRowRef.current = onUpdateRow;

  const controllerRef = useRef<AutosaveController<RowSnapshot> | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = createAutosaveController<RowSnapshot>(
      async (snapshot) => {
        setSaveStatus("saving");
        try {
          await onUpdateRowRef.current({
            title: snapshot.title.trim() || "Untitled",
            body: snapshot.body,
          });
          setSaveStatus("saved");
          if (savedTimerRef.current !== null) {
            window.clearTimeout(savedTimerRef.current);
          }
          savedTimerRef.current = window.setTimeout(() => {
            setSaveStatus("idle");
            savedTimerRef.current = null;
          }, 2000);
        } catch (error) {
          setSaveStatus("error");
          throw error;
        }
      },
      (snapshot) => snapshot.rowId,
      700,
    );
  }

  // Refresh local draft when the panel switches to another row
  // ponytail: title/body are listed as deps for the linter, but the row-id
  // guard keeps the original behavior: parent-driven autosave round-trips
  // must not clobber an in-flight draft or the Saved indicator.
  const prevRowIdRef = useRef(row.id);
  useEffect(() => {
    if (prevRowIdRef.current === row.id) return;
    prevRowIdRef.current = row.id;
    setTitle(row.title);
    setBody(row.body);
    setSaveStatus("idle");
  }, [row.id, row.title, row.body]);

  useEffect(() => {
    titleRef.current?.focus();
    titleRef.current?.select();
  }, []);

  useEffect(() => {
    const controller = controllerRef.current;
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
      // ponytail: best-effort flush of pending edits on unmount
      void controller?.dispose().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    const el = returnFocusTo;
    return () => {
      if (el && document.contains(el)) {
        el.focus();
      }
    };
  }, [returnFocusTo]);

  function schedule(nextTitle: string, nextBody: string) {
    setSaveStatus("idle");
    controllerRef.current?.schedule({ rowId: row.id, title: nextTitle, body: nextBody });
  }

  async function handleEscape() {
    await controllerRef.current?.flush().catch(() => undefined);
    await onClose();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      void handleEscape();
      return;
    }
    if (e.key !== "Tab") return;
    const focusable = e.currentTarget.querySelectorAll<HTMLElement>(
      FOCUSABLE_SELECTOR,
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-40">
      <DialogBackdrop onMouseDown={() => void handleEscape()} />
      <div
        ref={panelRef}
        // biome-ignore lint/a11y/useSemanticElements: native <dialog> changes the focus-trap behavior; the DialogBackdrop pattern is intentional.
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-record-panel
        onKeyDown={handleKeyDown}
        className="absolute inset-y-0 right-0 flex w-[min(26rem,100%)] flex-col border-l border-border bg-surface shadow-lift max-md:inset-x-0 max-md:w-full"
      >
      <header className="flex items-start gap-2 border-b border-border p-4">
        <div className="min-w-0 flex-1">
          <input
            ref={titleRef}
            type="text"
            aria-label="Record title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              schedule(e.target.value, body);
            }}
            className="w-full bg-transparent text-base font-semibold text-text outline-none placeholder:text-text-tertiary"
            placeholder="Untitled"
          />
          <div className="mt-1 min-h-4 text-xs text-text-tertiary">
            {saveStatus === "saved" && <span>Saved</span>}
            {saveStatus === "error" && (
              <span role="alert" className="flex items-center gap-2 text-danger">
                Could not save
                <button
                  type="button"
                  onClick={() => {
                    setSaveStatus("idle");
                    void controllerRef.current?.retry().catch(() => undefined);
                  }}
                  className="underline underline-offset-2 hover:text-danger"
                >
                  Retry save
                </button>
              </span>
            )}
          </div>
          <p className="text-xs text-text-tertiary">
            Created {formatRecordDate(row.created_at)} · Updated {formatRecordDate(row.updated_at)}
          </p>
        </div>
        <Button
          variant="ghost"
          aria-label="Close record"
          onClick={() => void onClose()}
          className="px-2 py-1"
        >
          Close
        </Button>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {columns.length > 0 && (
          <div className="space-y-3">
            {columns.map((col) => {
              const value = cells.find((c) => c.column_id === col.id)?.value ?? null;
              const isEditing = editingColumnId === col.id;
              return (
                <div key={col.id}>
                  <span className="text-xs font-medium text-text-tertiary">
                    {col.name}
                  </span>
                  <div className="mt-1">
                    {col.column_type === "checkbox" ? (
                      <button
                        type="button"
                        aria-label={`Toggle ${col.name}`}
                        onClick={() =>
                          void onUpdateCell?.(
                            col.id,
                            value === "1" ? "0" : "1",
                          )
                        }
                      >
                        <CellRenderer
                          columnType={col.column_type}
                          config={col.config}
                          value={value}
                          relationTitles={relationTitles}
                        />
                      </button>
                    ) : isEditing ? (
                      <CellEditor
                        columnType={col.column_type}
                        config={col.config}
                        value={value}
                        onSubmit={(v) => {
                          setEditingColumnId(null);
                          void onUpdateCell?.(col.id, v);
                        }}
                        onCancel={() => setEditingColumnId(null)}
                      />
                    ) : (
                      <button
                        type="button"
                        className="w-full text-left"
                        onClick={() => setEditingColumnId(col.id)}
                      >
                        <CellRenderer
                          columnType={col.column_type}
                          config={col.config}
                          value={value}
                          relationTitles={relationTitles}
                        />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div>
          <span className="text-xs font-medium text-text-tertiary">Notes</span>
          <div className="mt-1">
            <NoteEditor
              content={body}
              onChange={(md) => {
                setBody(md);
                schedule(title, md);
              }}
            />
          </div>
        </div>
      </div>

      <footer className="flex items-center justify-end gap-2 border-t border-border p-4">
        <Button
          variant="secondary"
          onClick={() => void onDuplicate()}
        >
          Duplicate row
        </Button>
        <Button variant="danger" onClick={onDelete}>
          Delete row
        </Button>
      </footer>
      </div>
    </div>
  );
}
