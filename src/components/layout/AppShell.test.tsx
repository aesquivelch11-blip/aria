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

  it("hosts no ambience canvas while ambience is off", () => {
    localStorage.setItem("aria-ambience", "off");
    const { container } = renderShell();
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("hosts the ambience canvas behind a z-10 content wrapper when rain is on", () => {
    localStorage.setItem("aria-ambience", "rain");
    const { container } = renderShell();

    const canvas = container.querySelector("canvas");
    expect(canvas).not.toBeNull();
    expect(canvas).toHaveAttribute("aria-hidden", "true");

    const main = screen.getByRole("main");
    const wrapper = main.parentElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper).toHaveClass("relative", "z-10");
  });
});
