import { useCallback, useEffect, useState } from "react";
import { formatLocalDateKey } from "../lib/dateTime";
import { CalendarConnect } from "../components/calendar/CalendarConnect";
import { CalendarEventList } from "../components/calendar/CalendarEventList";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import { googleCalendarProvider } from "../lib/calendar/googleCalendar";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";

export function CalendarView() {
  const [status, setStatus] = useState<
    "loading" | "connected" | "disconnected" | "not-configured" | "error"
  >("loading");
  const [today, setToday] = useState(formatLocalDateKey);

  const checkConnection = useCallback(async () => {
    setStatus("loading");
    if (!googleCalendarProvider.isConfigured()) {
      setStatus("not-configured");
      return;
    }
    try {
      setStatus(await googleCalendarProvider.isAuthenticated() ? "connected" : "disconnected");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void checkConnection();
  }, [checkConnection]);

  if (status === "loading") {
    return (
      <div role="status" className="mx-auto max-w-3xl text-center text-sm text-text-tertiary">
        Checking Calendar connection…
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="mx-auto max-w-3xl text-center">
        <LoadErrorNotice message="Couldn't check Calendar connection." onRetry={() => void checkConnection()} />
      </div>
    );
  }

  if (status === "disconnected" || status === "not-configured") {
    return <CalendarConnect onConnected={() => setStatus("connected")} />;
  }

  return (
    <PageContainer>
      <PageHeader
        title="Calendar"
        action={
          <input
            type="date"
            aria-label="Choose date"
            value={today}
            onChange={(e) => setToday(e.target.value)}
            className="rounded-button border border-border bg-surface px-3 py-1.5 text-sm text-text focus:outline-none"
          />
        }
      />
      <CalendarEventList date={today} />
    </PageContainer>
  );
}
