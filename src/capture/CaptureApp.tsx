import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Bell, CheckSquare, StickyNote } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatLocalDateKey } from "../lib/dateTime";
import {
  classifyOperationError,
  recordOperation,
  type OperationRecord,
} from "../lib/operationLog";
import { cn } from "../lib/utils";

type CaptureType = "task" | "note" | "reminder";

function bucketDuration(ms: number): OperationRecord["durationBucketMs"] {
  if (ms <= 0) return 0;
  if (ms <= 10) return 10;
  if (ms <= 50) return 50;
  if (ms <= 100) return 100;
  if (ms <= 500) return 500;
  if (ms <= 1000) return 1000;
  return 5000;
}

export function CaptureApp() {
  const [input, setInput] = useState("");
  const [type, setType] = useState<CaptureType>("task");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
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
    if (!text) {
      closeWindow();
      return;
    }

    // Strip prefix if present
    const prefixMatch = text.match(/^([tnr]):\s*(.*)$/);
    if (prefixMatch) text = prefixMatch[2];
    if (!text) {
      closeWindow();
      return;
    }

    setStatus("saving");
    const startedAt = performance.now();
    try {
      await invoke<void>("capture_save", {
        request: { kind: type, title: text, localDate: formatLocalDateKey() },
      });
      setStatus("saved");
      void recordOperation({
        at: new Date().toISOString(),
        operation: "capture-save",
        outcome: "ok",
        code: "UNKNOWN",
        durationBucketMs: bucketDuration(performance.now() - startedAt),
      });
      setTimeout(() => {
        void closeWindow();
      }, 600);
    } catch (error) {
      console.error("Quick Capture save failed", error);
      void recordOperation({
        at: new Date().toISOString(),
        operation: "capture-save",
        outcome: "error",
        code: classifyOperationError(error),
        durationBucketMs: bucketDuration(performance.now() - startedAt),
      });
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
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeWindow();
    }
  };

  const icons = {
    task: (
      <CheckSquare
        size={16}
        strokeWidth={1.5}
        className="text-accent"
        aria-hidden="true"
      />
    ),
    note: (
      <StickyNote
        size={16}
        strokeWidth={1.5}
        className="text-accent"
        aria-hidden="true"
      />
    ),
    reminder: (
      <Bell
        size={16}
        strokeWidth={1.5}
        className="text-accent"
        aria-hidden="true"
      />
    ),
  };

  return (
    <div
      className="flex items-center gap-3 rounded-card border border-border bg-surface-elevated px-4 py-3 shadow-lift"
      style={{ height: "100%" }}
    >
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
        {status === "saving"
          ? "Saving…"
          : status === "saved"
            ? "Saved"
            : status === "error"
              ? "Couldn't save. Try again."
              : ""}
      </span>
    </div>
  );
}
