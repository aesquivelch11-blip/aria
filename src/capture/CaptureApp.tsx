import { useState, useEffect, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import * as tasksRepo from "../db/repositories/tasks";
import * as notesRepo from "../db/repositories/notes";
import { cn } from "../lib/utils";
import { formatLocalDateKey } from "../lib/dateTime";
import { CheckSquare, StickyNote, Bell } from "lucide-react";

type CaptureType = "task" | "note" | "reminder";

export function CaptureApp() {
  const [input, setInput] = useState("");
  const [type, setType] = useState<CaptureType>("task");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Detect prefix from input
  useEffect(() => {
    const match = input.match(/^([tnr]):\s*(.*)$/);
    if (match) {
      const prefix = match[1];
      const rest = match[2];
      if (prefix === "t") setType("task");
      else if (prefix === "n") setType("note");
      else if (prefix === "r") setType("reminder");
      // Keep the full input including prefix for now — strip on save
    } else {
      // Default based on content? Keep last selected type
    }
  }, [input]);

  const handleSave = async () => {
    if (status === "saving") return;
    let text = input.trim();
    if (!text) { closeWindow(); return; }

    // Strip prefix if present
    const prefixMatch = text.match(/^([tnr]):\s*(.*)$/);
    if (prefixMatch) text = prefixMatch[2];
    if (!text) { closeWindow(); return; }

    setStatus("saving");
    try {
      if (type === "task") {
        const today = formatLocalDateKey();
        await tasksRepo.createTask({
          title: text, notes: "", due_date: today, due_time: null,
          project_id: null, goal_id: null, reminder_at: null,
          recurrence_rule: null, tags: "[]",
        });
      } else if (type === "note") {
        await notesRepo.createNote({ title: text, content_markdown: text });
      } else if (type === "reminder") {
        const today = formatLocalDateKey();
        await tasksRepo.createTask({
          title: text, notes: "", due_date: today, due_time: null,
          project_id: null, goal_id: null,
          reminder_at: `${today}T09:00:00`,
          recurrence_rule: null, tags: "[]",
        });
      }
      setStatus("saved");
      setTimeout(() => { void closeWindow(); }, 600);
    } catch (error) {
      console.error("Quick Capture save failed", error);
      setStatus("error");
    }
  };

  const closeWindow = async () => {
    const win = getCurrentWindow();
    await win.hide();
    setInput("");
    setStatus("idle");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); handleSave(); }
    else if (e.key === "Escape") { e.preventDefault(); closeWindow(); }
  };

  const icons = {
    task: <CheckSquare size={16} strokeWidth={1.5} className="text-accent" aria-hidden="true" />,
    note: <StickyNote size={16} strokeWidth={1.5} className="text-accent" aria-hidden="true" />,
    reminder: <Bell size={16} strokeWidth={1.5} className="text-accent" aria-hidden="true" />,
  };

  return (
    <div className="flex items-center gap-3 rounded-card border border-border bg-surface-elevated px-4 py-3 shadow-lift" style={{ height: "100%" }}>
      {icons[type]}
      <input
        ref={inputRef}
        type="text"
        value={input}
        aria-label="Quick capture"
        disabled={status === "saving"}
        onChange={(e) => {
          if (status === "error") setStatus("idle");
          setInput(e.target.value);
        }}
        onKeyDown={handleKeyDown}
        placeholder="Type t: task, n: note, r: reminder..."
        className="flex-1 bg-transparent text-sm text-text placeholder:text-text-tertiary focus:outline-none"
      />
      <span aria-live="polite" className="text-xs text-text-tertiary">
        {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "error" ? "Couldn't save. Try again." : ""}
      </span>
    </div>
  );
}
