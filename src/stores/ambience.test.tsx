import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AmbienceProvider, useAmbience } from "./ambience";

function Probe() {
  const { mode, setMode } = useAmbience();
  return (
    <button
      type="button"
      onClick={() => setMode(mode === "rain" ? "off" : "rain")}
    >
      {mode}
    </button>
  );
}

describe("ambience store", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults to rain when nothing is stored", () => {
    localStorage.removeItem("aria-ambience");
    render(
      <AmbienceProvider>
        <Probe />
      </AmbienceProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("rain");
  });

  it("respects a stored explicit off", () => {
    localStorage.setItem("aria-ambience", "off");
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
    expect(screen.getByRole("button")).toHaveTextContent("rain");
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toHaveTextContent("off");
    expect(localStorage.getItem("aria-ambience")).toBe("off");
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
