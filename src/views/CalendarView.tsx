import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { CalendarBoard } from "../components/calendar/CalendarBoard";
import { CalendarConnect } from "../components/calendar/CalendarConnect";
import { CalendarEntryForm } from "../components/calendar/CalendarEntryForm";
import { CalendarEventList } from "../components/calendar/CalendarEventList";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import { Button } from "../components/ui/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { DialogBackdrop, DialogSurface } from "../components/ui/DialogSurface";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import { useDialogExit } from "../lib/useDialogExit";
import {
  authenticateGoogleCalendar,
  isGoogleCalendarAuthenticated,
  isGoogleCalendarConfigured,
} from "../lib/calendar/googleCalendar";
import type {
  CalendarEvent,
  CalendarRangeResult,
  CalendarViewMode,
} from "../lib/calendar/googleCalendar";
import {
  loadCalendarRange,
  createCalendarEntry,
  updateCalendarEntry,
  deleteCalendarEntry,
  retryCalendarEntry,
} from "../lib/calendar/calendarService";
import type { CalendarEntryFormData } from "../lib/calendar/calendarService";
import {
  addLocalDays,
  calendarRangeForView,
  formatCalendarAnchorLabel,
  formatLocalDateKey,
  shiftCalendarAnchor,
} from "../lib/dateTime";

export interface CalendarViewProps {
  initialDate?: string | null;
  onInitialDateHandled?: () => void;
}

export function CalendarView({
  initialDate = null,
  onInitialDateHandled,
}: CalendarViewProps = {}) {
  // Auth state
  const [authStatus, setAuthStatus] = useState<
    "loading" | "connected" | "disconnected" | "not-configured" | "error"
  >("loading");

  // View state
  const [mode, setMode] = useState<CalendarViewMode>("today");
  const [anchorDate, setAnchorDate] = useState(
    () => initialDate ?? formatLocalDateKey(),
  );
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [issue, setIssue] = useState<CalendarRangeResult["issue"]>(null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);

  // Form/dialog state
  const [formOpen, setFormOpen] = useState(false);
  const { visible: formVisible, exiting: formExiting } = useDialogExit(formOpen);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [deleting, setDeleting] = useState<CalendarEvent | null>(null);
  const [saving, setSaving] = useState(false);
  const [dayDate, setDayDate] = useState<string | null>(null);
  const dayCloseRef = useRef<HTMLButtonElement>(null);
  const handledInitialDateRef = useRef<string | null>(null);

  useEffect(() => {
    if (dayDate) dayCloseRef.current?.focus();
  }, [dayDate]);

  // One-shot consumption of a Home handoff: the anchor is seeded from the
  // prop at mount, and the intent is reported handled exactly once.
  useEffect(() => {
    if (
      initialDate == null ||
      handledInitialDateRef.current === initialDate
    )
      return;
    handledInitialDateRef.current = initialDate;
    onInitialDateHandled?.();
  }, [initialDate, onInitialDateHandled]);

  // Auth check
  const checkConnection = useCallback(async () => {
    setAuthStatus("loading");
    if (!isGoogleCalendarConfigured()) {
      setAuthStatus("not-configured");
      return;
    }
    try {
      setAuthStatus(
        (await isGoogleCalendarAuthenticated())
          ? "connected"
          : "disconnected",
      );
    } catch {
      setAuthStatus("error");
    }
  }, []);

  useEffect(() => {
    void checkConnection();
  }, [checkConnection]);

  // Load events when mode or anchorDate changes
  useEffect(() => {
    const range = calendarRangeForView(anchorDate, mode);
    setLoading(true);
    loadCalendarRange(range).then((result) => {
      setEvents(result.events);
      setSyncedAt(result.syncedAt);
      setIssue(result.issue);
      setLoading(false);
    });
  }, [anchorDate, mode]);

  // Navigation helpers
  const navigate = useCallback(
    (direction: "prev" | "next") => {
      setAnchorDate(
        shiftCalendarAnchor(
          anchorDate,
          mode,
          direction === "prev" ? -1 : 1,
        ),
      );
    },
    [anchorDate, mode],
  );

  const goToToday = useCallback(() => {
    setAnchorDate(formatLocalDateKey());
  }, []);

  const rangeLabel = useMemo(
    () => formatCalendarAnchorLabel(anchorDate, mode),
    [anchorDate, mode],
  );

  // CRUD handlers
  const handleAddEntry = useCallback(() => {
    setEditing(null);
    setFormOpen(true);
  }, []);

  const handleEdit = useCallback((event: CalendarEvent) => {
    setEditing(event);
    setFormOpen(true);
  }, []);

  const handleDelete = useCallback((event: CalendarEvent) => {
    setDeleting(event);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!deleting) return;
    try {
      await deleteCalendarEntry(deleting);
    } finally {
      setDeleting(null);
      // Reload range
      const range = calendarRangeForView(anchorDate, mode);
      loadCalendarRange(range).then((result) => {
        setEvents(result.events);
        setSyncedAt(result.syncedAt);
        setIssue(result.issue);
      });
    }
  }, [deleting, anchorDate, mode]);

  const handleRetry = useCallback(
    async (event: CalendarEvent) => {
      await retryCalendarEntry(event);
      // Reload range
      const range = calendarRangeForView(anchorDate, mode);
      loadCalendarRange(range).then((result) => {
        setEvents(result.events);
        setSyncedAt(result.syncedAt);
        setIssue(result.issue);
      });
    },
    [anchorDate, mode],
  );

  const handleSave = useCallback(
    async (data: CalendarEntryFormData) => {
      setSaving(true);
      try {
        if (editing) {
          await updateCalendarEntry(editing, data);
        } else {
          await createCalendarEntry(data);
        }
        setFormOpen(false);
        setEditing(null);
        // Reload range
        const range = calendarRangeForView(anchorDate, mode);
        loadCalendarRange(range).then((result) => {
          setEvents(result.events);
          setSyncedAt(result.syncedAt);
          setIssue(result.issue);
        });
      } finally {
        setSaving(false);
      }
    },
    [editing, anchorDate, mode],
  );

  const handleCloseForm = useCallback(() => {
    setFormOpen(false);
    setEditing(null);
  }, []);

  // Mode selector labels
  const modeLabels: { value: CalendarViewMode; label: string }[] = [
    { value: "today", label: "Today" },
    { value: "week", label: "Week" },
    { value: "month", label: "Month" },
  ];

  // Connection banner
  const showConnectBanner =
    authStatus !== "loading" &&
    authStatus !== "connected" &&
    authStatus !== "error";

  return (
    <PageContainer>
      <PageHeader title="Calendar" />

      {authStatus === "loading" && (
        <div className="text-center text-sm text-text-tertiary">
          Checking Calendar connection…
        </div>
      )}

      {authStatus === "error" && (
        <div className="motion-fade-in">
          <LoadErrorNotice
            message="Couldn't check Calendar connection."
            onRetry={() => void checkConnection()}
          />
        </div>
      )}

      <div key="data">
        {/* Connection banner (non-blocking) */}
        {showConnectBanner && (
          <CalendarConnect
            onConnected={() => void checkConnection()}
            variant="banner"
          />
        )}

        {/* Mode selector + Navigation */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex items-center gap-1 rounded-button border border-border bg-surface p-0.5">
            {modeLabels.map((m) => (
              <button
                key={m.value}
                type="button"
                className={`pressable rounded-button px-3 py-1.5 text-sm font-medium transition-colors ${
                  mode === m.value
                    ? "bg-accent text-accent-foreground"
                    : "text-text-secondary hover:text-text"
                }`}
                onClick={() => setMode(m.value)}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="truncate text-sm font-medium text-text-secondary">
            {rangeLabel}
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              aria-label="Previous"
              onClick={() => navigate("prev")}
            >
              <ChevronLeft size={16} strokeWidth={1.5} />
            </Button>

            <Button variant="secondary" onClick={goToToday}>
              Today
            </Button>

            <Button
              variant="ghost"
              aria-label="Next"
              onClick={() => navigate("next")}
            >
              <ChevronRight size={16} strokeWidth={1.5} />
            </Button>

            <Button
              variant="primary"
              onClick={handleAddEntry}
              trailingIcon={<Plus size={16} strokeWidth={1.5} />}
            >
              Add event
            </Button>
          </div>
        </div>

        {/* Synced-at info */}
        {syncedAt && !loading && (
          <p className="text-xs text-text-tertiary">
            Last synced {new Date(syncedAt).toLocaleString()}
          </p>
        )}

        {/* Board */}
        <CalendarBoard
          mode={mode}
          anchorDate={anchorDate}
          events={events}
          loading={loading}
          issue={issue}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onRetry={handleRetry}
          onViewDay={setDayDate}
        />
      </div>

      {/* Day dialog (from "+N more" in Month view) */}
      {dayDate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <DialogBackdrop onMouseDown={() => setDayDate(null)} />
          <DialogSurface
            role="dialog"
            aria-modal="true"
            aria-labelledby="day-dialog-title"
            tabIndex={-1}
            className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden bg-surface"
            onKeyDown={(e) => {
              if (e.key === "Escape") setDayDate(null);
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
              <h2 id="day-dialog-title" className="text-xl font-semibold text-text">
                {formatCalendarAnchorLabel(dayDate, "today")}
              </h2>
              <Button
                ref={dayCloseRef}
                variant="ghost"
                aria-label="Close"
                onClick={() => setDayDate(null)}
              >
                <X size={16} strokeWidth={1.5} />
              </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              <CalendarEventList date={dayDate} variant="plain" />
            </div>
          </DialogSurface>
        </div>
      )}

      {/* Form dialog */}
      {formVisible && (
        <CalendarEntryForm
          event={editing}
          onSave={handleSave}
          onDelete={editing ? handleDelete : undefined}
          onClose={handleCloseForm}
          saving={saving}
          exiting={formExiting}
        />
      )}

      {/* Delete confirmation */}
      {deleting && (
        <ConfirmDialog
          open
          title="Delete this event?"
          message="This will remove it from your calendar."
          confirmLabel="Delete"
          cancelLabel="Cancel"
          onConfirm={() => void handleDeleteConfirm()}
          onCancel={() => setDeleting(null)}
        />
      )}
    </PageContainer>
  );
}
