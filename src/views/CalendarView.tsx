import { useCallback, useEffect, useState } from "react";
import { CalendarConnect } from "../components/calendar/CalendarConnect";
import { CalendarEventList } from "../components/calendar/CalendarEventList";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import { TextInput } from "../components/ui/InputField";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import {
  isGoogleCalendarAuthenticated,
  isGoogleCalendarConfigured,
} from "../lib/calendar/googleCalendar";
import { formatLocalDateKey } from "../lib/dateTime";

export function CalendarView() {
  const [status, setStatus] = useState<
    "loading" | "connected" | "disconnected" | "not-configured" | "error"
  >("loading");
  const [today, setToday] = useState(formatLocalDateKey);

  const checkConnection = useCallback(async () => {
    setStatus("loading");
    if (!isGoogleCalendarConfigured()) {
      setStatus("not-configured");
      return;
    }
    try {
      setStatus(
        (await isGoogleCalendarAuthenticated()) ? "connected" : "disconnected",
      );
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void checkConnection();
  }, [checkConnection]);

  return (
    <PageContainer>
      <PageHeader
        title="Calendar"
        action={
          <TextInput
            type="date"
            aria-label="Choose date"
            value={today}
            onChange={(e) => setToday(e.target.value)}
            density="compact"
            className="w-auto focus:outline-none"
          />
        }
      />
      {status === "loading" && (
        <div
          role="status"
          className="mx-auto max-w-3xl text-center text-sm text-text-tertiary"
        >
          Checking Calendar connection…
        </div>
      )}
      {status === "error" && (
        <div className="mx-auto max-w-3xl text-center">
          <LoadErrorNotice
            message="Couldn't check Calendar connection."
            onRetry={() => void checkConnection()}
          />
        </div>
      )}
      {(status === "disconnected" || status === "not-configured") && (
        <CalendarConnect onConnected={() => setStatus("connected")} />
      )}
      {status === "connected" && <CalendarEventList date={today} />}
    </PageContainer>
  );
}
