import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useState } from "react";
import {
  htmlToMarkdown,
  isAllowedNoteUrl,
  markdownToHtml,
  sanitizePastedHtml,
} from "../../lib/markdown";
import { NoteToolbar } from "./NoteToolbar";

interface NoteEditorProps {
  content: string; // markdown
  onChange: (markdown: string) => void;
  editable?: boolean;
  fontSize?: string;
  onFontSizeChange?: (value: string) => void;
}

export function NoteEditor({
  content,
  onChange,
  editable = true,
  fontSize,
  onFontSizeChange,
}: NoteEditorProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: false,
      }),
      Link.configure({ openOnClick: false, isAllowedUri: isAllowedNoteUrl }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: "Start writing your thoughts..." }),
    ],
    content: markdownToHtml(content),
    editable,
    onUpdate: ({ editor }) => {
      const html = editor.getHTML();
      const md = htmlToMarkdown(html);
      onChange(md);
    },
    editorProps: {
      attributes: {
        class: "note-prose focus:outline-none",
        "aria-label": "Note content",
      },
      transformPastedHTML: sanitizePastedHtml,
    },
  });

  // When content prop changes externally (e.g., switching notes), update editor
  useEffect(() => {
    if (editor && content !== undefined) {
      const currentMd = htmlToMarkdown(editor.getHTML());
      if (content !== currentMd) {
        // ponytail: {emitUpdate:false} skips the onUpdate→onChange loop during external content sync
        editor.commands.setContent(markdownToHtml(content), {
          emitUpdate: false,
        });
      }
    }
  }, [content, editor]);

  if (!editor)
    return <div className="p-4 text-text-tertiary">Loading editor...</div>;

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-surface-elevated"
      style={{ "--note-font-size": fontSize } as React.CSSProperties}
    >
      {editable && (
        <div className="sticky top-0 z-10">
          <NoteToolbar
            editor={editor}
            fontSize={fontSize}
            onFontSizeChange={onFontSizeChange}
            onEditLink={() => {
              setLinkUrl(
                (editor.getAttributes("link").href as string | undefined) ?? "",
              );
              setLinkOpen((current) => !current);
            }}
          />
          {linkOpen && (
            <div className="motion-inline-form-enter flex items-center gap-2 border-b border-border bg-surface-elevated px-3 py-2">
              <input
                type="url"
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    const url = linkUrl.trim();
                    if (isAllowedNoteUrl(url))
                      editor
                        .chain()
                        .focus()
                        .extendMarkRange("link")
                        .setLink({ href: url })
                        .run();
                    setLinkOpen(false);
                    setLinkUrl("");
                  }
                  if (event.key === "Escape") {
                    setLinkOpen(false);
                    setLinkUrl("");
                    editor.commands.focus();
                  }
                }}
                placeholder="https://…"
                aria-label="Link URL"
                className="w-56 rounded-input border border-border bg-surface px-2 py-1 text-xs text-text placeholder:text-text-tertiary focus:border-accent focus:outline-none"
              />
              <button
                type="button"
                disabled={!linkUrl.trim()}
                onClick={() => {
                  const url = linkUrl.trim();
                  if (isAllowedNoteUrl(url))
                    editor
                      .chain()
                      .focus()
                      .extendMarkRange("link")
                      .setLink({ href: url })
                      .run();
                  setLinkOpen(false);
                  setLinkUrl("");
                }}
                className="rounded-button bg-accent px-2 py-1 text-xs text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40 pressable"
              >
                Set
              </button>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().unsetLink().run();
                  setLinkOpen(false);
                  setLinkUrl("");
                }}
                className="rounded-button px-2 py-1 text-xs text-text-secondary transition-colors hover:text-text pressable"
              >
                Remove
              </button>
            </div>
          )}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
