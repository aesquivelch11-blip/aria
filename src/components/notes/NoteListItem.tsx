import { StickyNote } from "lucide-react";
import { memo } from "react";

interface NoteListItemProps {
  id: number;
  title: string;
  preview: string;
  updatedAt: string;
  isActive: boolean;
  onSelect: (id: number) => void;
  projectName?: string;
}

export const NoteListItem = memo(function NoteListItem({
  id,
  title,
  preview,
  updatedAt,
  isActive,
  onSelect,
  projectName,
}: NoteListItemProps) {
  // ponytail: regex chain for markdown preview; order matters — fences before rules
  // before markers before formatting. Each pass strips one syntax layer.
  const displayPreview =
    preview
      .replace(/^```.*$/gm, "") // code fences
      .replace(/^#{1,6}\s+/gm, "") // headings
      .replace(/^\s*(?:---|\*\*\*|___)\s*$/gm, "") // horizontal rules
      .replace(/^\s*\d+\.\s+/gm, "") // ordered list markers
      .replace(/^[-*+]\s+/gm, "") // bullet markers
      .replace(/^>\s?/gm, "") // blockquote markers
      .replace(/(\*\*|__)(.*?)\1/g, "$2") // bold
      .replace(/(\*|_)(.*?)\1/g, "$2") // italic
      .replace(/`([^`]+)`/g, "$1") // inline code
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links -> text
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || "Empty note";
  const date = new Date(updatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      className={`w-full rounded-button px-3 py-3 text-left transition-[background-color,border-color] duration-[var(--motion-duration-base)] pressable ${
        isActive
          ? "border border-border bg-accent-surface-selected"
          : "border border-transparent hover:bg-surface-elevated"
      }`}
    >
      <div className="flex items-center gap-2">
        <StickyNote
          size={14}
          strokeWidth={1.5}
          className="text-accent flex-shrink-0"
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-text">
          {title || "Untitled"}
        </span>
        <span className="text-xs text-text-tertiary">{date}</span>
      </div>
      <div className="mt-1 flex min-w-0 items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-xs leading-5 text-text-secondary">
          {displayPreview}
        </p>
        {projectName && (
          <span className="max-w-28 truncate rounded-full bg-accent-surface-selected px-2 py-0.5 text-xs text-accent">
            {projectName}
          </span>
        )}
      </div>
    </button>
  );
});
