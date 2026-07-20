import type { NoteListRow } from "../../db/types";
import { NoteListItem } from "./NoteListItem";

interface NoteListProps {
  notes: NoteListRow[];
  activeId: number | null;
  onSelect: (id: number) => void;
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
          id={note.id}
          title={note.title}
          preview={note.preview}
          updatedAt={note.updated_at}
          isActive={note.id === activeId}
          projectName={
            note.project_id == null ? undefined : projectNames[note.project_id]
          }
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
