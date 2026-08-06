import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Button } from "../components/ui/Button";
import { IconButton } from "../components/ui/IconButton";

const NoteEditor = lazy(() =>
  import("../components/notes/NoteEditor").then((m) => ({
    default: m.NoteEditor,
  })),
);
import { ArrowLeft, PenLine, Plus, Trash2, X } from "lucide-react";
import { ImportExportButtons } from "../components/notes/ImportExportButtons";
import { NoteList } from "../components/notes/NoteList";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { SelectInput, TextInput } from "../components/ui/InputField";
import * as metaRepo from "../db/repositories/meta";
import * as notesRepo from "../db/repositories/notes";
import * as projectsRepo from "../db/repositories/projects";
import type { Note, NoteListRow, Project } from "../db/types";
import {
  type NoteSaveSnapshot,
  createNoteAutosaveController,
} from "../lib/noteAutosave";
import { cn } from "../lib/utils";

export function NotesView({
  initialNoteId,
  onInitialNoteHandled,
}: {
  initialNoteId?: number | null;
  onInitialNoteHandled?: () => void;
}) {
  const projectSelectId = useId();
  const [notes, setNotes] = useState<NoteListRow[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const [activeNote, setActiveNote] = useState<Note | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [showMobileEditor, setShowMobileEditor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [notePendingDelete, setNotePendingDelete] = useState<Note | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [creatingNote, setCreatingNote] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState("16px");
  const handledNoteIdRef = useRef<number | null>(null);
  const creatingNoteRef = useRef(false);
  const autosaveRef = useRef<ReturnType<
    typeof createNoteAutosaveController
  > | null>(null);
  const offsetRef = useRef(100);
  const [hasMore, setHasMore] = useState(true);

  const loadNotes = useCallback(async () => {
    setLoadError(null);
    setLoading(true);
    try {
      const [loadedNotes, loadedProjects] = await Promise.all([
        notesRepo.getNoteList(100, 0),
        projectsRepo.getAllProjects(),
      ]);
      setNotes(loadedNotes);
      offsetRef.current = 100;
      setHasMore(loadedNotes.length === 100);
      setProjects(loadedProjects);
    } catch {
      setLoadError("Couldn't load notes. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    try {
      const more = await notesRepo.getNoteList(100, offsetRef.current);
      setNotes((prev) => [...prev, ...more]);
      offsetRef.current += 100;
      setHasMore(more.length === 100);
    } catch {
      // ponytail: silently fail, button stays visible for retry
    }
  }, []);

  const retryLoadNotes = useCallback(() => {
    handledNoteIdRef.current = null;
    loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    void metaRepo.getMeta("note-font-size").then((v) => {
      if (v) setFontSize(v);
    });
  }, []);

  useEffect(() => {
    autosaveRef.current = createNoteAutosaveController(
      async (snapshot: NoteSaveSnapshot) => {
        setSaveStatus("saving");
        try {
          await notesRepo.updateNote(snapshot.noteId, {
            title: snapshot.title.trim() || "Untitled",
            content_markdown: snapshot.content,
          });
          setNotes((current) =>
            current
              .map((note) =>
                note.id === snapshot.noteId
                  ? {
                      ...note,
                      title: snapshot.title.trim() || "Untitled",
                      updated_at: new Date().toISOString(),
                    }
                  : note,
              )
              .sort((a, b) =>
                a.id === snapshot.noteId
                  ? -1
                  : b.id === snapshot.noteId
                    ? 1
                    : 0,
              ),
          );
          setSaveStatus("saved");
        } catch {
          setSaveStatus("error");
          throw new Error("Couldn't save note");
        }
      },
      700,
    );
    return () => {
      void autosaveRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    if (
      loading ||
      loadError ||
      initialNoteId == null ||
      handledNoteIdRef.current === initialNoteId
    )
      return;
    const match = notes.find((n) => n.id === initialNoteId);
    if (match) {
      void (async () => {
        const fullNote = await notesRepo.getNoteById(initialNoteId);
        if (fullNote) openNote(fullNote);
      })();
    }
    handledNoteIdRef.current = initialNoteId;
    onInitialNoteHandled?.();
  }, [loading, loadError, initialNoteId, notes, onInitialNoteHandled]);

  const scheduleSave = (nextTitle: string, nextContent: string) => {
    if (!activeNote) return;
    setSaveStatus("saving");
    autosaveRef.current?.schedule({
      noteId: activeNote.id,
      title: nextTitle,
      content: nextContent,
    });
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    scheduleSave(value, content);
  };

  const handleContentChange = (value: string) => {
    setContent(value);
    scheduleSave(title, value);
  };

  const flushPendingSave = useCallback(async () => {
    await autosaveRef.current?.flush();
  }, []);

  const retryFailedSave = async () => {
    try {
      setSaveStatus("saving");
      await autosaveRef.current?.retry();
    } catch {
      setSaveStatus("error");
    }
  };

  const handleDeleteNote = async () => {
    if (!notePendingDelete) return;
    const target = notePendingDelete;
    setDeleteBusy(true);
    setActionError(null);
    try {
      await autosaveRef.current?.cancel(target.id);
      await notesRepo.deleteNote(target.id);
      setNotes((current) => current.filter((note) => note.id !== target.id));
      if (activeNote?.id === target.id) {
        setActiveNote(null);
        setTitle("");
        setContent("");
        setShowMobileEditor(false);
      }
      setNotePendingDelete(null);
    } catch {
      setActionError("Couldn't delete the note. Nothing was changed.");
      setNotePendingDelete(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleNewNote = async () => {
    if (creatingNoteRef.current) return;
    creatingNoteRef.current = true;
    setCreatingNote(true);
    await flushPendingSave();
    try {
      const id = await notesRepo.createNote({
        title: "",
        content_markdown: "",
        project_id: null,
      });
      await loadNotes();
      const newNote = await notesRepo.getNoteById(id);
      if (newNote) {
        setActiveNote(newNote);
        setTitle("");
        setContent("");
        setSaveStatus("idle");
        setShowMobileEditor(true);
      }
    } finally {
      creatingNoteRef.current = false;
      setCreatingNote(false);
    }
  };

  const handleProjectChange = async (value: string) => {
    if (!activeNote) return;
    await flushPendingSave();
    const projectId = value ? Number(value) : null;
    await notesRepo.updateNote(activeNote.id, { project_id: projectId });
    const updated = { ...activeNote, project_id: projectId };
    setActiveNote(updated);
    setNotes((current) =>
      current.map((note) =>
        note.id === activeNote.id ? { ...note, project_id: projectId } : note,
      ),
    );
  };

  const handleFontSizeChange = (value: string) => {
    setFontSize(value);
    void metaRepo.setMeta("note-font-size", value);
  };

  const openNote = useCallback((note: Note) => {
    setActiveNote(note);
    setTitle(note.title);
    setContent(note.content_markdown);
    setSaveStatus("idle");
    setShowMobileEditor(true);
  }, []);

  const handleSelectNote = useCallback(
    async (id: number) => {
      await flushPendingSave();
      const fullNote = await notesRepo.getNoteById(id);
      if (fullNote) openNote(fullNote);
    },
    [flushPendingSave, openNote],
  );

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const visibleNotes = notes.filter((note) => {
    const matchesQuery =
      normalizedQuery.length === 0 ||
      note.title.toLocaleLowerCase().includes(normalizedQuery) ||
      note.preview.toLocaleLowerCase().includes(normalizedQuery);
    const matchesProject =
      projectFilter === "all" ||
      (projectFilter === "none"
        ? note.project_id === null
        : note.project_id === Number(projectFilter));
    return matchesQuery && matchesProject;
  });

  const projectNames = Object.fromEntries(
    projects.map((project) => [project.id, project.name]),
  );

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center" aria-busy="true">
        <span className="motion-skeleton h-4 w-32 rounded-full bg-surface-elevated" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="motion-fade-in">
        <div
          role="alert"
          className="flex h-full flex-col items-center justify-center gap-3"
        >
          <p className="text-text-tertiary">{loadError}</p>
          <Button onClick={retryLoadNotes}>Retry</Button>
        </div>
      </div>
    );
  }

  return (
    <div key="data">
      {actionError && (
        <p role="alert" className="motion-fade-in mx-auto mb-3 max-w-7xl text-sm text-danger">
          {actionError}
        </p>
      )}
      <div className="mx-auto grid h-full max-w-7xl grid-cols-1 overflow-hidden rounded-card border border-border bg-surface-elevated desk:grid-cols-[var(--layout-rail-standard)_minmax(0,1fr)]">
        <aside
          aria-label="Notes list"
          className={cn(
            "min-h-0 border-border bg-surface desk:border-r",
            showMobileEditor && "hidden desk:flex desk:flex-col",
            !showMobileEditor && "flex flex-col",
          )}
        >
          <div className="border-b border-border p-3">
            <div className="mb-3 flex items-start justify-between gap-2">
              <h2 className="min-w-0 truncate text-lg font-semibold text-text">
                Notes
              </h2>
              <div className="flex shrink-0 items-center gap-1">
                <ImportExportButtons onImportComplete={loadNotes} />
                <Button
                  onClick={handleNewNote}
                  aria-label="New note"
                  disabled={creatingNote}
                >
                  <Plus size={14} strokeWidth={1.5} />
                </Button>
              </div>
            </div>
            <div className="flex flex-col gap-2 desk:flex-row">
              <TextInput
                type="search"
                aria-label="Search notes"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search notes"
                surface="elevated"
                className="desk:flex-1 placeholder:text-text-tertiary focus:border-accent focus:outline-none"
              />
              <SelectInput
                aria-label="Filter notes by project"
                value={projectFilter}
                onChange={(event) => setProjectFilter(event.target.value)}
                surface="elevated"
                className="desk:w-auto focus:border-accent focus:outline-none"
              >
                <option value="all">All projects</option>
                <option value="none">No project</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {notes.length === 0 ? (
              <p className="py-8 text-center text-sm text-text-tertiary">
                No notes yet. Create one to get started.
              </p>
            ) : visibleNotes.length === 0 ? (
              <p className="py-8 text-center text-sm text-text-tertiary">
                No notes match these filters.
              </p>
            ) : (
              <>
                <NoteList
                  notes={visibleNotes}
                  activeId={activeNote?.id ?? null}
                  onSelect={handleSelectNote}
                  projectNames={projectNames}
                />
                {hasMore && visibleNotes.length > 0 && (
                  <button
                    type="button"
                    onClick={loadMore}
                    className="mt-2 w-full rounded-button py-2 text-sm text-text-secondary transition-colors hover:bg-surface-elevated hover:text-text pressable"
                  >
                    Load 100 more
                  </button>
                )}
              </>
            )}
          </div>
        </aside>

        <section
          aria-label="Note editor"
          className={`min-h-0 border-border bg-surface${showMobileEditor ? " block" : " hidden desk:block"}`}
        >
          {activeNote ? (
            <div
              key={activeNote.id}
              data-note-id={activeNote.id}
              className="motion-note-editor-enter flex h-full min-h-0 flex-col"
            >
              <div className="border-b border-border bg-surface px-4 py-3">
                <div className="mx-auto flex max-w-[var(--editor-measure)] items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMobileEditor(false)}
                    aria-label="Back to notes"
                    className="flex items-center gap-1 rounded-button text-text-tertiary hover:text-text desk:hidden pressable"
                  >
                    <ArrowLeft size={18} />
                    <span className="text-sm">Notes</span>
                  </button>
                  <input
                    type="text"
                    value={title}
                    onChange={(event) => handleTitleChange(event.target.value)}
                    placeholder="Note title"
                    aria-label="Note title"
                    className="min-w-0 flex-1 rounded-input bg-transparent font-serif text-2xl text-text placeholder:text-text-tertiary focus:outline-none"
                  />
                  <span
                    aria-live="polite"
                    className="min-w-[4rem] shrink-0 text-right text-xs text-text-tertiary"
                  >
                    {saveStatus === "error" ? (
                      <button
                        type="button"
                        onClick={() => void retryFailedSave()}
                        className="text-danger underline-offset-2 hover:underline pressable"
                      >
                        Save failed — retry
                      </button>
                    ) : saveStatus === "saving" ? (
                      "Saving…"
                    ) : saveStatus === "saved" ? (
                      "Saved"
                    ) : (
                      ""
                    )}
                  </span>
                  <IconButton
                    label="Delete note"
                    variant="danger"
                    onClick={() => setNotePendingDelete(activeNote)}
                    icon={<Trash2 size={18} />}
                  />
                  <IconButton
                    label="Close note"
                    onClick={async () => {
                      await flushPendingSave();
                      setShowMobileEditor(false);
                      setActiveNote(null);
                    }}
                    icon={<X size={18} />}
                  />
                </div>
                <div className="mx-auto mt-3 flex max-w-[var(--editor-measure)] items-center gap-4">
                  <label
                    htmlFor={projectSelectId}
                    className="flex items-center gap-2 text-xs text-text-secondary"
                  >
                    <span>Project</span>
                    <SelectInput
                      id={projectSelectId}
                      value={activeNote.project_id?.toString() ?? ""}
                      onChange={(event) =>
                        void handleProjectChange(event.target.value)
                      }
                      density="compact"
                      className="focus:border-accent focus:outline-none"
                    >
                      <option value="">No project</option>
                      {projects.map((project) => (
                        <option key={project.id} value={project.id}>
                          {project.name}
                        </option>
                      ))}
                    </SelectInput>
                  </label>
                </div>
              </div>
              <div className="mx-auto flex min-h-0 w-full flex-1 flex-col px-2 py-2 sm:px-4">
                <Suspense
                  fallback={
                    // biome-ignore lint/a11y/useSemanticElements: this is a live-region loading announcement, not a form <output>.
                    <div role="status" className="p-4 text-text-tertiary">
                      Loading editor…
                    </div>
                  }
                >
                  <NoteEditor
                    content={content}
                    onChange={handleContentChange}
                    fontSize={fontSize}
                    onFontSizeChange={handleFontSizeChange}
                  />
                </Suspense>
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center p-6">
              <EmptyState
                icon={PenLine}
                title="Start writing"
                description="Notes support Markdown, task lists, and project organization. Pick one from the list or create your first."
                actionLabel="New note"
                onAction={handleNewNote}
              />
            </div>
          )}
        </section>
      </div>
      <ConfirmDialog
        open={notePendingDelete !== null}
        busy={deleteBusy}
        title="Delete this note?"
        message="This permanently deletes the note. This cannot be undone."
        confirmLabel="Delete note permanently"
        cancelLabel="Keep note"
        onConfirm={() => void handleDeleteNote()}
        onCancel={() => {
          if (!deleteBusy) setNotePendingDelete(null);
        }}
      />
    </div>
  );
}
