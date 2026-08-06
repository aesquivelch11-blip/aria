import { ChevronDown, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  DatabaseView,
  DatabaseViewType,
} from "../../db/types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { IconButton } from "../ui/IconButton";
import { InlineForm } from "../ui/InlineForm";
import { InputField, SelectInput, TextInput } from "../ui/InputField";

interface DatabaseViewTabsProps {
  views: DatabaseView[];
  activeViewId: number | null;
  onSelect: (viewId: number) => void;
  onCreate: (name: string, type: DatabaseViewType) => Promise<void>;
  onRename: (view: DatabaseView) => void;
  onDuplicate: (viewId: number) => Promise<void>;
  onDelete: (view: DatabaseView) => Promise<void>;
  onSetDefault: (viewId: number) => Promise<void>;
  onChangeType: (view: DatabaseView) => Promise<void>;
}

export function DatabaseViewTabs({
  views,
  activeViewId,
  onSelect,
  onCreate,
  onRename,
  onDuplicate,
  onDelete,
  onSetDefault,
  onChangeType,
}: DatabaseViewTabsProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<DatabaseViewType>("table");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DatabaseView | null>(null);
  const tabRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  // Close view menu on outside click or Escape
  useEffect(() => {
    if (menuOpenId === null) return;
    function handleClick(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-view-menu]")) setMenuOpenId(null);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpenId(null);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpenId]);

  function selectRelativeView(
    currentId: number,
    direction: -1 | 1 | "first" | "last",
  ) {
    const index = views.findIndex((view) => view.id === currentId);
    if (index === -1 || views.length === 0) return;
    const nextIndex =
      direction === "first" ? 0 :
      direction === "last" ? views.length - 1 :
      (index + direction + views.length) % views.length;
    const nextView = views[nextIndex];
    onSelect(nextView.id);
    tabRefs.current.get(nextView.id)?.focus();
  }

  async function handleCreate() {
    if (!name.trim() || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      await onCreate(name.trim(), type);
      setShowCreate(false);
      setName("");
      setType("table");
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Failed to create view",
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div
          role="tablist"
          aria-label="Database views"
          className="flex items-center gap-1 overflow-x-auto pb-1"
        >
          {views.map((view) => {
            const isActive = view.id === activeViewId;
            return (
              <div
                key={view.id}
                data-view-menu
                className="relative flex shrink-0 items-center"
              >
                {view.is_default === 1 && (
                  <span
                    role="img"
                    aria-label="Default view"
                    title="Default view"
                    className="absolute -top-0.5 right-0 h-1.5 w-1.5 rounded-full bg-accent"
                  />
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelect(view.id)}
                  ref={(element) => {
                    if (element) tabRefs.current.set(view.id, element);
                    else tabRefs.current.delete(view.id);
                  }}
                  tabIndex={isActive ? 0 : -1}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowRight") {
                      event.preventDefault();
                      selectRelativeView(view.id, 1);
                    }
                    if (event.key === "ArrowLeft") {
                      event.preventDefault();
                      selectRelativeView(view.id, -1);
                    }
                    if (event.key === "Home") {
                      event.preventDefault();
                      selectRelativeView(view.id, "first");
                    }
                    if (event.key === "End") {
                      event.preventDefault();
                      selectRelativeView(view.id, "last");
                    }
                  }}
                  className={cn(
                    "border-b-2 px-2 py-2 text-sm font-medium transition-colors duration-[var(--motion-duration-base)]",
                    isActive
                      ? "border-accent text-text"
                      : "border-transparent text-text-tertiary hover:border-border hover:text-text",
                  )}
                >
                  {view.name}
                </button>
                <IconButton
                  label={`View menu: ${view.name}`}
                  icon={
                    <ChevronDown
                      size={12}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  }
                  size="sm"
                  variant="ghost"
                  className="h-6 w-6"
                  aria-expanded={menuOpenId === view.id}
                  aria-haspopup="menu"
                  onClick={() =>
                    setMenuOpenId(menuOpenId === view.id ? null : view.id)
                  }
                />
                {menuOpenId === view.id && (
                  <div
                    role="menu"
                    className="absolute left-0 top-full z-30 mt-1 min-w-[160px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                      onClick={() => {
                        setMenuOpenId(null);
                        onRename(view);
                      }}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                      onClick={() => {
                        setMenuOpenId(null);
                        void onDuplicate(view.id);
                      }}
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                      onClick={() => {
                        setMenuOpenId(null);
                        void onSetDefault(view.id);
                      }}
                    >
                      Set as default
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="w-full px-3 py-1.5 text-left text-sm text-text hover:bg-surface"
                      onClick={() => {
                        setMenuOpenId(null);
                        void onChangeType(view);
                      }}
                    >
                      {view.view_type === "board" ? "Change to table" : "Change to board"}
                    </button>
                    {view.is_system !== 1 && (
                      <>
                        <div className="my-1 border-t border-border" />
                        <button
                          type="button"
                          role="menuitem"
                          className="w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface"
                          onClick={() => {
                            setMenuOpenId(null);
                            setDeleteTarget(view);
                          }}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <Button
          variant="ghost"
          className="shrink-0"
          onClick={() => setShowCreate(!showCreate)}
        >
          <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
          New view
        </Button>
      </div>

      {showCreate && (
        <InlineForm
          title="New view"
          onClose={() => setShowCreate(false)}
          closeLabel="Cancel new view"
          headerAction={
            <Button
              onClick={() => void handleCreate()}
              disabled={!name.trim() || creating}
            >
              Create view
            </Button>
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreate();
            }}
            className="space-y-4"
          >
            <InputField id="view-name" label="View name">
              <TextInput
                id="view-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="View name"
                autoFocus
              />
            </InputField>
            <InputField id="view-layout" label="Layout">
              <SelectInput
                id="view-layout"
                value={type}
                onChange={(e) => setType(e.target.value as DatabaseViewType)}
              >
                <option value="table">Table</option>
                <option value="board">Board</option>
              </SelectInput>
            </InputField>
            {createError && (
              <p role="alert" className="text-sm text-danger">
                {createError}
              </p>
            )}
          </form>
        </InlineForm>
      )}

      {deleteTarget && (
        <ConfirmDialog
          open={true}
          title="Delete view"
          message={`Delete "${deleteTarget.name}"? This can't be undone.`}
          confirmLabel="Delete"
          onConfirm={() => {
            void onDelete(deleteTarget);
            setDeleteTarget(null);
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
