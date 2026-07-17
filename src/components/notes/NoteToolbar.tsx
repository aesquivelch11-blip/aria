import type { Editor } from "@tiptap/react";
import { cn } from "../../lib/utils";

interface NoteToolbarProps {
  editor: Editor;
  onEditLink: () => void;
}

interface ToolbarButtonProps {
  label: string;
  text: string;
  active?: boolean;
  disabled?: boolean;
  hint?: string;
  onRun: () => void;
}

function ToolbarButton({
  label,
  text,
  active = false,
  disabled = false,
  hint,
  onRun,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={hint ? `${label} (${hint})` : label}
      aria-pressed={active || undefined}
      disabled={disabled}
      onMouseDown={(event) => {
        event.preventDefault();
        if (!disabled) onRun();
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

export function NoteToolbar({ editor, onEditLink }: NoteToolbarProps) {
  const command = (run: () => void) => run;
  const canUndo = editor.can().chain().focus().undo().run();
  const canRedo = editor.can().chain().focus().redo().run();

  return (
    <div
      role="toolbar"
      aria-label="Note formatting"
      className="flex flex-wrap items-center gap-1 border-b border-border bg-surface/95 px-3 py-2"
    >
      <ToolbarButton label="Heading 1" text="H1" active={editor.isActive("heading", { level: 1 })} onRun={command(() => editor.chain().focus().toggleHeading({ level: 1 }).run())} />
      <ToolbarButton label="Heading 2" text="H2" active={editor.isActive("heading", { level: 2 })} onRun={command(() => editor.chain().focus().toggleHeading({ level: 2 }).run())} />
      <ToolbarButton label="Heading 3" text="H3" active={editor.isActive("heading", { level: 3 })} onRun={command(() => editor.chain().focus().toggleHeading({ level: 3 }).run())} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolbarButton label="Bold" text="B" active={editor.isActive("bold")} onRun={command(() => editor.chain().focus().toggleBold().run())} />
      <ToolbarButton label="Italic" text="I" active={editor.isActive("italic")} onRun={command(() => editor.chain().focus().toggleItalic().run())} />
      <ToolbarButton label="Strikethrough" text="S" active={editor.isActive("strike")} onRun={command(() => editor.chain().focus().toggleStrike().run())} />
      <ToolbarButton label="Inline code" text="Code" active={editor.isActive("code")} onRun={command(() => editor.chain().focus().toggleCode().run())} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolbarButton label="Bullet list" text="• List" active={editor.isActive("bulletList")} onRun={command(() => editor.chain().focus().toggleBulletList().run())} />
      <ToolbarButton label="Numbered list" text="1. List" active={editor.isActive("orderedList")} onRun={command(() => editor.chain().focus().toggleOrderedList().run())} />
      <ToolbarButton label="Task list" text="Tasks" active={editor.isActive("taskList")} onRun={command(() => editor.chain().focus().toggleTaskList().run())} />
      <ToolbarButton label="Quote" text="Quote" active={editor.isActive("blockquote")} onRun={command(() => editor.chain().focus().toggleBlockquote().run())} />
      <ToolbarButton label="Code block" text="Block code" active={editor.isActive("codeBlock")} onRun={command(() => editor.chain().focus().toggleCodeBlock().run())} />
      <ToolbarButton label="Divider" text="Rule" onRun={command(() => editor.chain().focus().setHorizontalRule().run())} />
      <ToolbarButton label="Edit link" text="Link" active={editor.isActive("link")} onRun={onEditLink} />
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
      <ToolbarButton label="Undo" text="Undo" disabled={!canUndo} onRun={command(() => editor.chain().focus().undo().run())} />
      <ToolbarButton label="Redo" text="Redo" disabled={!canRedo} onRun={command(() => editor.chain().focus().redo().run())} />
    </div>
  );
}
