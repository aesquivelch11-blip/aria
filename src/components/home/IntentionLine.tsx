import { useEffect, useState } from "react";
import * as metaRepo from "../../db/repositories/meta";
import { formatLocalDateKey } from "../../lib/dateTime";

type SaveStatus = "idle" | "saving" | "saved" | "load-error" | "save-error";

export function IntentionLine() {
  const [intention, setIntention] = useState("");
  const [lastSaved, setLastSaved] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const value = await metaRepo.getMeta("daily-intention");
        const today = formatLocalDateKey();
        const data = value
          ? (JSON.parse(value) as { date?: unknown; text?: unknown })
          : null;
        const text =
          data?.date === today && typeof data.text === "string"
            ? data.text
            : "";
        setIntention(text);
        setLastSaved(text);
      } catch {
        setStatus("load-error");
        setMessage("Couldn't load focus.");
      } finally {
        setLoaded(true);
      }
    };

    void load();
  }, []);

  const save = async (text: string) => {
    if (text === lastSaved) return;

    setStatus("saving");
    setMessage("Saving\u2026");
    try {
      const today = formatLocalDateKey();
      await metaRepo.setMeta(
        "daily-intention",
        JSON.stringify({ date: today, text }),
      );
      setLastSaved(text);
      setStatus("saved");
      setMessage("Saved");
    } catch {
      setStatus("save-error");
      setMessage("Couldn't save focus.");
    }
  };

  if (!loaded) {
    return (
      <div
        className="pb-2 text-sm text-text-tertiary"
        // biome-ignore lint/a11y/useSemanticElements: this is a live-region loading announcement, not a form <output>.
        role="status"
        aria-live="polite"
      >
        Loading focus…
      </div>
    );
  }

  return (
    <div className="pb-2">
      <label
        className="mb-1 block text-xs font-medium uppercase tracking-wide text-text-tertiary"
        htmlFor="daily-focus"
      >
        Today's focus
      </label>
      <input
        id="daily-focus"
        type="text"
        value={intention}
        onChange={(event) => {
          setIntention(event.target.value);
          if (status !== "idle") {
            setStatus("idle");
            setMessage("");
          }
        }}
        onBlur={() => void save(intention)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        placeholder="What matters today?"
        className="w-full bg-transparent font-serif text-xl text-text placeholder:text-text-tertiary focus:outline-none"
      />
      <p
        aria-live={status === "save-error" ? "assertive" : "polite"}
        role={status === "save-error" ? "alert" : "status"}
        className="mt-1 min-h-4 text-xs text-text-tertiary"
      >
        {message}
      </p>
    </div>
  );
}
