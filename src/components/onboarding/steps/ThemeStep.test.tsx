import { render, screen, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, useTheme } from "../../../stores/theme";
import { ThemeStep } from "./ThemeStep";

function renderWithTheme() {
  return render(
    <ThemeProvider>
      <ThemeStep onNext={vi.fn()} />
    </ThemeProvider>,
  );
}

describe("ThemeStep ARIA", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("aria-theme", "dark");
  });

  it("has a radiogroup named Theme with radio buttons", () => {
    renderWithTheme();
    const group = screen.getByRole("radiogroup", { name: "Theme" });
    expect(group).toBeInTheDocument();

    const options = screen.getAllByRole("radio");
    expect(options).toHaveLength(2);
  });

  it("sets aria-checked correctly based on selected theme", () => {
    renderWithTheme();
    const darkRadio = screen.getByRole("radio", { name: /Dark/ });
    const lightRadio = screen.getByRole("radio", { name: /Light/ });

    expect(darkRadio).toHaveAttribute("aria-checked", "true");
    expect(lightRadio).toHaveAttribute("aria-checked", "false");

    fireEvent.click(lightRadio);

    expect(darkRadio).toHaveAttribute("aria-checked", "false");
    expect(lightRadio).toHaveAttribute("aria-checked", "true");
  });

  it("offers the ambience opt-out, checked by default", () => {
    localStorage.removeItem("aria-ambience");
    renderWithTheme();
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toBeChecked();
  });
});
