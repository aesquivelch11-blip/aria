import { Calendar, Check } from "lucide-react";
import { useState } from "react";
import {
  authenticateGoogleCalendar,
  isGoogleCalendarConfigured,
} from "../../../lib/calendar/googleCalendar";
import { Button } from "../../ui/Button";

interface CalendarStepProps {
  onNext: () => void;
}

export function CalendarStep({ onNext }: CalendarStepProps) {
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = isGoogleCalendarConfigured();

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      const success = await authenticateGoogleCalendar();
      if (success) setConnected(true);
      else
        setError(
          "Authorization did not complete. You can connect later in Settings.",
        );
    } catch {
      setError(
        "Couldn't connect Google Calendar. You can connect later in Settings.",
      );
    }
    setConnecting(false);
  };

  if (!configured) {
    return (
      <div className="text-center">
        <Calendar
          size={32}
          strokeWidth={1.5}
          className="mx-auto mb-4 text-text-tertiary"
        />
        <h2 className="mb-2 text-2xl font-semibold text-text">
          Google Calendar
        </h2>
        <p className="mb-6 text-sm text-text-secondary">
          Calendar sync isn't available in this build. Add VITE_GOOGLE_CLIENT_ID
          and rebuild Aria to enable it.
        </p>
        <Button onClick={onNext}>Continue</Button>
      </div>
    );
  }

  return (
    <div className="text-center">
      <Calendar
        size={32}
        strokeWidth={1.5}
        className="mx-auto mb-4 text-accent"
      />
      <h2 className="mb-2 text-2xl font-semibold text-text">
        Connect Google Calendar
      </h2>
      <p className="mb-6 text-sm text-text-secondary">
        See your schedule alongside your tasks. Read-only access.
      </p>

      {connected ? (
        <div className="mb-6 flex items-center justify-center gap-2 text-success">
          <Check size={18} strokeWidth={2} /> Calendar connected!
        </div>
      ) : (
        error && <p className="mb-4 text-sm text-warning">{error}</p>
      )}

      <div className="flex justify-center gap-2">
        <Button variant="ghost" onClick={onNext}>
          Skip for now
        </Button>
        {!connected && (
          <Button onClick={handleConnect} disabled={connecting}>
            {connecting ? "Connecting…" : "Connect Calendar"}
          </Button>
        )}
        {connected && <Button onClick={onNext}>Continue</Button>}
      </div>
    </div>
  );
}
