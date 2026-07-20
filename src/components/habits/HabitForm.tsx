import { useEffect, useId, useRef, useState } from "react";
import { DialogBackdrop, DialogSurface } from "../ui/DialogSurface";
import { InputField, TextInput, TextArea } from "../ui/InputField";
import { Button } from "../ui/Button";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import type { Habit, HabitScheduleType } from "../../db/types";

export interface HabitDraft {
  title: string;
  description: string;
  schedule_type: HabitScheduleType;
  schedule_config: string;
}

interface HabitFormProps {
  initial?: Habit | null;
  onSave: (draft: HabitDraft) => void;
  onClose: () => void;
}

const WEEKDAYS = [
  { v: 0, label: "Sun" },
  { v: 1, label: "Mon" },
  { v: 2, label: "Tue" },
  { v: 3, label: "Wed" },
  { v: 4, label: "Thu" },
  { v: 5, label: "Fri" },
  { v: 6, label: "Sat" },
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function HabitForm({ initial, onSave, onClose }: HabitFormProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [scheduleType, setScheduleType] =
    useState<HabitScheduleType>(initial?.schedule_type ?? "fixed");

  const parsedConfig = initial ? JSON.parse(initial.schedule_config) : null;
  const [days, setDays] = useState<number[]>(
    initial?.schedule_type === "fixed" ? (parsedConfig?.days ?? []) : [1, 3, 5],
  );
  const [freqEvery, setFreqEvery] = useState(
    initial?.schedule_type === "frequency" ? (parsedConfig?.every ?? 2) : 2,
  );

  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty: title.length > 0,
    onDiscard: onClose,
  });

  useEffect(() => {
    prevFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    rafRef.current = requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });

    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        const focusable =
          dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    dialog.addEventListener("keydown", handleKeyDown);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      dialog.removeEventListener("keydown", handleKeyDown);
      const prev = prevFocusRef.current;
      if (prev && document.contains(prev)) {
        prev.focus();
      }
    };
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const schedule_config =
      scheduleType === "fixed"
        ? JSON.stringify({ days })
        : JSON.stringify({ per: "days", count: 1, every: freqEvery });
    onSave({
      title: title.trim(),
      description: description.trim(),
      schedule_type: scheduleType,
      schedule_config,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <DialogBackdrop onMouseDown={requestDiscard} />
      <DialogSurface
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="bg-surface p-6 w-full max-w-md"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="mb-2 text-lg font-semibold text-text">
          {initial ? "Edit habit" : "New habit"}
        </h2>
        <form onSubmit={submit} className="space-y-4">
          <InputField id="habit-title" label="Title">
            <TextInput
              id="habit-title"
              ref={titleInputRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              surface="elevated"
            />
          </InputField>
          <InputField id="habit-description" label="Description (optional)">
            <TextArea
              id="habit-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              surface="elevated"
            />
          </InputField>
          <div>
            <span className="text-sm text-tertiary">Schedule</span>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                aria-pressed={scheduleType === "fixed"}
                onClick={() => setScheduleType("fixed")}
                className={`pressable rounded-sm border px-3 py-1 text-sm transition-colors duration-180 ${
                  scheduleType === "fixed"
                    ? "border-accent bg-surface-elevated text-text"
                    : "border-border text-text-secondary hover:bg-surface-elevated"
                }`}
              >
                Fixed days
              </button>
              <button
                type="button"
                aria-pressed={scheduleType === "frequency"}
                onClick={() => setScheduleType("frequency")}
                className={`pressable rounded-sm border px-3 py-1 text-sm transition-colors duration-180 ${
                  scheduleType === "frequency"
                    ? "border-accent bg-surface-elevated text-text"
                    : "border-border text-text-secondary hover:bg-surface-elevated"
                }`}
              >
                Every N days
              </button>
            </div>
            {scheduleType === "fixed" ? (
              <div className="mt-2 flex gap-1">
                {WEEKDAYS.map((d) => (
                  <button
                    key={d.v}
                    type="button"
                    aria-pressed={days.includes(d.v)}
                    onClick={() =>
                      setDays((prev) =>
                        prev.includes(d.v)
                          ? prev.filter((x) => x !== d.v)
                          : [...prev, d.v].sort(),
                      )
                    }
                    className={`pressable rounded-sm border px-2 py-1 text-xs transition-colors duration-180 ${
                      days.includes(d.v)
                        ? "border-accent bg-surface-elevated text-text"
                        : "border-border text-text-secondary hover:bg-surface-elevated"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span className="text-text-secondary">Every</span>
                <TextInput
                  type="number"
                  min={1}
                  max={30}
                  value={String(freqEvery)}
                  onChange={(e) => setFreqEvery(Number(e.target.value))}
                  surface="elevated"
                  density="compact"
                  className="w-16"
                />
                <span className="text-text-secondary">days</span>
              </div>
            )}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={requestDiscard}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={title.trim().length === 0}
            >
              Save
            </Button>
          </div>
        </form>
        {discardDialog}
      </DialogSurface>
    </div>
  );
}
