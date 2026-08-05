import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockIsTauri, mockSetTheme } = vi.hoisted(() => ({
  mockIsTauri: vi.fn(),
  mockSetTheme: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: mockIsTauri,
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ setTheme: mockSetTheme }),
}));

import { ThemeProvider, useTheme } from "./theme";

function ThemeControls() {
  const { theme, setTheme } = useTheme();
  return (
    <>
      <output aria-label="Current theme">{theme}</output>
      <button type="button" onClick={() => setTheme("light")}>
        Use light
      </button>
    </>
  );
}

function renderTheme() {
  return render(
    <ThemeProvider>
      <ThemeControls />
    </ThemeProvider>,
  );
}

describe("ThemeProvider native window synchronization", () => {
  beforeEach(() => {
    localStorage.clear();
    mockIsTauri.mockReset();
    mockSetTheme.mockReset();
    mockSetTheme.mockResolvedValue(undefined);
  });

  it("does not call native window APIs in a browser runtime", async () => {
    localStorage.setItem("aria-theme", "dark");
    mockIsTauri.mockReturnValue(false);

    renderTheme();

    await waitFor(() =>
      expect(document.documentElement).toHaveAttribute("data-theme", "dark"),
    );
    expect(mockSetTheme).not.toHaveBeenCalled();
  });

  it("sets the native window theme on startup and on an explicit theme change", async () => {
    localStorage.setItem("aria-theme", "dark");
    mockIsTauri.mockReturnValue(true);

    renderTheme();

    await waitFor(() => expect(mockSetTheme).toHaveBeenCalledWith("dark"));
    fireEvent.click(screen.getByRole("button", { name: "Use light" }));
    await waitFor(() => expect(mockSetTheme).toHaveBeenLastCalledWith("light"));
    expect(screen.getByRole("status", { name: "Current theme" })).toHaveTextContent(
      "light",
    );
  });
});
