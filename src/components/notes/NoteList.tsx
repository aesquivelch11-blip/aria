import type { Note } from "../../db/types";
import { NoteListItem } from "./NoteListItem";

interface NoteListProps {
  notes: Note[];
  activeId: number | null;
  onSelect: (note: Note) => void;
  projectNames: Record<number, string>;
}

export function NoteList({
  notes,
  activeId,
  onSelect,
  projectNames,
}: NoteListProps) {
  return (
    <div className="space-y-1">
      {notes.map((note) => (
        <NoteListItem
          key={note.id}
          note={note}
          isActive={note.id === activeId}
          projectName={note.project_id == null ? undefined : projectNames[note.project_id]}
          onClick={() => onSelect(note)}
        />
      ))}
    </div>
  );
}
