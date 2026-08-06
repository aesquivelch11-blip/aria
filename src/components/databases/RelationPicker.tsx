import { useEffect, useRef, useState } from "react";
import {
  getSearchResultsForRefs,
  search,
  type SearchResult,
} from "../../db/repositories/search";
import type { RelationRef, RelationTargetType } from "../../db/types";
import { decodeRelationRefs, encodeRelationRefs } from "../../lib/databaseViews";
import { cn } from "../../lib/utils";
import { useCloseOnOutsideClick } from "../../lib/useCloseOnOutsideClick";

export interface RelationPickerProps {
  value: string | null;
  targets: RelationTargetType[];
  onSubmit: (value: string | null) => void;
  onCancel: () => void;
}

type ResultItem = SearchResult & { entity_type: RelationTargetType };

function refKey(ref: { entity_type: string; entity_id: number }): string {
  return `${ref.entity_type}:${ref.entity_id}`;
}

function isTarget(result: SearchResult): result is ResultItem {
  return (
    result.entity_type === "note" ||
    result.entity_type === "task" ||
    result.entity_type === "project" ||
    result.entity_type === "goal" ||
    result.entity_type === "checkpoint" ||
    result.entity_type === "mission"
  );
}

export function RelationPicker({
  value,
  targets,
  onSubmit,
  onCancel,
}: RelationPickerProps) {
  const [selected, setSelected] = useState<RelationRef[]>(() =>
    decodeRelationRefs(value),
  );
  // Sync with a controlled parent that updates the value prop
  useEffect(() => {
    setSelected(decodeRelationRefs(value));
  }, [value]);
  const selectedKeys = new Set(selected.map(refKey));

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ResultItem[]>([]);
  const [titles, setTitles] = useState<Map<string, string>>(new Map());
  const generation = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  // Resolve titles for selected refs that don't have one yet
  useEffect(() => {
    const missing = selected.filter((r) => !titles.has(refKey(r)));
    if (missing.length === 0) return;
    let cancelled = false;
    void getSearchResultsForRefs(missing).then((resolved) => {
      if (cancelled) return;
      setTitles((prev) => {
        const next = new Map(prev);
        for (const r of resolved) next.set(refKey(r), r.title);
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [selected, titles]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Additions and removals already commit immediately, so an outside click
  // only needs to close the picker; every add/select/relation editor in
  // this table follows the same close-on-outside-click contract.
  useCloseOnOutsideClick(rootRef, onCancel);

  // Debounced search with stale-response protection
  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const current = ++generation.current;
    const timer = setTimeout(() => {
      void search(query.trim()).then((all) => {
        if (generation.current !== current) return;
        setResults(
          all.filter(isTarget).filter((r) => targets.includes(r.entity_type)),
        );
        setActiveIndex(-1);
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [query, targets]);

  function addRef(result: ResultItem) {
    const next = [
      ...selected,
      { entity_type: result.entity_type, entity_id: result.entity_id },
    ];
    setSelected(next);
    setTitles((prev) => new Map(prev).set(refKey(result), result.title));
    onSubmit(encodeRelationRefs(next));
    setQuery("");
    setResults([]);
    setActiveIndex(-1);
    generation.current++;
    inputRef.current?.focus();
  }

  function removeRef(ref: RelationRef) {
    const next = selected.filter((r) => refKey(r) !== refKey(ref));
    setSelected(next);
    onSubmit(encodeRelationRefs(next));
  }

  const visibleResults = results.filter((r) => !selectedKeys.has(refKey(r)));

  return (
    <div
      ref={rootRef}
      className="space-y-2 rounded-sm border border-accent bg-surface-elevated p-2"
    >
      <div className="flex flex-wrap gap-1">
        {selected.map((ref) => {
          const title = titles.get(refKey(ref));
          return (
            <span
              key={refKey(ref)}
              className="inline-flex items-center gap-1 rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent"
            >
              {title ?? `Unavailable ${ref.entity_type} #${ref.entity_id}`}
              <button
                type="button"
                aria-label={`Remove ${title ?? `${ref.entity_type} #${ref.entity_id}`}`}
                onClick={() => removeRef(ref)}
                className="text-accent hover:text-accent-hover"
              >
                ×
              </button>
            </span>
          );
        })}
      </div>
      <input
        ref={inputRef}
        type="search"
        aria-label="Search linked items"
        aria-expanded={visibleResults.length > 0}
        aria-controls="relation-results"
        aria-activedescendant={
          activeIndex >= 0 ? `relation-result-${activeIndex}` : undefined
        }
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && visibleResults.length > 0) {
            e.preventDefault();
            setActiveIndex(
              (i) => (i + 1) % visibleResults.length,
            );
          } else if (e.key === "ArrowUp" && visibleResults.length > 0) {
            e.preventDefault();
            setActiveIndex(
              (i) => (i - 1 + visibleResults.length) % visibleResults.length,
            );
          } else if (e.key === "Enter" && activeIndex >= 0) {
            e.preventDefault();
            addRef(visibleResults[activeIndex]);
          } else if (e.key === "Escape") {
            if (query) {
              setQuery("");
              setResults([]);
              setActiveIndex(-1);
            } else {
              onCancel();
            }
          }
        }}
        placeholder="Search linked items"
        className="w-full rounded-sm border border-border bg-surface px-2 py-1 text-sm text-text outline-none focus:border-accent"
      />
      {visibleResults.length > 0 && (
        // biome-ignore lint/a11y/useFocusableInteractive: APG combobox-listbox popup — focus stays in the search input, options are aria-activedescendant targets.
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: same APG pattern; the input owns interaction.
        <ul
          id="relation-results"
          // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: APG listbox popup; the search input owns interaction.
          // biome-ignore lint/a11y/useSemanticElements: searchable results picker, not a fixed <select>.
          role="listbox"
          aria-label="Search results"
          className="max-h-40 space-y-1 overflow-y-auto"
        >
          {visibleResults.map((result, i) => (
            // biome-ignore lint/a11y/useFocusableInteractive: option rows are aria-activedescendant targets; the wrapping button below is the focusable element.
            <li
              key={refKey(result)}
              id={`relation-result-${i}`}
              // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: APG option row for the picker.
              // biome-ignore lint/a11y/useSemanticElements: picker rows, not <option>.
              role="option"
              aria-selected={i === activeIndex}
            >
              <button
                type="button"
                onClick={() => addRef(result)}
                onMouseEnter={() => setActiveIndex(i)}
                className={cn(
                  "w-full rounded-sm px-2 py-1 text-left text-sm text-text hover:bg-surface",
                  i === activeIndex && "bg-surface",
                )}
              >
                {result.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
