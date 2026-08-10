import { useMemo } from "react";
import {
  AlertCircle,
  Clock,
  ExternalLink,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type { CalendarEvent } from "../../lib/calendar/googleCalendar";
import {
  addLocalDays,
  eventIntersectsDate,
  eventTimedOffset,
  formatHourLabel,
  formatLocalDateKey,
} from "../../lib/dateTime";
import { cn } from "../../lib/utils";

interface CalendarBoardProps {
  mode: "today" | "week" | "month";
  anchorDate: string;
  events: CalendarEvent[];
  loading?: boolean;
  issue?: "offline" | "auth-expired" | "request-failed" | null;
  onEdit?: (event: CalendarEvent) => void;
  onDelete?: (event: CalendarEvent) => void;
  onRetry?: (event: CalendarEvent) => void;
  onViewDay?: (dateKey: string) => void;
}

// ─── Helpers ──────────────────────────────────────────────

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Week time gutter: a label every 2 hours, a slot line every hour.
const HOUR_LABELS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
const HOUR_SLOTS = Array.from({ length: 23 }, (_, i) => i + 1);

function isToday(dateKey: string): boolean {
  return dateKey === formatLocalDateKey();
}

function parseDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

function formatDayHeader(dateKey: string): { name: string; date: number } {
  const date = parseDate(dateKey);
  return { name: DAY_NAMES[date.getDay()], date: date.getDate() };
}

function getMonthGrid(anchorDate: string): string[][] {
  const [y, m] = anchorDate.split("-").map(Number);
  const firstOfMonth = new Date(y, m - 1, 1, 12, 0, 0, 0);
  const startDow = firstOfMonth.getDay();
  const startDate = new Date(y, m - 1, 1 - startDow, 12, 0, 0, 0);
  const lastOfMonth = new Date(y, m, 0, 12, 0, 0, 0);
  const lastDow = lastOfMonth.getDay();
  const endDate = new Date(
    y,
    m - 1,
    lastOfMonth.getDate() + (6 - lastDow),
    12,
    0,
    0,
    0,
  );

  const weeks: string[][] = [];
  let current = new Date(startDate);
  while (current <= endDate) {
    const week: string[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(formatLocalDateKey(current));
      current = addLocalDays(current, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

function isCurrentMonth(dateKey: string, anchorDate: string): boolean {
  const [dy, dm] = dateKey.split("-").map(Number);
  const [ay, am] = anchorDate.split("-").map(Number);
  return dy === ay && dm === am;
}

// ─── Event card shared rendering ─────────────────────────

interface EventCardProps {
  event: CalendarEvent;
  onEdit?: (event: CalendarEvent) => void;
  onDelete?: (event: CalendarEvent) => void;
  onRetry?: (event: CalendarEvent) => void;
  showTime?: boolean;
}

function EventCard({
  event,
  onEdit,
  onDelete,
  onRetry,
  showTime = false,
}: EventCardProps) {
  const isFailed =
    event.syncStatus === "failed" || event.syncStatus === "deleting";
  const errorText = event.syncError ?? "Sync failed";

  return (
    <div
      className={cn(
        "group/event rounded-card px-2 py-1 text-xs",
        isFailed
          ? "border border-danger-border bg-danger-surface"
          : "border border-accent-border-subtle bg-accent-surface-selected",
      )}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="min-w-0 truncate font-medium text-text">
          {event.title}
        </span>
        {(onEdit || onDelete) && (
          <span className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover/event:opacity-100 focus-within:opacity-100">
            {onEdit && (
              <button
                type="button"
                aria-label={`Edit ${event.title}`}
                className="rounded-button p-0.5 text-text-tertiary hover:text-text"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(event);
                }}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                </svg>
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                aria-label={`Delete ${event.title}`}
                className="pressable rounded-button p-0.5 text-text-tertiary hover:text-danger"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(event);
                }}
              >
                <Trash2 size={12} strokeWidth={1.5} />
              </button>
            )}
          </span>
        )}
      </div>

      {showTime && !event.allDay && event.startTime && (
        <p className="mt-0.5 text-xs tabular-nums text-text-tertiary">
          {new Date(event.startTime).toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
          })}
          {" – "}
          {new Date(event.endTime).toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
          })}
        </p>
      )}

      {event.meetUrl && (
        <a
          href={event.meetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-0.5 inline-flex items-center gap-1 text-accent hover:text-accent-hover"
        >
          <ExternalLink size={10} strokeWidth={1.5} />
          Google Meet
        </a>
      )}

      {event.attendees != null && event.attendees.length > 0 && (
        <p className="mt-0.5 text-text-tertiary">
          +{event.attendees.length} attendees
        </p>
      )}

      {isFailed && (
        <div className="mt-1 flex items-center gap-1">
          <AlertCircle size={10} className="text-danger" />
          <span className="text-danger">{errorText}</span>
          {onRetry && (
            <button
              type="button"
              aria-label="Retry"
              className="ml-auto flex items-center gap-1 rounded-button px-1 py-0.5 text-accent hover:bg-accent-surface-selected"
              onClick={(e) => {
                e.stopPropagation();
                onRetry(event);
              }}
            >
              <RefreshCw size={10} strokeWidth={1.5} />
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Today View ───────────────────────────────────────────

// ponytail: sort once per render, fine for typical event lists
function sortByStartTime(a: CalendarEvent, b: CalendarEvent): number {
  return a.startTime.localeCompare(b.startTime);
}

function TodayView({
  events,
  onEdit,
  onDelete,
  onRetry,
}: {
  events: CalendarEvent[];
  onEdit?: (event: CalendarEvent) => void;
  onDelete?: (event: CalendarEvent) => void;
  onRetry?: (event: CalendarEvent) => void;
}) {
  const allDay = events.filter((e) => e.allDay).sort(sortByStartTime);
  const timed = events.filter((e) => !e.allDay).sort(sortByStartTime);

  return (
    <div className="space-y-4">
      {allDay.length > 0 && (
        <section aria-label="All-day events">
          <h3 className="mb-2 text-sm font-medium text-text-secondary">
            All day
          </h3>
          <div className="flex flex-wrap gap-2">
            {allDay.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onEdit={onEdit}
                onDelete={onDelete}
                onRetry={onRetry}
              />
            ))}
          </div>
        </section>
      )}

      <section aria-label="Timed events">
        <ol className="divide-y divide-border">
          {timed.map((event) => (
            <li key={event.id} className="flex items-center gap-3 py-2">
              <span className="w-20 flex-shrink-0 text-xs text-text-tertiary">
                {new Date(event.startTime).toLocaleTimeString(undefined, {
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </span>
              <div className="min-w-0 flex-1">
                <EventCard
                  event={event}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onRetry={onRetry}
                />
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

// ─── Week View ────────────────────────────────────────────

function WeekView({
  anchorDate,
  events,
  onEdit,
  onDelete,
  onRetry,
}: {
  anchorDate: string;
  events: CalendarEvent[];
  onEdit?: (event: CalendarEvent) => void;
  onDelete?: (event: CalendarEvent) => void;
  onRetry?: (event: CalendarEvent) => void;
}) {
  const anchor = parseDate(anchorDate);
  const dayOfWeek = anchor.getDay();
  const weekStart = addLocalDays(anchor, -dayOfWeek);

  const dayKeys: string[] = [];
  for (let i = 0; i < 7; i++) {
    dayKeys.push(formatLocalDateKey(addLocalDays(weekStart, i)));
  }

  // ponytail: O(events * 7) — fine for typical calendar loads
  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const dk of dayKeys) map.set(dk, []);
    for (const event of events) {
      for (const dk of dayKeys) {
        if (eventIntersectsDate(event, dk)) {
          map.get(dk)?.push(event);
        }
      }
    }
    return map;
  }, [events, ...dayKeys]);

  const weekContainsToday = dayKeys.includes(formatLocalDateKey());
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return (
    // biome-ignore lint/a11y/useSemanticElements: presentational calendar grid, not a native table.
    <div role="grid" aria-label="Week calendar">
      {/* Header row */}
      {/* biome-ignore lint/a11y/useSemanticElements: presentational calendar grid, not a native table. */}
      {/* biome-ignore lint/a11y/useFocusableInteractive: row is a layout wrapper only; each cell/event is separately focusable. */}
      <div role="row" tabIndex={-1} className="grid grid-cols-[2.5rem_repeat(7,minmax(0,1fr))] gap-px">
        {/* Spacer over the time gutter */}
        <div aria-hidden="true" className="bg-surface" />
        {dayKeys.map((dk) => {
          const { name, date } = formatDayHeader(dk);
          const dateObj = parseDate(dk);
          return (
            <div
              key={dk}
              // biome-ignore lint/a11y/useSemanticElements: presentational calendar grid, not a native table.
              role="columnheader"
              className="bg-surface px-2 py-2 text-center text-xs font-medium text-text"
            >
              <div>{name}</div>
              <div className="text-lg font-semibold">
                {isToday(dk) ? (
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-accent text-accent-foreground">
                    {date}
                  </span>
                ) : (
                  date
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Day columns */}
      <div className="grid grid-cols-[2.5rem_repeat(7,minmax(0,1fr))] gap-px">
        {/* Time gutter — decoration, excluded from grid semantics */}
        <div aria-hidden="true" className="relative bg-surface py-1">
          <div className="relative min-h-[480px] border-t border-border px-1 py-1">
            {HOUR_LABELS.map((hour) => (
              <span
                key={hour}
                className="absolute right-1.5 -translate-y-1/2 text-xs tabular-nums text-text-tertiary"
                style={{ top: `${(hour / 24) * 100}%` }}
              >
                {formatHourLabel(hour)}
              </span>
            ))}
            {weekContainsToday && (
              <span
                className="absolute right-1 -translate-y-1/2 h-2 w-2 rounded-full bg-accent"
                style={{ top: `${(nowMinutes / 1440) * 100}%` }}
              />
            )}
          </div>
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: presentational calendar grid, not a native table. */}
        {/* biome-ignore lint/a11y/useFocusableInteractive: row is a layout wrapper only; each cell/event is separately focusable. */}
        <div role="row" tabIndex={-1} className="contents">
          {dayKeys.map((dk) => {
          const dayEvents = eventsByDay.get(dk) ?? [];
          const allDay = dayEvents.filter((e) => e.allDay);
          const timed = dayEvents.filter((e) => !e.allDay);
          const dateObj = parseDate(dk);
          const monthName = dateObj.toLocaleDateString(undefined, { month: "long" });

          return (
            <div
              key={dk}
              // biome-ignore lint/a11y/useSemanticElements: presentational calendar grid, not a native table.
              // biome-ignore lint/a11y/useFocusableInteractive: cell is a layout wrapper; its EventCards are separately focusable.
              role="gridcell"
              tabIndex={-1}
              aria-label={`${DAY_NAMES[dateObj.getDay()]}, ${monthName} ${dateObj.getDate()}`}
              className="min-h-[120px] border-t border-border bg-surface px-1 py-1"
            >
              {allDay.length > 0 && (
                <div className="mb-1 space-y-0.5">
                  {allDay.map((event) => (
                    <EventCard
                      key={event.id}
                      event={event}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onRetry={onRetry}
                    />
                  ))}
                </div>
              )}

              <div className="relative min-h-[480px] border-t border-border bg-surface px-1 py-1">
                {HOUR_SLOTS.map((hour) => (
                  <div
                    key={hour}
                    className="absolute inset-x-0 border-t border-border-muted"
                    style={{ top: `${(hour / 24) * 100}%` }}
                  />
                ))}
                {weekContainsToday && (
                  <div
                    className="absolute inset-x-0 border-t border-accent"
                    style={{ top: `${(nowMinutes / 1440) * 100}%` }}
                  />
                )}
                {timed.map((event) => {
                  const offset = eventTimedOffset(event, dk);
                  if (!offset) return null;

                  const top = Math.max(
                    0,
                    Math.min(100, (offset.startMinutes / 1440) * 100),
                  );
                  const duration = Math.max(1, offset.endMinutes - offset.startMinutes);
                  const height = Math.max(
                    4,
                    Math.min(100 - top, (duration / 1440) * 100),
                  );

                  return (
                    <div
                      key={event.id}
                      className="absolute inset-x-1"
                      style={{ top: `${top}%`, height: `${height}%` }}
                    >
                      <EventCard
                        event={event}
                        onEdit={onEdit}
                        onDelete={onDelete}
                        onRetry={onRetry}
                        showTime
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        </div>
      </div>
    </div>
  );
}

// ─── Month View ───────────────────────────────────────────

function MonthView({
  anchorDate,
  events,
  onEdit,
  onDelete,
  onRetry,
  onViewDay,
}: {
  anchorDate: string;
  events: CalendarEvent[];
  onEdit?: (event: CalendarEvent) => void;
  onDelete?: (event: CalendarEvent) => void;
  onRetry?: (event: CalendarEvent) => void;
  onViewDay?: (dateKey: string) => void;
}) {
  const weeks = useMemo(() => getMonthGrid(anchorDate), [anchorDate]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const week of weeks) {
      for (const dk of week) {
        map.set(dk, []);
      }
    }
    for (const event of events) {
      for (const [dk] of map) {
        if (eventIntersectsDate(event, dk)) {
          map.get(dk)?.push(event);
        }
      }
    }
    return map;
  }, [events, weeks]);

  return (
    // biome-ignore lint/a11y/useSemanticElements: presentational calendar grid, not a native table.
    <div role="grid" aria-label="Month calendar">
      {/* Day name header row */}
      {/* biome-ignore lint/a11y/useSemanticElements: presentational calendar grid, not a native table. */}
      {/* biome-ignore lint/a11y/useFocusableInteractive: row is a layout wrapper only; each cell/event is separately focusable. */}
      <div role="row" tabIndex={-1} className="grid grid-cols-7">
        {DAY_NAMES.map((name) => (
          <div
            key={name}
            // biome-ignore lint/a11y/useSemanticElements: presentational calendar grid, not a native table.
            role="columnheader"
            className="px-1 py-2 text-center text-xs font-medium text-text-secondary"
          >
            {name}
          </div>
        ))}
      </div>

      {/* Week rows */}
      {weeks.map((week) => (
        // biome-ignore lint/a11y/useSemanticElements: presentational calendar grid, not a native table.
        // biome-ignore lint/a11y/useFocusableInteractive: row is a layout wrapper only; each cell/event is separately focusable.
        <div key={week[0]} role="row" tabIndex={-1} className="grid grid-cols-7">
          {week.map((dk) => {
            const inMonth = isCurrentMonth(dk, anchorDate);
            const dayEvents = eventsByDay.get(dk) ?? [];
            const date = parseDate(dk).getDate();
            const MAX_VISIBLE = 3;
            const visible = dayEvents.slice(0, MAX_VISIBLE);
            const overflow = dayEvents.length - MAX_VISIBLE;

            return (
              <div
                key={dk}
                // biome-ignore lint/a11y/useSemanticElements: presentational calendar grid, not a native table.
                // biome-ignore lint/a11y/useFocusableInteractive: cell is a layout wrapper; its EventCards are separately focusable.
                role="gridcell"
                tabIndex={-1}
                aria-label={`${parseDate(dk).toLocaleDateString(undefined, { month: "long", day: "numeric" })}${isToday(dk) ? ", today" : ""}`}
                className={cn(
                  "min-h-[100px] border-b border-r border-border bg-surface px-1 py-1",
                  !inMonth && "opacity-50",
                )}
              >
                <div className="mb-1 text-right text-xs font-semibold text-text">
                  {isToday(dk) ? (
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent text-xs text-accent-foreground">
                      {date}
                    </span>
                  ) : (
                    date
                  )}
                </div>
                <div className="space-y-0.5">
                  {visible.map((event) => (
                    <EventCard
                      key={event.id}
                      event={event}
                      onEdit={onEdit}
                      onDelete={onDelete}
                      onRetry={onRetry}
                    />
                  ))}
                  {overflow > 0 &&
                    (onViewDay ? (
                      <button
                        type="button"
                        onClick={() => onViewDay(dk)}
                        className="pressable text-xs font-medium text-accent hover:text-accent-hover"
                      >
                        +{overflow} more
                      </button>
                    ) : (
                      <p className="text-xs text-text-tertiary">
                        +{overflow} more
                      </p>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────

export function CalendarBoard({
  mode,
  anchorDate,
  events,
  loading = false,
  issue = null,
  onEdit,
  onDelete,
  onRetry,
  onViewDay,
}: CalendarBoardProps) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-sm text-text-tertiary">
        <Clock size={16} className="mr-2 motion-skeleton" strokeWidth={1.5} />
        Loading calendar…
      </div>
    );
  }

  if (issue != null) {
    const issueConfig =
      issue === "offline"
        ? {
            message: "Offline · showing cached events",
            styles:
              "border-warning-border bg-warning-surface text-warning",
          }
        : issue === "auth-expired"
          ? {
              message: "Google Calendar needs to be reconnected.",
              styles:
                "border-warning-border bg-warning-surface text-warning",
            }
          : {
              message: "Error loading calendar data.",
              styles: "border-danger-border bg-danger-surface text-danger",
            };

    return (
      <div className="space-y-4">
        <div
          className={cn(
            "rounded-button border px-3 py-2 text-sm",
            issueConfig.styles,
          )}
        >
          {issueConfig.message}
        </div>
        <ContentView
          mode={mode}
          anchorDate={anchorDate}
          events={events}
          onEdit={onEdit}
          onDelete={onDelete}
          onRetry={onRetry}
          onViewDay={onViewDay}
        />
      </div>
    );
  }

  // Show empty-state message only for today mode; week/month always show the grid
  if (mode === "today" && events.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-text-tertiary">
        No events
      </div>
    );
  }

  return (
    <ContentView
      mode={mode}
      anchorDate={anchorDate}
      events={events}
      onEdit={onEdit}
      onDelete={onDelete}
      onRetry={onRetry}
      onViewDay={onViewDay}
    />
  );
}

function ContentView(props: {
  mode: "today" | "week" | "month";
  anchorDate: string;
  events: CalendarEvent[];
  onEdit?: (event: CalendarEvent) => void;
  onDelete?: (event: CalendarEvent) => void;
  onRetry?: (event: CalendarEvent) => void;
  onViewDay?: (dateKey: string) => void;
}) {
  switch (props.mode) {
    case "today":
      return (
        <TodayView
          events={props.events}
          onEdit={props.onEdit}
          onDelete={props.onDelete}
          onRetry={props.onRetry}
        />
      );
    case "week":
      return (
        <WeekView
          anchorDate={props.anchorDate}
          events={props.events}
          onEdit={props.onEdit}
          onDelete={props.onDelete}
          onRetry={props.onRetry}
        />
      );
    case "month":
      return (
        <MonthView
          anchorDate={props.anchorDate}
          events={props.events}
          onEdit={props.onEdit}
          onDelete={props.onDelete}
          onRetry={props.onRetry}
          onViewDay={props.onViewDay}
        />
      );
  }
}
