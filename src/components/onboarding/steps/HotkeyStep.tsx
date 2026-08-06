import { Keyboard } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import * as metaRepo from "../../../db/repositories/meta";
import {
  getActiveCaptureHotkey,
  registerCaptureHotkey,
} from "../../../lib/hotkey";
import { Button } from "../../ui/Button";

interface HotkeyStepProps {
  onComplete: () => void;
}

export function HotkeyStep({ onComplete }: HotkeyStepProps) {
  const [hotkey, setHotkey] = useState("Ctrl+Shift+Space");
  const [testing, setTesting] = useState(false);
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!testing) return;
      e.preventDefault();
      const parts: string[] = [];
      if (e.ctrlKey) parts.push("Ctrl");
      if (e.shiftKey) parts.push("Shift");
      if (e.altKey) parts.push("Alt");
      if (
        e.key !== "Control" &&
        e.key !== "Shift" &&
        e.key !== "Alt" &&
        e.key !== "Meta"
      ) {
        parts.push(e.key === " " ? "Space" : e.key.toUpperCase());
        setHotkey(parts.join("+"));
        setTesting(false);
      }
    },
    [testing],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const saveHotkey = async () => {
    try {
      const active = await registerCaptureHotkey(hotkey);
      await metaRepo.setMeta("hotkey", active);
    } catch (error) {
      // Onboarding must not dead-end on a bad hotkey — persist the actual active shortcut.
      console.error(
        "Couldn't register the capture hotkey during onboarding",
        error,
      );
      try {
        const active = await getActiveCaptureHotkey();
        await metaRepo.setMeta("hotkey", active);
      } catch {
        /* best-effort */
      }
    }
    onComplete();
  };

  return (
    <div className="text-center">
      <Keyboard
        size={32}
        strokeWidth={1.5}
        className="mx-auto mb-4 text-accent"
      />
      <h2 className="mb-2 text-2xl font-semibold text-text">
        Set your quick-capture hotkey
      </h2>
      <p className="mb-6 text-sm text-text-secondary">
        Press this from anywhere to capture a thought instantly.
      </p>

      <div className="mb-6">
        <div className="mb-2 inline-flex items-center gap-2 rounded-card border border-border bg-surface px-6 py-3">
          <span className="font-mono text-lg text-text">{hotkey}</span>
        </div>
        <div>
          <Button variant="secondary" onClick={() => setTesting(true)}>
            {testing ? "Press keys..." : "Change hotkey"}
          </Button>
        </div>
      </div>

      <Button onClick={saveHotkey}>Finish Setup</Button>
    </div>
  );
}
