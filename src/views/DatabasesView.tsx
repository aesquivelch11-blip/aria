import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Database, MoreHorizontal, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  createDatabase,
  deleteDatabase,
  duplicateDatabase,
  getAllDatabases,
  getDatabaseIdForRow,
  reorderDatabases,
  updateDatabase,
} from "../db/repositories/databases";
import type { Database as DatabaseType } from "../db/types";
import { DatabaseForm } from "../components/databases/DatabaseForm";
import { getIconComponent } from "../components/databases/IconPicker";
import { DatabaseWorkspace } from "../components/databases/DatabaseWorkspace";
import { PageContainer } from "../components/layout/PageContainer";
import { PageHeader } from "../components/layout/PageContainer";
import { Button } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { IconButton } from "../components/ui/IconButton";
import { InteractiveCard } from "../components/ui/InteractiveCard";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import { cn } from "../lib/utils";

type DatabaseListItem = DatabaseType & {
  row_count: number;
  column_count: number;
};

function relativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  // ponytail: guard against invalid or future dates
  if (Number.isNaN(diffDays) || diffDays < 0) {
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  }
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function SortableDatabaseCard({
  db,
  menuOpen,
  onToggleMenu,
  onOpen,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  db: DatabaseListItem;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onOpen: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useSortable({ id: db.id });
  const Icon = getIconComponent(db.icon);
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-dragging={isDragging || undefined}
      data-testid={`sortable-database-${db.id}`}
      className={cn("relative", isDragging && "z-10 opacity-80")}
      {...attributes}
      // dnd-kit's draggable attributes default to role="button"; the card's
      // own button must stay the single button in the accessibility tree.
      role={undefined}
      tabIndex={undefined}
      {...listeners}
    >
      <InteractiveCard
        className="flex min-h-28 w-full items-center gap-4 rounded-card border-border px-5 py-4"
        onClick={onOpen}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-button bg-accent-surface-selected">
          <Icon
            size={20}
            strokeWidth={1.5}
            className="text-accent"
            aria-hidden="true"
          />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-text">
            {db.name}
          </h3>
          <p className="mt-1 text-sm text-text-secondary">
            {db.row_count}{" "}
            {db.row_count === 1 ? "record" : "records"} ·{" "}
            {db.column_count}{" "}
            {db.column_count === 1 ? "property" : "properties"}
          </p>
        </div>
        <time
          className="shrink-0 text-xs text-text-tertiary"
          dateTime={db.updated_at}
        >
          Updated {relativeTime(db.updated_at)}
        </time>
      </InteractiveCard>
      <div className="absolute right-2 top-2">
        <IconButton
          label={`Actions for ${db.name}`}
          icon={
            <MoreHorizontal
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
            />
          }
          size="sm"
          variant="ghost"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMenu();
          }}
        />
        {menuOpen && (
          <div role="menu" data-menu className="absolute right-0 top-full z-20 mt-1 min-w-[160px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift">
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
              onClick={onEdit}
            >
              Edit
            </button>
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
              onClick={onDuplicate}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface"
              onClick={onDelete}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface DatabasesViewProps {
  initialDatabaseId?: number | null;
  onInitialDatabaseHandled?: () => void;
  initialRowId?: number | null;
  onInitialRowHandled?: () => void;
}

export function DatabasesView({
  initialDatabaseId,
  onInitialDatabaseHandled,
  initialRowId,
  onInitialRowHandled,
}: DatabasesViewProps) {
  const [databases, setDatabases] = useState<DatabaseListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editingDb, setEditingDb] = useState<DatabaseListItem | null>(null);
  const [deletingDb, setDeletingDb] = useState<DatabaseListItem | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);
  const [selectedDatabaseId, setSelectedDatabaseId] = useState<number | null>(null);
  const [rowLinkError, setRowLinkError] = useState(false);
  const [busy, setBusy] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const loadDatabases = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const list = await getAllDatabases();
      setDatabases(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load databases");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDatabases();
  }, [loadDatabases]);

  useEffect(() => {
    if (initialDatabaseId != null) {
      setSelectedDatabaseId(initialDatabaseId);
      onInitialDatabaseHandled?.();
    }
  }, [initialDatabaseId, onInitialDatabaseHandled]);

  // Deep link to a database row: resolve its owning database first
  useEffect(() => {
    if (initialRowId == null) return;
    let cancelled = false;
    void (async () => {
      const databaseId = await getDatabaseIdForRow(initialRowId);
      if (cancelled) return;
      if (databaseId != null) {
        setSelectedDatabaseId(databaseId);
      } else {
        setRowLinkError(true);
      }
      onInitialRowHandled?.();
    })();
    return () => {
      cancelled = true;
    };
  }, [initialRowId, onInitialRowHandled]);

  async function handleCreate(name: string, icon: string) {
    try {
      await createDatabase({ name, icon });
      setShowCreate(false);
      await loadDatabases();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create database");
      setShowCreate(false);
    }
  }

  async function handleEdit(name: string, icon: string) {
    if (!editingDb) return;
    try {
      setBusy(true);
      await updateDatabase(editingDb.id, { name, icon });
      setEditingDb(null);
      await loadDatabases();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update database");
      setEditingDb(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deletingDb) return;
    try {
      setBusy(true);
      await deleteDatabase(deletingDb.id);
      setDeletingDb(null);
      await loadDatabases();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete database");
      setDeletingDb(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleDuplicate(id: number) {
    setMenuOpenId(null);
    try {
      await duplicateDatabase(id);
      await loadDatabases();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to duplicate database");
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = databases.findIndex((db) => db.id === active.id);
    const newIndex = databases.findIndex((db) => db.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const orderedIds = arrayMove(databases, oldIndex, newIndex).map(
      (db) => db.id,
    );
    void handleReorderDatabases(orderedIds);
  }

  async function handleReorderDatabases(orderedIds: number[]) {
    try {
      await reorderDatabases(orderedIds);
      await loadDatabases();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reorder databases",
      );
    }
  }

  // Close context menu on outside click
  useEffect(() => {
    if (menuOpenId === null) return;
    function handleClick(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-menu]")) setMenuOpenId(null);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpenId(null);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpenId]);

  if (selectedDatabaseId !== null) {
    return (
      <PageContainer width="wide">
        <DatabaseWorkspace
          databaseId={selectedDatabaseId}
          onBack={() => setSelectedDatabaseId(null)}
          initialRowId={initialRowId}
          onInitialRowHandled={onInitialRowHandled}
        />
      </PageContainer>
    );
  }

  if (rowLinkError) {
    return (
      <PageContainer width="roomy">
        <PageHeader title="Databases" />
        <div role="alert" className="text-sm text-danger">
          This row is no longer available.
        </div>
      </PageContainer>
    );
  }

  if (loading) {
    return (
      <PageContainer width="roomy">
        <PageHeader title="Databases" />
        <div className="grid grid-cols-1 gap-3 desk:grid-cols-2">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="motion-skeleton h-32 rounded-lg bg-surface-elevated"
            />
          ))}
        </div>
      </PageContainer>
    );
  }

  if (error) {
    return (
      <PageContainer width="roomy">
        <PageHeader title="Databases" />
        <LoadErrorNotice message={error} onRetry={loadDatabases} />
      </PageContainer>
    );
  }

  return (
    <PageContainer width="roomy">
      <PageHeader
        title="Databases"
        action={
          !showCreate && !editingDb ? (
            <Button onClick={() => setShowCreate(true)}>
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              New database
            </Button>
          ) : undefined
        }
      />

      {showCreate && (
        <DatabaseForm
          onSubmit={handleCreate}
          onCancel={() => setShowCreate(false)}
          submitLabel="Create"
        />
      )}

      {editingDb && (
        <DatabaseForm
          initial={{ name: editingDb.name, icon: editingDb.icon }}
          onSubmit={handleEdit}
          onCancel={() => setEditingDb(null)}
          submitLabel="Save"
        />
      )}

      {databases.length === 0 && !showCreate ? (
        <EmptyState
          icon={Database}
          title="No databases yet"
          description="Create your first database to start tracking anything"
          actionLabel="Create database"
          onAction={() => setShowCreate(true)}
        />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={() => setMenuOpenId(null)}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={databases.map((db) => db.id)}
            strategy={rectSortingStrategy}
          >
            <div className="grid grid-cols-1 gap-3 desk:grid-cols-2">
              {databases.map((db) => (
                <SortableDatabaseCard
                  key={db.id}
                  db={db}
                  menuOpen={menuOpenId === db.id}
                  onToggleMenu={() =>
                    setMenuOpenId(menuOpenId === db.id ? null : db.id)
                  }
                  onOpen={() => setSelectedDatabaseId(db.id)}
                  onEdit={() => {
                    setMenuOpenId(null);
                    setEditingDb(db);
                  }}
                  onDuplicate={() => void handleDuplicate(db.id)}
                  onDelete={() => {
                    setMenuOpenId(null);
                    setDeletingDb(db);
                  }}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {deletingDb && (
        <ConfirmDialog
          open={true}
          title="Delete database"
          message={`Delete ${deletingDb.name} and all its rows? This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={handleDelete}
          onCancel={() => setDeletingDb(null)}
          busy={busy}
        />
      )}
    </PageContainer>
  );
}
