import { Calendar, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  authenticateGoogleCalendar,
  getEventsForDate,
} from "../../lib/calendar/googleCalendar";
import type {
  CalendarDayResult,
  CalendarEvent,
} from "../../lib/calendar/googleCalendar";
import { useUpdateFade } from "../../lib/motion";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import { Card, CardTitle, type CardVariant } from "../ui/Card";
import { LoadErrorNotice } from "../ui/LoadErrorNotice";

/** The selected date and event carried when an event row is activated. */
export interface CalendarEventContext {
  date: string;
  event: CalendarEvent;
}

interface CalendarEventListProps {
  date: string;
  heading?: string;
  variant?: CardVariant;
  compact?: boolean;
  className?: string;
  onOpenEvent?: (context: CalendarEventContext) => void;
}

function CalendarEventRowContent({ event }: { event: CalendarEvent }) {
  return (
    <>
      <span className="w-20 flex-shrink-0 text-xs text-text-tertiary">
        {event.allDay
          ? "All day"
          : new Date(event.startTime).toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
            })}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-text">{event.title}</span>
        {event.attendees && event.attendees.length > 0 && (
          <span className="mt-0.5 block text-xs text-text-tertiary">
            +{event.attendees.length} attendees
          </span>
        )}
      </span>
    </>
  );
}

export function CalendarEventList({
  date,
  heading,
  variant = "panel",
  compact = false,
  className,
  onOpenEvent,
}: CalendarEventListProps) {
  const [result, setResult] = useState<CalendarDayResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generationRef = useRef(0);
  const updateFade = useUpdateFade();

  const load = useCallback(
    async (signal?: AbortSignal, force = false) => {
      const gen = ++generationRef.current;
      setLoading(true);
      setError(null);
      try {
        const res = await getEventsForDate(date, { signal, force });
        if (gen !== generationRef.current) return;
        setResult(res);
      } catch (error) {
        if (gen !== generationRef.current) return;
        if (error instanceof DOMException && error.name === "AbortError")
          return;
        setError("Couldn't load calendar events or cached data.");
      } finally {
        setLoading(false);
      }
    },
    [date],
  );

  useEffect(() => {
    setResult(null);
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const reconnect = async () => {
    setReconnecting(true);
    setError(null);
    try {
      const connected = await authenticateGoogleCalendar();
      if (connected) await load();
      else setError("Google Calendar authorization did not complete.");
    } catch {
      setError("Couldn't reconnect Google Calendar. Try again.");
    } finally {
      setReconnecting(false);
    }
  };

  const events = result?.events ?? [];
  const initialLoading = loading && result === null;

  return (
    <Card
      variant={variant}
      padding={compact ? "none" : "md"}
      className={className}
    >
      <div className={compact ? "px-3" : undefined}>
        <div
          className={cn(
            "flex flex-wrap items-start justify-between gap-3",
            compact ? "mb-3" : "mb-4",
          )}
        >
          {compact ? (
            <h4 className="flex items-center gap-2 text-sm font-semibold text-text">
              <Calendar size={14} strokeWidth={1.5} aria-hidden="true" />
              {heading ??
                new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
            </h4>
          ) : (
            <CardTitle>
              <span className="flex items-center gap-2">
                <Calendar size={18} strokeWidth={1.5} aria-hidden="true" />
                {heading ??
                  new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
              </span>
            </CardTitle>
          )}
          <Button
            variant="ghost"
            aria-label="Refresh calendar"
            disabled={loading || reconnecting}
            onClick={() => void load(undefined, true)}
          >
            <RefreshCw aria-hidden="true" size={14} strokeWidth={1.5} />
            {loading && result !== null ? "Refreshing…" : "Refresh"}
          </Button>
        </div>

        {result && (
          <div
            aria-live="polite"
            className="mb-4 flex flex-wrap items-center gap-2 text-xs"
          >
            {result.issue === "offline" && (
              <span className="rounded-full bg-warning-surface px-2 py-1 text-warning">
                Offline · showing cached events
              </span>
            )}
            {result.syncedAt && (
              <span className="text-text-tertiary">
                Last synced {new Date(result.syncedAt).toLocaleString()}
              </span>
            )}
          </div>
        )}

        {result?.issue === "auth-expired" && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-button border border-warning-border bg-warning-surface p-3"
          >
            <p className="text-sm text-warning">
              Google Calendar needs to be reconnected.
            </p>
            <Button
              variant="secondary"
              disabled={reconnecting}
              onClick={() => void reconnect()}
            >
              {reconnecting ? "Reconnecting…" : "Reconnect Google Calendar"}
            </Button>
          </div>
        )}

        {error && (
          <LoadErrorNotice
            message={error}
            onRetry={() => void load()}
            retryLabel="Retry schedule"
            announce="polite"
          />
        )}

        {initialLoading ? (
          <p aria-live="polite" className="text-sm text-text-tertiary">
            Loading calendar…
          </p>
        ) : result && events.length === 0 ? (
          <div className={updateFade} key="empty">
            <p className="text-sm text-text-tertiary">
              {result.source === "network"
                ? "No events today."
                : "No cached events for this date."}
            </p>
          </div>
        ) : result ? (
          <div className={updateFade} key="data">
            <div className="divide-y divide-border">
              {events.map((event) => (
                <div
                  key={event.id}
                  data-testid={`calendar-event-${event.id}`}
                  className="flex items-center gap-3 py-2"
                >
                  {onOpenEvent ? (
                    <button
                      type="button"
                      onClick={() => onOpenEvent({ date, event })}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left pressable"
                    >
                      <CalendarEventRowContent event={event} />
                    </button>
                  ) : (
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <CalendarEventRowContent event={event} />
                    </div>
                  )}
                  {event.meetUrl && (
                    <a
                      href={event.meetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 text-xs text-accent hover:text-accent-hover"
                    >
                      Google Meet
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
