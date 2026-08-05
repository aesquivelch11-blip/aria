import { useCallback, useEffect, useState } from "react";
import * as metaRepo from "../../db/repositories/meta";
import * as notesRepo from "../../db/repositories/notes";
import type { Note } from "../../db/types";
import { Card, CardTitle } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";
import { Skeleton } from "../ui/Skeleton";

interface RecentNotesCardProps {
  onOpenNote: (noteId: number) => void;
  onEmpty?: () => void;
}

function preview(markdown: string): string {
  return markdown
    .replace(/[#*`>\-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
}

function updatedLabel(value: string): string {
  return `Updated ${new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })}`;
}

export function RecentNotesCard({ onOpenNote, onEmpty }: RecentNotesCardProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [visible, setVisible] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const preference = await metaRepo.getMeta("home-show-recent-notes");
      const nextVisible = preference !== "false";
      setVisible(nextVisible);
      setNotes(nextVisible ? await notesRepo.getRecentNotes(3) : []);
    } catch {
      setError("Couldn't load recent notes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // ponytail: onEmpty intentionally unlisted — re-invocation on ref change is
  // a setState no-op, and React strict-mode would fire twice anyway.
  // biome-ignore lint/correctness/useExhaustiveDependencies: onEmpty intentionally unlisted, see comment above.
  useEffect(() => {
    if (!loading && (!visible || notes.length === 0)) {
      onEmpty?.();
    }
  }, [loading, visible, notes.length]);

  if (loading) {
    return (
      <section
        // biome-ignore lint/a11y/useSemanticElements: this is a live-region loading announcement, not a form <output>.
        role="status"
        aria-label="Loading recent notes"
        className="space-y-3 py-2"
      >
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </section>
    );
  }

  if (!visible) return null;

  if (error) {
    return (
      <Card variant="plain">
        <CardTitle>Recent Notes</CardTitle>
        <LoadErrorNotice
          message={error}
          onRetry={() => void load()}
          retryLabel="Retry notes"
          announce="polite"
        />
      </Card>
    );
  }

  if (notes.length === 0) return null;

  return (
    <Card variant="plain">
      <CardTitle>Recent Notes</CardTitle>
      <div className="divide-y divide-border">
        {notes.map((note) => {
          const title = note.title.trim() || "Untitled";
          return (
            <button
              key={note.id}
              type="button"
              aria-label={`Open note ${title}`}
              onClick={() => onOpenNote(note.id)}
              className="w-full py-3 text-left transition-colors duration-[var(--motion-duration-base)] pressable hover:text-accent"
            >
              <span className="block text-sm text-text">{title}</span>
              <span className="mt-0.5 block truncate text-xs text-text-tertiary">
                {preview(note.content_markdown) || "No preview"}
              </span>
              <span className="mt-1 block text-xs text-text-tertiary">
                {updatedLabel(note.updated_at)}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
