import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AmbienceProvider } from "../../stores/ambience";
import { ThemeProvider } from "../../stores/theme";
import { AppShell } from "./AppShell";

function renderShell() {
  return render(
    <ThemeProvider>
      <AmbienceProvider>
        <AppShell sidebar={<aside>Sidebar</aside>}>
          <div>Content</div>
        </AppShell>
      </AmbienceProvider>
    </ThemeProvider>,
  );
}

describe("AppShell", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("uses the required responsive main padding", () => {
    renderShell();

    const main = screen.getByRole("main");
    expect(main).toHaveClass("min-w-0", "p-4", "lg:p-6", "xl:p-8");
    expect(main).not.toHaveClass("p-8");
  });

  it("hosts no ambience pane while ambience is off", () => {
    localStorage.setItem("aria-ambience", "off");
    renderShell();
    expect(screen.queryByTestId("ambience-rain")).toBeNull();
  });

  it("hosts the ambience pane behind a z-10 content wrapper when rain is on", () => {
    localStorage.setItem("aria-ambience", "rain");
    renderShell();

    // In jsdom WebGL2 is unavailable, so the component falls back to <img>.
    // Either way the outer wrapper carries the aria-hidden attribute.
    const pane = screen.getByTestId("ambience-rain");
    expect(pane).toHaveAttribute("aria-hidden", "true");

    const main = screen.getByRole("main");
    const wrapper = main.parentElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper).toHaveClass("relative", "z-10");
  });
});
