import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import { useEffect, useRef, useState } from "react";
import { NoteToolbar } from "./NoteToolbar";
import {
  htmlToMarkdown,
  markdownToHtml,
  sanitizePastedHtml,
} from "../../lib/markdown";

interface NoteEditorProps {
  content: string; // markdown
  onChange: (markdown: string) => void;
  editable?: boolean;
}

export function NoteEditor({ content, onChange, editable = true }: NoteEditorProps) {
  const skipNextUpdate = useRef(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Link.configure({ openOnClick: false }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: "Start writing your thoughts..." }),
    ],
    content: markdownToHtml(content),
    editable,
    onUpdate: ({ editor }) => {
      if (skipNextUpdate.current) { skipNextUpdate.current = false; return; }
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
        skipNextUpdate.current = true;
        editor.commands.setContent(markdownToHtml(content));
      }
    }
  }, [content, editor]);

  if (!editor) return <div className="p-4 text-text-tertiary">Loading editor...</div>;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-surface-elevated">
      {editable && (
        <div className="sticky top-0 z-10">
          <NoteToolbar
            editor={editor}
            onEditLink={() => {
              setLinkUrl((editor.getAttributes("link").href as string | undefined) ?? "");
              setLinkOpen((current) => !current);
            }}
          />
          {linkOpen && (
            <div className="motion-inline-form-enter absolute left-3 top-full z-20 mt-1 flex items-center gap-2 rounded-button border border-border bg-surface-elevated p-2 shadow-sm">
              <input
                autoFocus
                type="url"
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    const url = linkUrl.trim();
                    if (url) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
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
                onClick={() => {
                  const url = linkUrl.trim();
                  if (url) editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
                  setLinkOpen(false);
                  setLinkUrl("");
                }}
                className="rounded-button bg-accent px-2 py-1 text-xs text-accent-foreground hover:bg-accent-hover"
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
                className="rounded-button px-2 py-1 text-xs text-text-secondary hover:text-text"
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
