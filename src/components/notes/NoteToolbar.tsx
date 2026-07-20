import type { Editor } from "@tiptap/react";
import { useRef } from "react";
import { cn } from "../../lib/utils";

interface NoteToolbarProps {
  editor: Editor;
  onEditLink: () => void;
  fontSize?: string;
  onFontSizeChange?: (value: string) => void;
}

interface ToolbarButtonProps {
  label: string;
  text: string;
  active?: boolean;
  disabled?: boolean;
  hint?: string;
  tabIndex?: number;
  onRun: () => void;
}

function ToolbarButton({
  label,
  text,
  active = false,
  disabled = false,
  hint,
  tabIndex = -1,
  onRun,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={hint ? `${label} (${hint})` : label}
      aria-pressed={active || undefined}
      disabled={disabled}
      tabIndex={tabIndex}
      onMouseDown={(event) => {
        event.preventDefault();
        if (!disabled) onRun();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (!disabled) onRun();
        }
      }}
      className={cn(
        "h-8 min-w-8 rounded-button px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 pressable",
        active
          ? "bg-accent text-accent-foreground"
          : "text-text-secondary hover:bg-surface-elevated hover:text-text",
      )}
    >
      {text}
    </button>
  );
}

export function NoteToolbar({
  editor,
  onEditLink,
  fontSize,
  onFontSizeChange,
}: NoteToolbarProps) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const canUndo = editor.can().chain().focus().undo().run();
  const canRedo = editor.can().chain().focus().redo().run();

  // ARIA toolbar roving tabindex: one tab stop into the toolbar, then
  // Arrow/Home/End move focus among the enabled buttons.
  // ponytail: fixed first tab stop (Heading 1); track last-focused only if triage speed ever demands it.
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(
      toolbarRef.current?.querySelectorAll<HTMLButtonElement>(
        "button:not([disabled])",
      ) ?? [],
    );
    if (buttons.length === 0) return;
    event.preventDefault();
    const current = buttons.indexOf(
      document.activeElement as HTMLButtonElement,
    );
    let next: number;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else if (event.key === "ArrowRight")
      next = current < 0 ? 0 : (current + 1) % buttons.length;
    else next = current <= 0 ? buttons.length - 1 : current - 1;
    buttons[next].focus();
  };

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="Note formatting"
      onKeyDown={handleKeyDown}
      className="flex flex-wrap items-center gap-1 border-b border-border bg-surface-overlay px-3 py-2"
    >
      <div className="flex items-center gap-1">
        <ToolbarButton
          label="Heading 1"
          text="H1"
          hint="Ctrl+Alt+1"
          tabIndex={0}
          active={editor.isActive("heading", { level: 1 })}
          onRun={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        />
        <ToolbarButton
          label="Heading 2"
          text="H2"
          hint="Ctrl+Alt+2"
          active={editor.isActive("heading", { level: 2 })}
          onRun={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        />
        <ToolbarButton
          label="Heading 3"
          text="H3"
          hint="Ctrl+Alt+3"
          active={editor.isActive("heading", { level: 3 })}
          onRun={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        />
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <div className="flex items-center gap-1">
        <ToolbarButton
          label="Bold"
          text="B"
          hint="Ctrl+B"
          active={editor.isActive("bold")}
          onRun={() => editor.chain().focus().toggleBold().run()}
        />
        <ToolbarButton
          label="Italic"
          text="I"
          hint="Ctrl+I"
          active={editor.isActive("italic")}
          onRun={() => editor.chain().focus().toggleItalic().run()}
        />
        <ToolbarButton
          label="Strikethrough"
          text="S"
          active={editor.isActive("strike")}
          onRun={() => editor.chain().focus().toggleStrike().run()}
        />
        <ToolbarButton
          label="Inline code"
          text="Code"
          active={editor.isActive("code")}
          onRun={() => editor.chain().focus().toggleCode().run()}
        />
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <div className="flex items-center gap-1">
        <ToolbarButton
          label="Bullet list"
          text="• List"
          active={editor.isActive("bulletList")}
          onRun={() => editor.chain().focus().toggleBulletList().run()}
        />
        <ToolbarButton
          label="Numbered list"
          text="1. List"
          active={editor.isActive("orderedList")}
          onRun={() => editor.chain().focus().toggleOrderedList().run()}
        />
        <ToolbarButton
          label="Task list"
          text="Tasks"
          active={editor.isActive("taskList")}
          onRun={() => editor.chain().focus().toggleTaskList().run()}
        />
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <div className="flex items-center gap-1">
        <ToolbarButton
          label="Quote"
          text="Quote"
          active={editor.isActive("blockquote")}
          onRun={() => editor.chain().focus().toggleBlockquote().run()}
        />
        <ToolbarButton
          label="Code block"
          text="Block"
          active={editor.isActive("codeBlock")}
          onRun={() => editor.chain().focus().toggleCodeBlock().run()}
        />
        <ToolbarButton
          label="Horizontal rule"
          text="Rule"
          onRun={() => editor.chain().focus().setHorizontalRule().run()}
        />
        <ToolbarButton
          label="Edit link"
          text="Link"
          active={editor.isActive("link")}
          onRun={onEditLink}
        />
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <div className="flex items-center gap-1">
        <ToolbarButton
          label="Undo"
          text="Undo"
          hint="Ctrl+Z"
          disabled={!canUndo}
          onRun={() => editor.chain().focus().undo().run()}
        />
        <ToolbarButton
          label="Redo"
          text="Redo"
          hint="Ctrl+Shift+Z"
          disabled={!canRedo}
          onRun={() => editor.chain().focus().redo().run()}
        />
      </div>
      {onFontSizeChange && (
        <>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <label className="flex items-center gap-1 text-xs text-text-secondary">
            <span className="sr-only">Font size</span>
            <select
              aria-label="Font size"
              value={fontSize}
              onChange={(event) => onFontSizeChange(event.target.value)}
              className="h-8 rounded-button border border-border bg-surface px-2 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-elevated hover:text-text focus:border-accent focus:outline-none"
            >
              <option value="14px">Small</option>
              <option value="16px">Default</option>
              <option value="18px">Large</option>
              <option value="20px">Extra large</option>
            </select>
          </label>
        </>
      )}
    </div>
  );
}
