import { ChevronDown, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  DatabaseView,
  DatabaseViewType,
} from "../../db/types";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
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
}: DatabaseViewTabsProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<DatabaseViewType>("table");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);

  // Close view menu on outside click
  useEffect(() => {
    if (menuOpenId === null) return;
    function handleClick(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-view-menu]")) setMenuOpenId(null);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpenId]);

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
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelect(view.id)}
                className={cn(
                  "rounded-full px-3 py-1 text-sm font-medium transition-colors duration-[var(--motion-duration-base)]",
                  isActive
                    ? "bg-accent text-accent-foreground"
                    : "text-text-tertiary hover:bg-surface-elevated hover:text-text",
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
                onClick={() =>
                  setMenuOpenId(menuOpenId === view.id ? null : view.id)
                }
              />
              {menuOpenId === view.id && (
                <div className="absolute left-0 top-full z-30 mt-1 min-w-[160px] rounded-card border border-border bg-surface-elevated py-1 shadow-lift">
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
                  {view.is_system !== 1 && (
                    <>
                      <div className="my-1 border-t border-border" />
                      <button
                        type="button"
                        role="menuitem"
                        className="w-full px-3 py-1.5 text-left text-sm text-danger hover:bg-surface"
                        onClick={() => {
                          setMenuOpenId(null);
                          void onDelete(view);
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
    </div>
  );
}
