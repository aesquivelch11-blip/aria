import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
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

describe("AmbienceLayer", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders nothing while ambience is off", () => {
    localStorage.setItem("aria-ambience", "off");
    const { container } = renderLayer();
    expect(container.firstChild).toBeNull();
  });

  it("mounts a decorative, pointer-transparent canvas when rain is on", () => {
    localStorage.setItem("aria-ambience", "rain");
    const { container } = renderLayer();
    const canvas = container.querySelector("canvas");
    expect(canvas).not.toBeNull();
    expect(canvas).toHaveAttribute("aria-hidden", "true");
    expect(canvas).toHaveClass("pointer-events-none");
  });
});
