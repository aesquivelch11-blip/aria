import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AmbienceProvider } from "../../stores/ambience";
import { Sidebar } from "./Sidebar";

vi.mock("../ui/ThemeToggle", () => ({
  ThemeToggle: () => <button type="button" aria-label="Toggle theme">Theme</button>,
}));

describe("Sidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("is a 64px rail when no preference is stored and every nav button is accessible by name", () => {
    render(
      <AmbienceProvider>
        <Sidebar activeView="home" onNavigate={vi.fn()} />
      </AmbienceProvider>,
    );

    const navigation = screen.getByRole("navigation", { name: "Primary" });
    expect(navigation).toHaveClass("w-16");

    const buttons = [
      "Home",
      "Goals",
      "Projects",
      "Tasks",
      "Notes",
      "Calendar",
      "Settings",
    ];
    for (const name of buttons) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("exposes the Aria brand without owning the page heading", () => {
    render(
      <AmbienceProvider>
        <Sidebar activeView="home" onNavigate={vi.fn()} />
      </AmbienceProvider>,
    );
    expect(screen.queryByRole("heading", { level: 1, name: "Aria" })).not.toBeInTheDocument();
    expect(screen.getByText("Aria")).toBeInTheDocument();
  });

  it("shows toggle button with aria-expanded=false; clicking it toggles labels and persists expanded=true", () => {
    render(
      <AmbienceProvider>
        <Sidebar activeView="home" onNavigate={vi.fn()} />
      </AmbienceProvider>,
    );

    const toggle = screen.getByRole("button", {
      name: "Show navigation labels",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Hide navigation labels" })).toBe(
      toggle,
    );
    expect(localStorage.getItem("aria-sidebar-expanded")).toBe("true");
  });

  it("starts expanded when persisted preference is true", () => {
    localStorage.setItem("aria-sidebar-expanded", "true");
    render(
      <AmbienceProvider>
        <Sidebar activeView="home" onNavigate={vi.fn()} />
      </AmbienceProvider>,
    );

    expect(
      screen.getByRole("button", { name: "Hide navigation labels" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Home")).toBeInTheDocument();
    expect(screen.getByText("Goals")).toBeInTheDocument();
  });

  it("toggling expanded then collapsing persists false", () => {
    render(
      <AmbienceProvider>
        <Sidebar activeView="home" onNavigate={vi.fn()} />
      </AmbienceProvider>,
    );

    const toggle = screen.getByRole("button", {
      name: "Show navigation labels",
    });
    fireEvent.click(toggle);
    expect(localStorage.getItem("aria-sidebar-expanded")).toBe("true");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(localStorage.getItem("aria-sidebar-expanded")).toBe("false");
  });

  it("labels never appear from hover", () => {
    render(
      <AmbienceProvider>
        <Sidebar activeView="home" onNavigate={vi.fn()} />
      </AmbienceProvider>,
    );

    const nav = screen.getByRole("navigation", { name: "Primary" });
    const labels = nav.querySelectorAll(".motion-sidebar-label");

    // All labels must be visually hidden when collapsed
    for (const label of labels) {
      expect((label as HTMLElement).style.display).toBe("none");
    }
  });

  it("toggles rain ambience", () => {
    localStorage.removeItem("aria-ambience");
    render(
      <AmbienceProvider>
        <Sidebar activeView="home" onNavigate={() => {}} />
      </AmbienceProvider>,
    );
    const toggle = screen.getByRole("button", { name: "Rain ambience" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
  });
});
