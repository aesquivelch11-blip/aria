import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AmbienceProvider, useAmbience } from "./ambience";

function Probe() {
  const { mode, setMode } = useAmbience();
  return (
    <button type="button" onClick={() => setMode(mode === "rain" ? "off" : "rain")}>
      {mode}
    </button>
  );
}

describe("ambience store", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to off", () => {
    render(
      <AmbienceProvider>
        <Probe />
      </AmbienceProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("off");
  });

  it("persists the chosen mode", () => {
    render(
      <AmbienceProvider>
        <Probe />
      </AmbienceProvider>,
    );
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toHaveTextContent("rain");
    expect(localStorage.getItem("aria-ambience")).toBe("rain");
  });

  it("restores a saved mode", () => {
    localStorage.setItem("aria-ambience", "rain");
    render(
      <AmbienceProvider>
        <Probe />
      </AmbienceProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("rain");
  });
});
