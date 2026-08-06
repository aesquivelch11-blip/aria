import { ExternalLink, Star } from "lucide-react";
import type { ColumnType, DatabaseColumnConfig, SelectOption } from "../../db/types";
import { decodeRelationRefs } from "../../lib/databaseViews";
import { cn } from "../../lib/utils";

interface CellRendererProps {
  columnType: ColumnType;
  config: string; // JSON
  value: string | null;
  showEmpty?: boolean;
  relationTitles?: Map<string, string>;
}

function parseConfig(config: string): DatabaseColumnConfig {
  try {
    return JSON.parse(config) as DatabaseColumnConfig;
  } catch {
    return {};
  }
}

function SelectPills({
  options,
  selectedIds,
}: {
  options: SelectOption[];
  selectedIds: string[];
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {selectedIds.map((id) => {
        const opt = options.find((o) => o.id === id);
        if (!opt) return null;
        return (
          <span
            key={id}
            className="inline-flex items-center gap-1 rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent"
          >
            {opt.color && (
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: opt.color }}
              />
            )}
            {opt.label}
          </span>
        );
      })}
    </div>
  );
}

function RatingDots({ value, max }: { value: number; max: number }) {
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: max }, (_, i) => i + 1).map((rating) => (
        <span
          key={rating}
          className={cn(
            "h-2 w-2 rounded-full",
            rating <= value ? "bg-accent" : "border border-border",
          )}
        />
      ))}
    </div>
  );
}

export function CellRenderer({
  columnType,
  config,
  value,
  showEmpty = true,
  relationTitles,
}: CellRendererProps) {
  if (value === null || value === "") {
    return showEmpty ? (
      <span className="text-xs text-text-tertiary">—</span>
    ) : null;
  }

  const cfg = parseConfig(config);

  switch (columnType) {
    case "text":
      return <span className="text-sm text-text">{value}</span>;

    case "number":
      return (
        <span className="text-sm tabular-nums text-text">{value}</span>
      );

    case "date": {
      const d = new Date(`${value}T00:00:00`);
      if (Number.isNaN(d.getTime())) return <span className="text-sm text-text">{value}</span>;
      return (
        <span className="text-sm text-text">
          {new Intl.DateTimeFormat(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          }).format(d)}
        </span>
      );
    }

    case "select": {
      const opt = cfg.options?.find((o) => o.id === value);
      if (!opt) return <span className="text-xs text-text-tertiary">—</span>;
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent">
          {opt.color && (
            <span
              aria-hidden="true"
              className="size-2 rounded-full"
              style={{ backgroundColor: opt.color }}
            />
          )}
          {opt.label}
        </span>
      );
    }

    case "multi_select": {
      let ids: string[] = [];
      try {
        ids = JSON.parse(value) as string[];
      } catch {
        // empty
      }
      return <SelectPills options={cfg.options ?? []} selectedIds={ids} />;
    }

    case "checkbox":
      return (
        <span
          className={cn(
            "flex h-4 w-4 items-center justify-center rounded-full border-2",
            value === "1"
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border",
          )}
        >
          {value === "1" && (
            <span className="text-xs leading-none text-accent-foreground">✓</span>
          )}
        </span>
      );

    case "url":
      return (
        <a
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm text-accent underline underline-offset-2 hover:text-accent-hover"
          onClick={(e) => e.stopPropagation()}
        >
          {(() => { try { return new URL(value).hostname } catch { return value } })()}
          <ExternalLink size={10} strokeWidth={1.5} aria-hidden="true" />
        </a>
      );

    case "currency": {
      const num = Number(value);
      if (Number.isNaN(num))
        return <span className="text-sm text-text">{value}</span>;
      const decimals = cfg.decimals ?? 2;
      // Locale-neutral like the date branch: grouping follows the user's
      // environment, not a hardcoded en-US.
      const formatted = new Intl.NumberFormat(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(num);
      return (
        <span className="text-sm tabular-nums text-text">
          {cfg.symbol ?? "$"}
          {formatted}
        </span>
      );
    }

    case "rating": {
      const num = Number(value);
      const max = cfg.max ?? 5;
      if (Number.isNaN(num)) return <RatingDots value={0} max={max} />;
      return <RatingDots value={num} max={max} />;
    }

    case "relation": {
      const refs = decodeRelationRefs(value);
      if (refs.length === 0) {
        return <span className="text-xs text-text-tertiary">—</span>;
      }
      const shown = refs.slice(0, 2);
      return (
        <div className="flex flex-wrap items-center gap-1">
          {shown.map((ref) => (
            <span
              key={`${ref.entity_type}:${ref.entity_id}`}
              className="rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent"
            >
              {relationTitles?.get(`${ref.entity_type}:${ref.entity_id}`) ??
                `${ref.entity_type} #${ref.entity_id}`}
            </span>
          ))}
          {refs.length > 2 && (
            <span className="rounded-full border border-border px-2 py-0.5 text-xs text-text-tertiary">
              +{refs.length - 2}
            </span>
          )}
        </div>
      );
    }

    default:
      return <span className="text-sm text-text">{value}</span>;
  }
}
