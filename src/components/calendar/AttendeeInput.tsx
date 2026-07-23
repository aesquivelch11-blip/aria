import { X } from "lucide-react";
import { useState } from "react";
import { InputField } from "../ui/InputField";

interface AttendeeInputProps {
  attendees: string[];
  onChange: (attendees: string[]) => void;
  disabled?: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AttendeeInput({
  attendees,
  onChange,
  disabled = false,
}: AttendeeInputProps) {
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = "attendee-input";

  const addAttendee = (value: string) => {
    const trimmed = value.trim();
    setInput("");
    setError(null);

    if (!trimmed) return;

    if (!EMAIL_RE.test(trimmed)) {
      setError("Enter a valid email address.");
      return;
    }

    if (attendees.includes(trimmed)) {
      setError(`${trimmed} is already added.`);
      return;
    }

    onChange([...attendees, trimmed]);
  };

  const removeAttendee = (email: string) => {
    onChange(attendees.filter((a) => a !== email));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addAttendee(input);
    }
  };

  return (
    <div>
      <InputField id={id} label="Attendees">
        <div className="flex flex-wrap items-center gap-2 rounded-input border border-border bg-surface px-3 py-2 transition-colors duration-[var(--motion-duration-base)] has-[input:focus-visible]:border-accent has-[input:focus-visible]:outline has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-[3px] has-[input:focus-visible]:outline-accent">
          {attendees.map((email) => (
            <span
              key={email}
              className="inline-flex items-center gap-1 rounded-full bg-accent-surface-selected px-2 py-1 text-xs text-accent"
            >
              {email}
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeAttendee(email)}
                className="rounded-full transition-colors duration-[var(--motion-duration-base)] hover:text-accent-hover pressable"
                aria-label={`Remove ${email}`}
              >
                <X aria-hidden="true" size={12} strokeWidth={2} />
              </button>
            </span>
          ))}
          <input
            id={id}
            type="email"
            value={input}
            disabled={disabled}
            onChange={(e) => {
              setInput(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              attendees.length === 0 ? "Enter email and press Enter" : ""
            }
            className="min-w-[12rem] flex-1 bg-transparent text-sm text-text placeholder:text-text-tertiary focus-visible:outline-none"
          />
        </div>
      </InputField>
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
