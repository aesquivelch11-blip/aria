import { useEffect, useId, useRef, useState } from "react";
import { DialogBackdrop, DialogSurface } from "../ui/DialogSurface";
import { InputField, TextInput, TextArea } from "../ui/InputField";
import { Button } from "../ui/Button";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import type { Habit, HabitScheduleType } from "../../db/types";
import { parseHabitSchedule } from "../../lib/habitChains";

export interface HabitDraft {
  title: string;
  description: string;
  schedule_type: HabitScheduleType;
  schedule_config: string;
}

interface HabitFormProps {
  initial?: Habit | null;
  onSave: (draft: HabitDraft) => Promise<void>;
  onClose: () => void;
}

const WEEKDAYS = [
  { v: 0, label: "Sun", ariaLabel: "Sunday" },
  { v: 1, label: "Mon", ariaLabel: "Monday" },
  { v: 2, label: "Tue", ariaLabel: "Tuesday" },
  { v: 3, label: "Wed", ariaLabel: "Wednesday" },
  { v: 4, label: "Thu", ariaLabel: "Thursday" },
  { v: 5, label: "Fri", ariaLabel: "Friday" },
  { v: 6, label: "Sat", ariaLabel: "Saturday" },
];

const DEFAULT_DAYS = [1, 3, 5];
const DEFAULT_FREQ_EVERY = 2;

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function HabitForm({ initial, onSave, onClose }: HabitFormProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const parsedSchedule = initial ? parseHabitSchedule(initial) : null;
  const initialDays =
    initial?.schedule_type === "fixed" && parsedSchedule && "days" in parsedSchedule
      ? parsedSchedule.days
      : DEFAULT_DAYS;
  const initialFreqEvery =
    initial?.schedule_type === "frequency" && parsedSchedule && "every" in parsedSchedule
      ? parsedSchedule.every ?? DEFAULT_FREQ_EVERY
      : DEFAULT_FREQ_EVERY;
  const initialTitle = initial?.title ?? "";
  const initialDescription = initial?.description ?? "";
  const initialScheduleType = initial?.schedule_type ?? "fixed";

  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [scheduleType, setScheduleType] = useState<HabitScheduleType>(initialScheduleType);
  const [days, setDays] = useState<number[]>(initialDays);
  const [freqEvery, setFreqEvery] = useState(initialFreqEvery);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const hasValidFixedDays = scheduleType !== "fixed" || days.length > 0;
  const hasValidFrequency =
    scheduleType !== "frequency" ||
    (Number.isInteger(freqEvery) && freqEvery >= 1 && freqEvery <= 30);
  const canSave = title.trim().length > 0 && hasValidFixedDays && hasValidFrequency && !saving;
  const dirty =
    title !== initialTitle ||
    description !== initialDescription ||
    scheduleType !== initialScheduleType ||
    JSON.stringify(days) !== JSON.stringify(initialDays) ||
    freqEvery !== initialFreqEvery;

  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty,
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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setSaveError(null);
    const schedule_config =
      scheduleType === "fixed"
        ? JSON.stringify({ days })
        : JSON.stringify({ per: "days", count: 1, every: freqEvery });
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        schedule_type: scheduleType,
        schedule_config,
      });
    } catch {
      setSaveError("Couldn't save this habit. Your changes are still here.");
    } finally {
      setSaving(false);
    }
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
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto bg-surface p-4 sm:p-6"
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
              disabled={saving}
            />
          </InputField>
          <InputField id="habit-description" label="Description (optional)">
            <TextArea
              id="habit-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              surface="elevated"
              rows={2}
              placeholder="What does this habit look like?"
              disabled={saving}
            />
          </InputField>
          <fieldset disabled={saving}>
            <legend className="text-sm text-tertiary">Schedule</legend>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                aria-pressed={scheduleType === "fixed"}
                onClick={() => setScheduleType("fixed")}
                className={`pressable rounded-sm border px-3 py-1 text-sm transition-colors duration-180 ${
                  scheduleType === "fixed"
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-surface text-text-secondary hover:bg-surface-elevated"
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
                    aria-label={d.ariaLabel}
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
                        ? "border-accent bg-accent text-accent-foreground"
                        : "border-border bg-surface text-text-secondary hover:bg-surface-elevated"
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
            {!hasValidFixedDays && (
              <p role="alert" className="mt-2 text-sm text-danger">
                Choose at least one day.
              </p>
            )}
            {!hasValidFrequency && (
              <p role="alert" className="mt-2 text-sm text-danger">
                Choose a number between 1 and 30.
              </p>
            )}
          </fieldset>
          {saveError && (
            <p role="alert" className="text-sm text-danger">
              {saveError}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={requestDiscard} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!canSave}
            >
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
        {discardDialog}
      </DialogSurface>
    </div>
  );
}
