import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CalendarEvent } from "../../lib/calendar/googleCalendar";
import type { CalendarEntryFormData } from "../../lib/calendar/calendarService";
import {
  addLocalDays,
  formatLocalDateKey,
  localDateTimeToUtcIso,
  utcIsoToLocalFields,
} from "../../lib/dateTime";
import { cn } from "../../lib/utils";
import { useDiscardConfirmation } from "../../lib/useDiscardConfirmation";
import { Button } from "../ui/Button";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { DialogBackdrop, DialogSurface } from "../ui/DialogSurface";
import { InputField, TextArea, TextInput } from "../ui/InputField";
import { AttendeeInput } from "./AttendeeInput";

interface CalendarEntryFormProps {
  event?: CalendarEvent | null;
  onSave: (data: CalendarEntryFormData) => Promise<void>;
  onDelete?: (event: CalendarEvent) => void;
  onClose: () => void;
  saving?: boolean;
  exiting?: boolean;
}

function formDefaults(event?: CalendarEvent | null) {
  if (!event) {
    const today = formatLocalDateKey();
    return {
      title: "",
      notes: "",
      date: today,
      endDate: formatLocalDateKey(addLocalDays(new Date(), 1)),
      startTime: "09:00",
      endTime: "10:00",
      allDay: false,
      attendees: [] as string[],
      addMeet: false,
      original: null as CalendarEvent | null,
    };
  }

  if (event.allDay) {
    return {
      title: event.title,
      notes: event.notes ?? "",
      date: event.startDate ?? event.startTime.slice(0, 10),
      endDate: event.endDate ?? formatLocalDateKey(addLocalDays(new Date(), 1)),
      startTime: "09:00",
      endTime: "10:00",
      allDay: true,
      attendees: event.attendees ?? [],
      addMeet: Boolean(event.meetUrl),
      original: event,
    };
  }

  const startFields = utcIsoToLocalFields(event.startTime);
  const endFields = utcIsoToLocalFields(event.endTime);
  return {
    title: event.title,
    notes: event.notes ?? "",
    date: startFields.date,
    endDate: startFields.date,
    startTime: startFields.time,
    endTime: endFields.time,
    allDay: false,
    attendees: event.attendees ?? [],
    addMeet: Boolean(event.meetUrl),
    original: event,
  };
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function CalendarEntryForm({
  event,
  onSave,
  onDelete,
  onClose,
  saving: externalSaving = false,
  exiting = false,
}: CalendarEntryFormProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const initial = useRef(formDefaults(event));

  const [title, setTitle] = useState(initial.current.title);
  const [notes, setNotes] = useState(initial.current.notes);
  const [date, setDate] = useState(initial.current.date);
  const [endDate, setEndDate] = useState(initial.current.endDate);
  const [startTime, setStartTime] = useState(initial.current.startTime);
  const [endTime, setEndTime] = useState(initial.current.endTime);
  const [allDay, setAllDay] = useState(initial.current.allDay);
  const [attendees, setAttendees] = useState(initial.current.attendees);
  const [addMeet, setAddMeet] = useState(initial.current.addMeet);
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const isSaving = saving || externalSaving;
  const isEdit = Boolean(event);

  const dirty =
    title !== initial.current.title ||
    notes !== initial.current.notes ||
    date !== initial.current.date ||
    endDate !== initial.current.endDate ||
    startTime !== initial.current.startTime ||
    endTime !== initial.current.endTime ||
    allDay !== initial.current.allDay ||
    JSON.stringify(attendees) !== JSON.stringify(initial.current.attendees) ||
    addMeet !== initial.current.addMeet;

  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty,
    onDiscard: onClose,
    enabled: !isSaving,
  });

  const handleDialogKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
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
  };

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

  // Show endDate only for all-day
  const showEndDate = allDay;
  // Time inputs hidden when all-day
  const showTimeInputs = !allDay;

  const timeInvalid =
    !allDay && startTime >= endTime;
  const allDayInvalid = allDay && (!endDate || endDate <= date);
  const titleInvalid = title.trim().length === 0;
  const formInvalid = titleInvalid || timeInvalid || allDayInvalid;

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (formInvalid) return;

      setSaving(true);
      try {
        let formData: CalendarEntryFormData;

        if (allDay) {
          // For all-day, pass dates directly (no time conversion)
          const effectiveEndDate = endDate || formatLocalDateKey(addLocalDays(new Date(date), 1));
          formData = {
            title: title.trim(),
            notes,
            date,
            endDate: effectiveEndDate,
            startTime: "00:00",
            endTime: "00:00",
            allDay: true,
            attendees,
            addMeet,
          };
        } else {
          const effectiveEndDate = endDate || date;
          formData = {
            title: title.trim(),
            notes,
            date,
            endDate: effectiveEndDate,
            startTime,
            endTime,
            allDay: false,
            attendees,
            addMeet,
          };
        }

        await onSave(formData);
      } finally {
        setSaving(false);
      }
    },
    [title, notes, date, endDate, startTime, endTime, allDay, attendees, addMeet, formInvalid, onSave],
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <DialogBackdrop
        exiting={exiting}
        onMouseDown={() => {
          if (!isSaving) requestDiscard();
        }}
      />
      <DialogSurface
        ref={dialogRef}
        exiting={exiting}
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
              {isEdit ? "Edit calendar entry" : "New calendar entry"}
            </h2>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
            <InputField id="entry-title" label="Title">
              <TextInput
                id="entry-title"
                ref={titleInputRef}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                surface="elevated"
                disabled={isSaving}
                required
                autoComplete="off"
                aria-invalid={titleInvalid || undefined}
              />
            </InputField>

            <div className="grid grid-cols-2 gap-3">
              <InputField id="entry-date" label="Date">
                <TextInput
                  id="entry-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  surface="elevated"
                  disabled={isSaving}
                />
              </InputField>

              <div className="motion-fade-in">
                {showEndDate && (
                  <InputField id="entry-end-date" label="End date">
                    <TextInput
                      id="entry-end-date"
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      surface="elevated"
                      disabled={isSaving}
                    />
                  </InputField>
                )}
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                disabled={isSaving}
                className="h-4 w-4 rounded-micro border-border accent-accent"
              />
              All day
            </label>

            <div className="motion-fade-in">
              {showTimeInputs && (
                <div className="grid grid-cols-2 gap-3">
                  <InputField id="entry-start-time" label="Start time">
                    <TextInput
                      id="entry-start-time"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      surface="elevated"
                      disabled={isSaving}
                    />
                  </InputField>

                  <InputField id="entry-end-time" label="End time">
                    <TextInput
                      id="entry-end-time"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      surface="elevated"
                      disabled={isSaving}
                      aria-invalid={timeInvalid || undefined}
                    />
                  </InputField>
                </div>
              )}
            </div>

            {timeInvalid && (
              <p role="alert" className="text-sm text-danger motion-fade-in">
                End time must be after start time.
              </p>
            )}

            {allDayInvalid && (
              <p role="alert" className="text-sm text-danger motion-fade-in">
                End date must be after start date.
              </p>
            )}

            <InputField id="entry-notes" label="Notes">
              <TextArea
                id="entry-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                surface="elevated"
                rows={3}
                disabled={isSaving}
              />
            </InputField>

            <AttendeeInput
              attendees={attendees}
              onChange={setAttendees}
              disabled={isSaving}
            />

            <label className="flex items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                checked={addMeet}
                onChange={(e) => setAddMeet(e.target.checked)}
                disabled={isSaving}
                className="h-4 w-4 rounded-micro border-border accent-accent"
              />
              Add Google Meet
            </label>
          </div>

          <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-surface px-5 py-4 sm:px-6">
            <div className="motion-fade-in">
              {isEdit && onDelete && (
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => setShowDeleteConfirm(true)}
                  disabled={isSaving}
                >
                  Delete event
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={requestDiscard}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={formInvalid || isSaving}>
                {isSaving ? "Saving…" : "Save"}
              </Button>
            </div>
          </footer>
        </form>
      </DialogSurface>

      {showDeleteConfirm && (
        <ConfirmDialog
          open
          title="Delete this calendar entry?"
          message="This will remove it from your calendar."
          confirmLabel="Delete"
          cancelLabel="Cancel"
          onConfirm={() => {
            setShowDeleteConfirm(false);
            if (initial.current.original) onDelete?.(initial.current.original);
          }}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}

      {discardDialog}
    </div>
  );
}
