import { StickyNote } from "lucide-react";
import type { Note } from "../../db/types";

interface NoteListItemProps {
  note: Note;
  isActive: boolean;
  onClick: () => void;
  projectName?: string;
}

export function NoteListItem({ note, isActive, onClick, projectName }: NoteListItemProps) {
  const preview =
    note.content_markdown
      .replace(/^#{1,6}\s+/gm, "") // headings
      .replace(/(\*\*|__)(.*?)\1/g, "$2") // bold
      .replace(/(\*|_)(.*?)\1/g, "$2") // italic
      .replace(/^>\s?/gm, "") // blockquote markers
      .replace(/^[-*+]\s+/gm, "") // list bullets
      .replace(/`([^`]+)`/g, "$1") // inline code
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links -> text
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || "Empty note";
  const date = new Date(note.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <button
      onClick={onClick}
      className={`w-full rounded-button px-3 py-3 text-left transition-[background-color,border-color] duration-200 pressable ${
        isActive
          ? "border-l-2 border-l-accent bg-accent/15 border-y border-r border-border"
          : "border border-transparent hover:bg-surface-elevated"
      }`}
    >
      <div className="flex items-center gap-2">
        <StickyNote size={14} strokeWidth={1.5} className="text-accent flex-shrink-0" aria-hidden="true" />
        <h4 className="flex-1 truncate text-sm font-medium text-text">
          {note.title || "Untitled"}
        </h4>
        <span className="text-xs text-text-tertiary">{date}</span>
      </div>
      <div className="mt-1 flex min-w-0 items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-xs leading-5 text-text-secondary">
          {preview}
        </p>
        {projectName && (
          <span className="max-w-28 truncate rounded-full bg-accent/10 px-2 py-0.5 text-[11px] text-accent">
            {projectName}
          </span>
        )}
      </div>
    </button>
  );
}
