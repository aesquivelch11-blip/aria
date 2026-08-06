import {
  CheckSquare,
  Compass,
  Database,
  FolderKanban,
  ListChecks,
  Mountain,
  Search,
  StickyNote,
  Target,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { type SearchResult, search } from "../../db/repositories/search";
import { cn } from "../../lib/utils";
import { useDialogExit } from "../../lib/useDialogExit";
import { DialogBackdrop, DialogSurface } from "../ui/DialogSurface";
import { HighlightedSnippet } from "./HighlightedSnippet";

interface SearchPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (result: SearchResult) => void;
}

const ENTITY_ICONS: Record<string, LucideIcon> = {
  task: CheckSquare,
  note: StickyNote,
  project: FolderKanban,
  goal: Target,
  checkpoint: Mountain,
  mission: Compass,
  habit: ListChecks,
  database: Database,
  database_row: Database,
};

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "a[href]",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export function SearchPalette({
  open,
  onClose,
  onNavigate,
}: SearchPaletteProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const listboxId = `${titleId}-results`;
  const optionId = (index: number) => `${listboxId}-option-${index}`;
  const { visible, exiting, handleClose } = useDialogExit(open);

  useEffect(() => {
    if (!open) return;

    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setQuery("");
    setResults([]);
    setSelectedIndex(0);
    inputRef.current?.focus();

    return () => {
      previouslyFocusedRef.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!visible && !exiting) onClose();
  }, [visible, exiting, onClose]);

  const searchGenerationRef = useRef(0);

  const doSearch = useCallback(async () => {
    const gen = ++searchGenerationRef.current;
    if (!query.trim()) {
      setResults([]);
      return;
    }

    const nextResults = await search(query);
    if (gen !== searchGenerationRef.current) return;
    setResults(nextResults);
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(doSearch, 200);
    return () => clearTimeout(timer);
  }, [doSearch]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      handleClose();
      return;
    }

    if (event.key === "Tab") {
      const focusableElements = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ??
          [],
      );
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (!firstElement || !lastElement) return;

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
      return;
    }

    if (event.target !== inputRef.current || results.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((previous) =>
        Math.min(previous + 1, results.length - 1),
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((previous) => Math.max(previous - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      onNavigate(results[selectedIndex]);
      handleClose();
    }
  };

  if (!visible) return null;

  const groupedResults = Object.entries(
    results.reduce<Record<string, SearchResult[]>>((groups, result) => {
      groups[result.entity_type] ??= [];
      groups[result.entity_type].push(result);
      return groups;
    }, {}),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20">
      <DialogBackdrop
        exiting={exiting}
        onMouseDown={() => handleClose()}
      />
      <DialogSurface
        ref={dialogRef}
        exiting={exiting}
        // biome-ignore lint/a11y/useSemanticElements: native <dialog> changes the focus-trap behavior; the DialogSurface pattern is intentional.
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="glass relative w-full max-w-xl"
        onKeyDown={handleKeyDown}
      >
        <h2 id={titleId} className="sr-only">
          Search Aria
        </h2>
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Search
            aria-hidden="true"
            size={18}
            strokeWidth={1.5}
            className="text-text-tertiary"
          />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search everything"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={
              results[selectedIndex] ? optionId(selectedIndex) : undefined
            }
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search everything..."
            className="flex-1 bg-transparent text-sm text-text placeholder:text-text-tertiary focus:outline-none"
          />
          <button
            type="button"
            onClick={() => handleClose()}
            className="text-text-tertiary hover:text-text"
            aria-label="Close search"
          >
            <X aria-hidden="true" size={16} />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {results.length === 0 && query.trim() && (
            <p
              // biome-ignore lint/a11y/useSemanticElements: this is a live-region empty-state announcement, not a form <output>.
              role="status"
              className="py-6 text-center text-sm text-text-tertiary"
            >
              No results found.
            </p>
          )}
          <div
            id={listboxId}
            // biome-ignore lint/a11y/useSemanticElements: rich result list (icons, grouping) can't be a native <select>; focus stays on the combobox input via aria-activedescendant.
            role="listbox"
            tabIndex={-1}
            aria-label="Search results"
          >
            {groupedResults.map(([type, items]) => {
              const headingId = `${listboxId}-${type}-heading`;
              return (
                // biome-ignore lint/a11y/useSemanticElements: this is a result grouping, not a form fieldset.
                <div key={type} role="group" aria-labelledby={headingId}>
                  <p
                    id={headingId}
                    className="px-2 py-1 text-xs font-medium uppercase tracking-wide text-text-tertiary"
                  >
                    {type}s
                  </p>
                  {items.map((result) => {
                    const index = results.indexOf(result);
                    const Icon = ENTITY_ICONS[result.entity_type];
                    return (
                      <button
                        id={optionId(index)}
                        key={`${result.entity_type}-${result.entity_id}`}
                        type="button"
                        // biome-ignore lint/a11y/useSemanticElements: rich result row (icon, title, subtitle) can't be a native <option>.
                        role="option"
                        tabIndex={-1}
                        aria-selected={index === selectedIndex}
                        onMouseEnter={() => setSelectedIndex(index)}
                        onClick={() => {
                          onNavigate(result);
                          handleClose();
                        }}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-button px-3 py-2 text-left transition-colors",
                          index === selectedIndex
                            ? "bg-accent-surface-selected"
                            : "hover:bg-surface-elevated",
                        )}
                      >
                        {Icon ? (
                          <Icon
                            aria-hidden="true"
                            size={16}
                            strokeWidth={1.5}
                            className="flex-shrink-0 text-text-tertiary"
                          />
                        ) : (
                          <span aria-hidden="true" className="text-sm">
                            {"•"}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-text">
                            {result.title || "Untitled"}
                          </span>
                          <span className="block truncate text-xs text-text-tertiary">
                            <HighlightedSnippet snippet={result.snippet} />
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </DialogSurface>
    </div>
  );
}
