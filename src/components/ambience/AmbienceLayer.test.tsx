import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AmbienceProvider } from "../../stores/ambience";
import { ThemeProvider } from "../../stores/theme";
import { AmbienceLayer } from "./AmbienceLayer";

function renderLayer() {
  return render(
    <ThemeProvider>
      <AmbienceProvider>
        <AmbienceLayer />
      </AmbienceProvider>
    </ThemeProvider>,
  );
}

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

describe("AmbienceLayer", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    // biome-ignore lint/performance/noDelete: test-only cleanup of a per-test stub
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("renders nothing while ambience is off", () => {
    localStorage.setItem("aria-ambience", "off");
    const { container } = renderLayer();
    expect(container.firstChild).toBeNull();
  });

  it("mounts a decorative, pointer-transparent wrapper when rain is on", () => {
    localStorage.setItem("aria-ambience", "rain");
    renderLayer();
    const wrapper = screen.getByTestId("ambience-rain");
    expect(wrapper.tagName).toBe("DIV");
    expect(wrapper).toHaveAttribute("aria-hidden", "true");
    expect(wrapper).toHaveClass("pointer-events-none");
  });

  it("falls back to the dark backdrop image when WebGL2 is unavailable", () => {
    localStorage.setItem("aria-ambience", "rain");
    localStorage.setItem("aria-theme", "dark");
    renderLayer();
    const img = screen.getByTestId("ambience-rain-still");
    expect(img).toHaveAttribute("src", "/ambience/rain-dark.webp");
  });

  it("falls back to the light backdrop image when WebGL2 is unavailable", () => {
    localStorage.setItem("aria-ambience", "rain");
    localStorage.setItem("aria-theme", "light");
    renderLayer();
    const img = screen.getByTestId("ambience-rain-still");
    expect(img).toHaveAttribute("src", "/ambience/rain-light.webp");
  });

  it("renders the dark-theme scrim value", () => {
    localStorage.setItem("aria-ambience", "rain");
    localStorage.setItem("aria-theme", "dark");
    renderLayer();
    const scrim = screen.getByTestId("ambience-scrim");
    expect(scrim.style.backgroundColor).toBe("rgba(23, 25, 23, 0.42)");
  });

  it("renders the light-theme scrim value", () => {
    localStorage.setItem("aria-ambience", "rain");
    localStorage.setItem("aria-theme", "light");
    renderLayer();
    const scrim = screen.getByTestId("ambience-scrim");
    expect(scrim.style.backgroundColor).toBe("rgba(245, 243, 241, 0.38)");
  });

  it("renders the still image fallback when prefers-reduced-motion is set", () => {
    mockReducedMotion(true);
    localStorage.setItem("aria-ambience", "rain");
    localStorage.setItem("aria-theme", "dark");
    renderLayer();
    const wrapper = screen.getByTestId("ambience-rain");
    const img = within(wrapper).getByTestId("ambience-rain-still");
    expect(img).toHaveAttribute("src", "/ambience/rain-dark.webp");
  });
});
