import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { Habit, HabitScheduleType } from "../../db/types";
import { parseHabitSchedule } from "../../lib/habitChains";
import { useDialogExit } from "../../lib/useDialogExit";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import { addSkipDate, getSkipDates, removeSkipDate } from "../../db/repositories/habits";
import { Button } from "../ui/Button";
import { DialogBackdrop, DialogSurface } from "../ui/DialogSurface";
import { IconButton } from "../ui/IconButton";
import { InputField, TextArea, TextInput } from "../ui/InputField";

export interface HabitDraft {
  title: string;
  description: string;
  schedule_type: HabitScheduleType;
  schedule_config: string;
  paused_until: string | null;
}

interface HabitFormProps {
  initial?: Habit | null;
  onSave: (draft: HabitDraft) => Promise<void>;
  onClose: () => void;
  exiting?: boolean;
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

export function HabitForm({ initial, onSave, onClose, exiting = false }: HabitFormProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const parsedSchedule = initial ? parseHabitSchedule(initial) : null;
  const initialDays =
    initial?.schedule_type === "fixed" &&
    parsedSchedule &&
    "days" in parsedSchedule
      ? parsedSchedule.days
      : DEFAULT_DAYS;
  const initialFreqEvery =
    initial?.schedule_type === "frequency" &&
    parsedSchedule &&
    "every" in parsedSchedule
      ? (parsedSchedule.every ?? DEFAULT_FREQ_EVERY)
      : DEFAULT_FREQ_EVERY;
  const initialTitle = initial?.title ?? "";
  const initialDescription = initial?.description ?? "";
  const initialScheduleType = initial?.schedule_type ?? "fixed";

  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [scheduleType, setScheduleType] =
    useState<HabitScheduleType>(initialScheduleType);
  const [days, setDays] = useState<number[]>(initialDays);
  const [freqEvery, setFreqEvery] = useState<number>(initialFreqEvery);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [skipDates, setSkipDates] = useState<string[]>([]);
  const [skipsExpanded, setSkipsExpanded] = useState(false);
  const [pausedUntil, setPausedUntil] = useState<string | null>(initial?.paused_until ?? null);

  const hasValidFixedDays = scheduleType !== "fixed" || days.length > 0;
  const hasValidFrequency =
    scheduleType !== "frequency" ||
    (Number.isInteger(freqEvery) && freqEvery >= 1 && freqEvery <= 30);
  const canSave =
    title.trim().length > 0 &&
    hasValidFixedDays &&
    hasValidFrequency &&
    !saving;
  const dirty =
    title !== initialTitle ||
    description !== initialDescription ||
    scheduleType !== initialScheduleType ||
    JSON.stringify(days) !== JSON.stringify(initialDays) ||
    freqEvery !== initialFreqEvery;

  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty,
    onDiscard: onClose,
    enabled: !saving,
  });

  function handleDialogKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Tab") return;

    const focusable = Array.from(
      dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ??
        [],
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  useEffect(() => {
    if (initial?.id != null) {
      void getSkipDates(initial.id).then(setSkipDates);
    }
  }, [initial?.id]);

  useEffect(() => {
    setPausedUntil(initial?.paused_until ?? null);
  }, [initial?.paused_until]);

  useEffect(() => {
    prevFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    rafRef.current = requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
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
        paused_until: pausedUntil,
      });
    } catch {
      setSaveError("Couldn't save this habit. Your changes are still here.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <DialogBackdrop
        exiting={exiting}
        onMouseDown={() => {
          if (!saving) requestDiscard();
        }}
      />
      <DialogSurface
        exiting={exiting}
        ref={dialogRef}
        // biome-ignore lint/a11y/useSemanticElements: native <dialog> changes the focus-trap behavior; the DialogSurface pattern is intentional.
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden bg-surface"
        onKeyDown={handleDialogKeyDown}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
          <div>
            <h2 id={titleId} className="text-xl font-semibold text-text">
              {initial ? "Edit habit" : "New habit"}
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              Build a repeatable rhythm that fits your week.
            </p>
          </div>
          <IconButton
            label="Close dialog"
            icon={<X aria-hidden="true" size={18} strokeWidth={1.75} />}
            size="sm"
            onClick={requestDiscard}
            disabled={saving}
          />
        </header>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            <InputField id="habit-title" label="Title">
              <TextInput
                id="habit-title"
                ref={titleInputRef}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                surface="elevated"
                disabled={saving}
                required
                autoComplete="off"
              />
            </InputField>

            <InputField id="habit-description" label="Description (optional)">
              <TextArea
                id="habit-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                surface="elevated"
                rows={3}
                placeholder="What does this habit look like?"
                disabled={saving}
              />
            </InputField>

            <fieldset disabled={saving} className="space-y-3">
              <legend className="text-sm font-medium text-text">
                Schedule
              </legend>
              <div
                role="radiogroup"
                aria-label="Schedule mode"
                className="grid grid-cols-2 gap-2"
              >
                <label
                  className={`pressable cursor-pointer rounded-button border px-3 py-2 text-sm font-medium transition-[border-color,outline] duration-180 has-[input:focus-visible]:border-accent has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-[3px] has-[input:focus-visible]:outline-accent ${
                    scheduleType === "fixed"
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-border bg-surface text-text-secondary hover:bg-surface-elevated"
                  }`}
                >
                  <input
                    type="radio"
                    name="habit-schedule-mode"
                    value="fixed"
                    checked={scheduleType === "fixed"}
                    onChange={() => setScheduleType("fixed")}
                    className="sr-only focus-visible:outline-none"
                  />
                  <span className="block text-center">Specific days</span>
                </label>
                <label
                  className={`pressable cursor-pointer rounded-button border px-3 py-2 text-sm font-medium transition-[border-color,outline] duration-180 has-[input:focus-visible]:border-accent has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-[3px] has-[input:focus-visible]:outline-accent ${
                    scheduleType === "frequency"
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-border bg-surface text-text-secondary hover:bg-surface-elevated"
                  }`}
                >
                  <input
                    type="radio"
                    name="habit-schedule-mode"
                    value="frequency"
                    checked={scheduleType === "frequency"}
                    onChange={() => setScheduleType("frequency")}
                    className="sr-only focus-visible:outline-none"
                  />
                  <span className="block text-center">Every N days</span>
                </label>
              </div>

              <div key={scheduleType}>
                {scheduleType === "fixed" ? (
                  <fieldset className="space-y-2 rounded-button border border-border bg-surface-elevated p-3">
                    <legend className="sr-only">Days of week</legend>
                    <p className="text-xs text-text-tertiary">Repeat on</p>
                    <div className="grid grid-cols-7 gap-1.5">
                      {WEEKDAYS.map((d) => {
                        const selected = days.includes(d.v);
                        return (
                          <button
                            key={d.v}
                            type="button"
                            aria-label={d.ariaLabel}
                            aria-pressed={selected}
                            onClick={() =>
                              setDays((prev) =>
                                prev.includes(d.v)
                                  ? prev.filter((x) => x !== d.v)
                                  : [...prev, d.v].sort(),
                              )
                            }
                            className={`pressable rounded-button border px-1 py-2 text-xs font-medium transition-colors duration-180 ${
                              selected
                                ? "border-accent bg-accent text-accent-foreground"
                                : "border-border bg-surface text-text-secondary hover:bg-surface-elevated"
                            }`}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                ) : (
                  <InputField id="habit-frequency" label="Repeat every">
                    <div className="flex items-center gap-2">
                      <TextInput
                        id="habit-frequency"
                        aria-describedby="habit-frequency-help"
                        type="number"
                        min={1}
                        max={30}
                        aria-invalid={!hasValidFrequency}
                        inputMode="numeric"
                        value={
                          Number.isFinite(freqEvery) ? String(freqEvery) : ""
                        }
                        onChange={(e) =>
                          setFreqEvery(
                            e.target.value === ""
                              ? Number.NaN
                              : Number(e.target.value),
                          )
                        }
                        surface="elevated"
                        density="compact"
                        className="w-24"
                      />
                      <span className="text-sm text-text-secondary">days</span>
                    </div>
                    <p
                      id="habit-frequency-help"
                      className="mt-1 text-xs text-text-tertiary"
                    >
                      Choose a cadence from 1 to 30 days.
                    </p>
                  </InputField>
                )}
              </div>

              {!hasValidFixedDays && (
                <p role="alert" className="text-sm text-danger motion-fade-in">
                  Choose at least one day.
                </p>
              )}
              {!hasValidFrequency && (
                <p role="alert" className="text-sm text-danger motion-fade-in">
                  Choose a number between 1 and 30.
                </p>
              )}

              <details
                className="rounded-button border border-border bg-surface-elevated"
                onToggle={(e) => setSkipsExpanded((e.currentTarget as HTMLDetailsElement).open)}
              >
                <summary className="pressable cursor-pointer px-3 py-2 text-sm font-medium text-text-secondary transition-colors duration-[var(--motion-duration-base)] hover:text-text">
                  Manage rest days ({skipDates.length})
                </summary>
                {skipsExpanded && (
                  <div className="space-y-2 border-t border-border px-3 py-3">
                    {skipDates.length === 0 ? (
                      <p className="text-xs text-text-tertiary">No rest days set.</p>
                    ) : (
                      <ul className="space-y-1">
                        {skipDates.map((date) => (
                          <li key={date} className="flex items-center justify-between text-sm">
                            <span className="tabular-nums text-text">{date}</span>
                            <button
                              type="button"
                              aria-label={`Remove skip on ${date}`}
                              disabled={saving}
                              onClick={async () => {
                                if (initial?.id == null) return;
                                try {
                                  await removeSkipDate(initial.id, date);
                                  setSkipDates((prev) => prev.filter((d) => d !== date));
                                } catch {
                                  // ponytail: silent failure keeps UI consistent; error state if users report it
                                }
                              }}
                              className="pressable text-xs text-text-tertiary hover:text-danger"
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="flex items-center gap-2 border-t border-border pt-2">
                      <input
                        type="date"
                        aria-label="Add a rest day"
                        disabled={saving || initial?.id == null}
                        onChange={async (e) => {
                          const value = e.target.value;
                          if (!value || initial?.id == null) return;
                          if (skipDates.includes(value)) {
                            e.target.value = "";
                            return;
                          }
                          try {
                            await addSkipDate(initial.id, value);
                            setSkipDates((prev) => [...prev, value].sort());
                            e.target.value = "";
                          } catch {
                            // ponytail: silent failure keeps UI consistent
                          }
                        }}
                        className="flex-1 rounded-input border border-border bg-surface px-2 py-1 text-sm text-text"
                      />
                    </div>
                    {initial?.id == null && (
                      <p className="text-xs text-text-tertiary">
                        Save the habit first to manage rest days.
                      </p>
                    )}
                    <div className="space-y-2 border-t border-border pt-2">
                      <span className="block text-xs font-medium text-text-secondary">
                        Pause until (inclusive)
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="date"
                          aria-label="Pause until date"
                          disabled={saving}
                          value={pausedUntil ?? ""}
                          onChange={(e) => setPausedUntil(e.target.value || null)}
                          className="flex-1 rounded-input border border-border bg-surface px-2 py-1 text-sm text-text"
                        />
                        {pausedUntil && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => setPausedUntil(null)}
                            className="pressable text-xs text-text-tertiary hover:text-text"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-text-tertiary">
                        The habit runs through this date, then pauses. Leave empty to keep it active.
                      </p>
                    </div>
                  </div>
                )}
              </details>
            </fieldset>

            {saveError && (
              <p role="alert" className="text-sm text-danger motion-fade-in">
                {saveError}
              </p>
            )}
          </div>

          <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-surface px-5 py-4 sm:px-6">
            <Button
              type="button"
              variant="ghost"
              onClick={requestDiscard}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!canSave}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </footer>
        </form>
      </DialogSurface>
      {discardDialog}
    </div>
  );
}
