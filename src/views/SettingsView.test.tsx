import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AmbienceProvider } from "../stores/ambience";
import { ThemeProvider } from "../stores/theme";
import { SettingsView } from "./SettingsView";

const mocks = vi.hoisted(() => ({
  getMeta: vi.fn(),
  setMeta: vi.fn(),
  isGoogleCalendarConfigured: vi.fn(),
  isGoogleCalendarAuthenticated: vi.fn(),
  authenticateGoogleCalendar: vi.fn(),
  signOutGoogleCalendar: vi.fn(),
  open: vi.fn(),
  exportAllData: vi.fn(),
  importAllData: vi.fn(),
  autostartEnable: vi.fn(),
  autostartDisable: vi.fn(),
  autostartIsEnabled: vi.fn(),
  registerCaptureHotkey: vi.fn(),
  getActiveCaptureHotkey: vi.fn(),
}));

vi.mock("../db/repositories/meta", () => ({
  getMeta: mocks.getMeta,
  setMeta: mocks.setMeta,
}));

vi.mock("../lib/calendar/googleCalendar", () => ({
  isGoogleCalendarConfigured: mocks.isGoogleCalendarConfigured,
  isGoogleCalendarAuthenticated: mocks.isGoogleCalendarAuthenticated,
  authenticateGoogleCalendar: mocks.authenticateGoogleCalendar,
  signOutGoogleCalendar: mocks.signOutGoogleCalendar,
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: mocks.open,
}));

vi.mock("../lib/dataExport", () => ({
  exportAllData: mocks.exportAllData,
  importAllData: mocks.importAllData,
}));

vi.mock("@tauri-apps/plugin-autostart", () => ({
  enable: mocks.autostartEnable,
  disable: mocks.autostartDisable,
  isEnabled: mocks.autostartIsEnabled,
}));

vi.mock("../lib/hotkey", () => ({
  registerCaptureHotkey: mocks.registerCaptureHotkey,
  getActiveCaptureHotkey: mocks.getActiveCaptureHotkey,
  applySavedHotkey: vi.fn(),
  DEFAULT_HOTKEY: "Ctrl+Shift+Space",
}));

function renderSettings() {
  return render(
    <ThemeProvider>
      <AmbienceProvider>
        <SettingsView />
      </AmbienceProvider>
    </ThemeProvider>,
  );
}

describe("SettingsView", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("aria-theme", "dark");
    mocks.getMeta.mockReset();
    mocks.setMeta.mockReset();
    mocks.isGoogleCalendarAuthenticated.mockReset();
    mocks.authenticateGoogleCalendar.mockReset();
    mocks.signOutGoogleCalendar.mockReset();
    mocks.open.mockReset();
    mocks.exportAllData.mockReset();
    mocks.exportAllData.mockResolvedValue("C:/backups/aria-backup.json");
    mocks.importAllData.mockReset();
    mocks.importAllData.mockResolvedValue(true);
    mocks.autostartEnable.mockReset();
    mocks.autostartDisable.mockReset();
    mocks.autostartIsEnabled.mockReset();
    mocks.autostartEnable.mockResolvedValue(undefined);
    mocks.autostartDisable.mockResolvedValue(undefined);
    mocks.autostartIsEnabled.mockResolvedValue(false);
    mocks.registerCaptureHotkey.mockReset();
    mocks.registerCaptureHotkey.mockImplementation((s: string) =>
      Promise.resolve(s),
    );
    mocks.getActiveCaptureHotkey.mockReset();
    mocks.getActiveCaptureHotkey.mockResolvedValue("Ctrl+Shift+Space");
    mocks.getMeta.mockImplementation(async (key: string) => {
      if (key === "hotkey") return "Ctrl+Shift+Space";
      if (key === "launch-on-startup") return "false";
      return null;
    });
    mocks.isGoogleCalendarConfigured.mockReturnValue(true);
    mocks.isGoogleCalendarAuthenticated.mockResolvedValue(false);
    mocks.authenticateGoogleCalendar.mockResolvedValue(true);
    mocks.signOutGoogleCalendar.mockResolvedValue(undefined);
    mocks.setMeta.mockResolvedValue(undefined);
  });

  it("renders one grouped surface with six named semantic sections", async () => {
    const { container } = renderSettings();

    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );
    expect(container.querySelectorAll("section")).toHaveLength(6);
    expect(
      screen.getByRole("region", { name: "Appearance" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Quick capture" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Calendar" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Startup" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Data" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "About" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dark" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Light" })).toBeInTheDocument();
    expect(screen.queryByText("Warm Dark")).not.toBeInTheDocument();
    expect(screen.queryByText("Warm Light")).not.toBeInTheDocument();
  });

  it("preserves theme, startup, and calendar controls", async () => {
    renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Light" }));
    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute("data-theme", "light");
    });

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Launch Aria on Windows startup" }),
    );
    await waitFor(() => expect(mocks.autostartEnable).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(mocks.setMeta).toHaveBeenCalledWith("launch-on-startup", "true"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Connect Calendar" }));
    await waitFor(() =>
      expect(mocks.authenticateGoogleCalendar).toHaveBeenCalled(),
    );
    expect(
      await screen.findByText("Connected (read-only)"),
    ).toBeInTheDocument();
  });

  it("exports a backup and reports the result", async () => {
    renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /Export data/ }));

    await waitFor(() => expect(mocks.exportAllData).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Backup saved.")).toBeInTheDocument();
  });

  it("toggles the rain ambience", async () => {
    localStorage.setItem("aria-ambience", "off");
    renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );

    const toggle = screen.getByRole("checkbox", { name: "Rain on the window" });
    expect(toggle).not.toBeChecked();

    fireEvent.click(toggle);
    expect(toggle).toBeChecked();
    expect(localStorage.getItem("aria-ambience")).toBe("rain");

    fireEvent.click(toggle);
    expect(toggle).not.toBeChecked();
    expect(localStorage.getItem("aria-ambience")).toBe("off");
  });

  it("registers a newly recorded hotkey and persists it", async () => {
    renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.keyDown(window, { key: "K", ctrlKey: true, altKey: true });

    await waitFor(() =>
      expect(mocks.registerCaptureHotkey).toHaveBeenCalledWith("Ctrl+Alt+K"),
    );
    await waitFor(() =>
      expect(mocks.setMeta).toHaveBeenCalledWith("hotkey", "Ctrl+Alt+K"),
    );
    expect(screen.getByText("Ctrl+Alt+K")).toBeInTheDocument();
  });

  it("reverts the hotkey when registration fails", async () => {
    mocks.registerCaptureHotkey.mockRejectedValue(new Error("taken"));
    mocks.getActiveCaptureHotkey.mockResolvedValue("Ctrl+Shift+Space");
    renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.keyDown(window, { key: "K", ctrlKey: true, altKey: true });

    await waitFor(() =>
      expect(mocks.getActiveCaptureHotkey).toHaveBeenCalled(),
    );
    expect(
      await screen.findByText(
        "That shortcut is unavailable. Active shortcut: Ctrl+Shift+Space.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Ctrl+Shift+Space")).toBeInTheDocument();
  });

  it("restores a backup and reports the result", async () => {
    renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /Import data/ }));

    await waitFor(() => expect(mocks.importAllData).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText(
        "Backup restored. Restart Aria to reload all views.",
      ),
    ).toBeInTheDocument();
  });

  it("reports a cancelled restore", async () => {
    mocks.importAllData.mockResolvedValue(false);
    renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /Import data/ }));

    expect(await screen.findByText("Restore cancelled.")).toBeInTheDocument();
  });

  it("shows Calendar as not configured without offering a broken Connect action", async () => {
    mocks.isGoogleCalendarConfigured.mockReturnValue(false);
    renderSettings();

    expect(
      await screen.findByText(
        /Not configured.*missing.*VITE_GOOGLE_CLIENT_ID/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Connect Calendar" }),
    ).not.toBeInTheDocument();
    expect(mocks.isGoogleCalendarAuthenticated).not.toHaveBeenCalled();
  });

  it("removes the capture listener when unmounted before a key completes capture", async () => {
    const remove = vi.spyOn(window, "removeEventListener");
    const { unmount } = renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    unmount();
    expect(remove).toHaveBeenCalledWith("keydown", expect.any(Function));
  });

  it("does not register a second listener while recording", async () => {
    const addListener = vi.spyOn(window, "addEventListener");
    renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.click(screen.getByRole("button", { name: /press keys/i }));
    const keydownCalls = addListener.mock.calls.filter(
      ([type]) => type === "keydown",
    );
    expect(keydownCalls).toHaveLength(1);
  });
});

describe("SettingsView error handling", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("aria-theme", "dark");
    mocks.getMeta.mockReset();
    mocks.setMeta.mockReset();
    mocks.isGoogleCalendarConfigured.mockReturnValue(true);
    mocks.isGoogleCalendarAuthenticated.mockReset();
    mocks.autostartIsEnabled.mockReset();
    mocks.autostartEnable.mockReset();
    mocks.autostartDisable.mockReset();
    mocks.authenticateGoogleCalendar.mockReset();
    mocks.setMeta.mockResolvedValue(undefined);
  });

  it("shows Some settings couldn't be loaded with Retry on initial load rejection", async () => {
    mocks.isGoogleCalendarAuthenticated.mockRejectedValue(new Error("fail"));

    renderSettings();

    expect(
      await screen.findByText(
        "Some settings couldn't be loaded. You can retry safely.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("shows Couldn't connect Google Calendar on calendar connect rejection", async () => {
    mocks.isGoogleCalendarAuthenticated.mockResolvedValue(false);
    mocks.authenticateGoogleCalendar.mockRejectedValue(new Error("fail"));

    renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Connect Calendar" }));

    expect(
      await screen.findByText("Couldn't connect Google Calendar."),
    ).toBeInTheDocument();
  });

  it("restores previous startup checkbox state and shows error on toggle rejection", async () => {
    mocks.isGoogleCalendarAuthenticated.mockResolvedValue(false);
    mocks.autostartIsEnabled.mockResolvedValue(false);
    mocks.autostartEnable.mockRejectedValue(new Error("fail"));

    renderSettings();
    await waitFor(() =>
      expect(mocks.isGoogleCalendarAuthenticated).toHaveBeenCalled(),
    );

    const checkbox = screen.getByRole("checkbox", {
      name: "Launch Aria on Windows startup",
    });
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);

    await waitFor(() => {
      expect(
        screen.getByText("Couldn't change the startup setting."),
      ).toBeInTheDocument();
    });
    expect(checkbox).not.toBeChecked();
  });

  it("keeps the startup checkbox controlled when isEnabled resolves undefined", async () => {
    mocks.isGoogleCalendarAuthenticated.mockResolvedValue(false);
    mocks.getMeta.mockResolvedValue(null);
    mocks.autostartIsEnabled.mockResolvedValue(undefined);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      renderSettings();
      await waitFor(() => expect(mocks.autostartIsEnabled).toHaveBeenCalled());

      const checkbox = screen.getByRole("checkbox", {
        name: "Launch Aria on Windows startup",
      });
      expect(checkbox).not.toBeChecked();
      const printed = errorSpy.mock.calls.flat().map(String).join(" ");
      expect(printed).not.toContain(
        "changing a controlled input to be uncontrolled",
      );
    } finally {
      errorSpy.mockRestore();
    }
  });
});
