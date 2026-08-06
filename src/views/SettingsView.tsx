import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import {
  Calendar,
  CloudRain,
  Database,
  Download,
  Info,
  Keyboard,
  Moon,
  Power,
  Sun,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PageContainer, PageHeader } from "../components/layout/PageContainer";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { LoadErrorNotice } from "../components/ui/LoadErrorNotice";
import * as metaRepo from "../db/repositories/meta";
import {
  authenticateGoogleCalendar,
  isGoogleCalendarAuthenticated,
  isGoogleCalendarConfigured,
  signOutGoogleCalendar,
} from "../lib/calendar/googleCalendar";
import { exportAllData, importAllData } from "../lib/dataExport";
import { getActiveCaptureHotkey, registerCaptureHotkey } from "../lib/hotkey";
import { useAmbience } from "../stores/ambience";
import { useTheme } from "../stores/theme";

export function SettingsView() {
  const { theme, setTheme } = useTheme();
  const { mode: ambienceMode, setMode: setAmbienceMode } = useAmbience();
  const [hotkey, setHotkey] = useState("Ctrl+Shift+Space");
  const [testingHotkey, setTestingHotkey] = useState(false);
  const [hotkeyStatus, setHotkeyStatus] = useState<string | null>(null);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [launchOnStartup, setLaunchOnStartup] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settingsActionError, setSettingsActionError] = useState<string | null>(
    null,
  );
  const calendarConfigured = isGoogleCalendarConfigured();

  const loadSettings = useCallback(async () => {
    setLoadError(null);
    try {
      const savedHotkey = await metaRepo.getMeta("hotkey");
      if (savedHotkey) setHotkey(savedHotkey);
      setCalendarConnected(
        calendarConfigured && (await isGoogleCalendarAuthenticated()),
      );
      try {
        setLaunchOnStartup(Boolean(await isEnabled()));
      } catch {
        const startup = await metaRepo.getMeta("launch-on-startup");
        setLaunchOnStartup(startup === "true");
      }
    } catch {
      setLoadError("Some settings couldn't be loaded. You can retry safely.");
    }
  }, [calendarConfigured]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const captureCleanupRef = useRef<(() => void) | null>(null);

  const stopHotkeyRecording = useCallback(() => {
    captureCleanupRef.current?.();
    captureCleanupRef.current = null;
    setTestingHotkey(false);
  }, []);

  useEffect(() => stopHotkeyRecording, [stopHotkeyRecording]);

  const handleHotkeyRecord = () => {
    if (captureCleanupRef.current) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") return stopHotkeyRecording();
      if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return;
      event.preventDefault();
      const parts = [
        event.ctrlKey && "Ctrl",
        event.shiftKey && "Shift",
        event.altKey && "Alt",
        event.key === " " ? "Space" : event.key.toUpperCase(),
      ].filter(Boolean) as string[];
      const nextHotkey = parts.join("+");
      stopHotkeyRecording();
      void registerCaptureHotkey(nextHotkey)
        .then(async (active) => {
          setHotkey(active);
          await metaRepo.setMeta("hotkey", active);
        })
        .catch(async () => {
          const active = await getActiveCaptureHotkey();
          setHotkey(active);
          await metaRepo.setMeta("hotkey", active);
          setHotkeyStatus(
            `That shortcut is unavailable. Active shortcut: ${active}.`,
          );
          window.setTimeout(() => setHotkeyStatus(null), 4_000);
        });
    };
    window.addEventListener("keydown", handler);
    captureCleanupRef.current = () =>
      window.removeEventListener("keydown", handler);
    setTestingHotkey(true);
  };

  const handleCalendarDisconnect = async () => {
    await signOutGoogleCalendar();
    setCalendarConnected(false);
  };

  const handleStartupToggle = async (value: boolean) => {
    const previous = launchOnStartup;
    try {
      setSettingsActionError(null);
      if (value) await enable();
      else await disable();
      setLaunchOnStartup(value);
      await metaRepo.setMeta("launch-on-startup", value ? "true" : "false");
    } catch {
      setLaunchOnStartup(previous);
      setSettingsActionError("Couldn't change the startup setting.");
    }
  };

  const handleExportData = async () => {
    setExportStatus("Exporting...");
    try {
      const path = await exportAllData();
      setExportStatus(path ? "Backup saved." : "Export cancelled.");
    } catch (exportError) {
      setExportStatus(`Export failed: ${exportError}`);
    }
    setTimeout(() => setExportStatus(null), 4000);
  };

  const handleImportData = async () => {
    setImportStatus("Restoring...");
    try {
      const restored = await importAllData();
      setImportStatus(
        restored
          ? "Backup restored. Restart Aria to reload all views."
          : "Restore cancelled.",
      );
    } catch (importError) {
      setImportStatus(`Restore failed: ${importError}`);
    }
    setTimeout(() => setImportStatus(null), 6000);
  };

  return (
    <PageContainer>
      <PageHeader title="Settings" />

      {loadError ? (
        <LoadErrorNotice
          message={loadError}
          onRetry={() => void loadSettings()}
        />
      ) : (
        <>
          {settingsActionError && (
            <p role="alert" className="text-sm text-danger motion-fade-in">
              {settingsActionError}
            </p>
          )}
          <Card variant="panel" padding="none" className="overflow-hidden">
            <section aria-labelledby="settings-appearance" className="p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  {theme === "dark" ? (
                    <Moon
                      className="mt-0.5 text-text-secondary"
                      size={18}
                      strokeWidth={1.5}
                    />
                  ) : (
                    <Sun
                      className="mt-0.5 text-text-secondary"
                      size={18}
                      strokeWidth={1.5}
                    />
                  )}
                  <div>
                    <h3
                      id="settings-appearance"
                      className="font-sans text-sm font-semibold text-text"
                    >
                      Appearance
                    </h3>
                    <p className="mt-1 text-xs text-text-secondary">
                      Choose the application color theme.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={theme === "dark" ? "primary" : "secondary"}
                    onClick={() => setTheme("dark")}
                  >
                    Dark
                  </Button>
                  <Button
                    variant={theme === "light" ? "primary" : "secondary"}
                    onClick={() => setTheme("light")}
                  >
                    Light
                  </Button>
                </div>
              </div>
              <div className="mt-5 flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <CloudRain
                    className="mt-0.5 text-text-secondary"
                    size={18}
                    strokeWidth={1.5}
                  />
                  <div>
                    <p className="font-sans text-sm font-semibold text-text">
                      Ambience
                    </p>
                    <p className="mt-1 text-xs text-text-secondary">
                      A quiet window onto a rainy forest, behind your work.
                    </p>
                  </div>
                </div>
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={ambienceMode === "rain"}
                    onChange={(event) =>
                      setAmbienceMode(event.target.checked ? "rain" : "off")
                    }
                    className="h-5 w-5 rounded-micro border-border accent-accent"
                  />
                  <span className="text-sm text-text">Rain on the window</span>
                </label>
              </div>
            </section>

            <section
              aria-labelledby="settings-capture"
              className="border-t border-border p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <Keyboard
                    className="mt-0.5 text-text-secondary"
                    size={18}
                    strokeWidth={1.5}
                  />
                  <div>
                    <h3
                      id="settings-capture"
                      className="font-sans text-sm font-semibold text-text"
                    >
                      Quick capture
                    </h3>
                    <p className="mt-1 text-xs text-text-secondary">
                      Open capture from anywhere with a keyboard shortcut.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="rounded-button border border-border bg-surface-elevated px-4 py-2">
                      <span className="font-mono text-sm text-text">
                        {hotkey}
                      </span>
                    </div>
                    <Button variant="secondary" onClick={handleHotkeyRecord}>
                      {testingHotkey ? "Press keys..." : "Change"}
                    </Button>
                  </div>
                  {hotkeyStatus && (
                    // biome-ignore lint/a11y/useSemanticElements: this is a live-region status announcement, not a form <output>.
                    <span role="status" className="text-xs text-text-tertiary motion-fade-in">
                      {hotkeyStatus}
                    </span>
                  )}
                </div>
              </div>
            </section>

            <section
              aria-labelledby="settings-calendar"
              className="border-t border-border p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <Calendar
                    className="mt-0.5 text-text-secondary"
                    size={18}
                    strokeWidth={1.5}
                  />
                  <div>
                    <h3
                      id="settings-calendar"
                      className="font-sans text-sm font-semibold text-text"
                    >
                      Calendar
                    </h3>
                    <p className="mt-1 text-xs text-text-secondary">
                      Read events from Google Calendar.
                    </p>
                  </div>
                </div>
                {calendarConnected ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm text-success">
                      Connected (read-only)
                    </span>
                    <Button variant="ghost" onClick={handleCalendarDisconnect}>
                      Disconnect
                    </Button>
                  </div>
                ) : calendarConfigured ? (
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      try {
                        const success = await authenticateGoogleCalendar();
                        if (success) setCalendarConnected(true);
                        else
                          setSettingsActionError(
                            "Couldn't connect Google Calendar.",
                          );
                      } catch {
                        setSettingsActionError(
                          "Couldn't connect Google Calendar.",
                        );
                      }
                    }}
                  >
                    Connect Calendar
                  </Button>
                ) : (
                  <span className="text-sm text-text-tertiary">
                    Not configured — missing VITE_GOOGLE_CLIENT_ID
                  </span>
                )}
              </div>
            </section>

            <section
              aria-labelledby="settings-startup"
              className="border-t border-border p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <Power
                    className="mt-0.5 text-text-secondary"
                    size={18}
                    strokeWidth={1.5}
                  />
                  <div>
                    <h3
                      id="settings-startup"
                      className="font-sans text-sm font-semibold text-text"
                    >
                      Startup
                    </h3>
                    <p className="mt-1 text-xs text-text-secondary">
                      Control whether Aria opens when Windows starts.
                    </p>
                  </div>
                </div>
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={launchOnStartup}
                    onChange={(event) =>
                      handleStartupToggle(event.target.checked)
                    }
                    className="h-5 w-5 rounded-micro border-border accent-accent"
                  />
                  <span className="text-sm text-text">
                    Launch Aria on Windows startup
                  </span>
                </label>
              </div>
            </section>

            <section
              aria-labelledby="settings-data"
              className="border-t border-border p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <Database
                    className="mt-0.5 text-text-secondary"
                    size={18}
                    strokeWidth={1.5}
                  />
                  <div>
                    <h3
                      id="settings-data"
                      className="font-sans text-sm font-semibold text-text"
                    >
                      Data
                    </h3>
                    <p className="mt-1 max-w-md text-xs text-text-secondary">
                      All your data is stored locally in a single SQLite file.
                      No cloud, no telemetry.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <Button variant="secondary" onClick={handleExportData}>
                    <Download size={14} strokeWidth={1.5} /> Export data
                    (backup)
                  </Button>
                  {exportStatus && (
                    // biome-ignore lint/a11y/useSemanticElements: this is a live-region status announcement, not a form <output>.
                    <span role="status" className="text-xs text-text-tertiary motion-fade-in">
                      {exportStatus}
                    </span>
                  )}
                  <Button variant="secondary" onClick={handleImportData}>
                    <Upload size={14} strokeWidth={1.5} /> Import data (restore)
                  </Button>
                  {importStatus && (
                    // biome-ignore lint/a11y/useSemanticElements: this is a live-region status announcement, not a form <output>.
                    <span role="status" className="text-xs text-text-tertiary motion-fade-in">
                      {importStatus}
                    </span>
                  )}
                </div>
              </div>
            </section>

            <section
              aria-labelledby="settings-about"
              className="border-t border-border p-5"
            >
              <div className="flex items-start gap-3">
                <Info
                  className="mt-0.5 text-text-secondary"
                  size={18}
                  strokeWidth={1.5}
                />
                <div>
                  <h3
                    id="settings-about"
                    className="font-sans text-sm font-semibold text-text"
                  >
                    About
                  </h3>
                  <div className="mt-2 space-y-1 text-sm text-text-secondary">
                    <p>
                      <span className="font-medium text-text">Aria</span> v0.1.0
                    </p>
                    <p>MIT Licensed — Open Source</p>
                    <p>A calm space for your goals, tasks, and thoughts.</p>
                    <p className="text-xs text-text-tertiary">
                      Built with Tauri, React, and Tailwind CSS.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </Card>
        </>
      )}
    </PageContainer>
  );
}
