import { useState } from "react";
import {
  authenticateGoogleCalendar,
  isGoogleCalendarConfigured,
} from "../../lib/calendar/googleCalendar";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Notice";

export function CalendarConnect({ onConnected }: { onConnected: () => void }) {
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = isGoogleCalendarConfigured();

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      const success = await authenticateGoogleCalendar();
      if (success) onConnected();
      else setError("Authorization did not complete. Please try again.");
    } catch {
      setError("Couldn't connect Google Calendar. Try again.");
    } finally {
      setConnecting(false);
    }
  };

  if (!configured) {
    return (
      <div className="mx-auto max-w-md text-center">
        <h3 className="mb-2 text-2xl font-semibold text-text">
          Google Calendar isn't configured in this build.
        </h3>
        <p className="text-sm text-text-secondary">
          Add the public desktop OAuth client ID as VITE_GOOGLE_CLIENT_ID, then
          rebuild Aria.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md text-center">
      <h3 className="mb-2 text-2xl font-semibold text-text">
        Connect Google Calendar
      </h3>
      <p className="mb-6 text-sm text-text-secondary">
        See your schedule alongside your tasks. Aria reads your primary calendar
        and never writes events.
      </p>
      {error && (
        <Notice tone="warning" role="alert" className="mb-4">
          {error}
        </Notice>
      )}
      <Button onClick={() => void handleConnect()} disabled={connecting}>
        {connecting ? "Connecting…" : "Connect Calendar"}
      </Button>
    </div>
  );
}
