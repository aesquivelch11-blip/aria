import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, useTheme } from "../../../stores/theme";
import { ThemeStep } from "./ThemeStep";

// ponytail: vitest strips import.meta.url, resolve from project root instead
const themeStepSource = readFileSync(
  resolve(process.cwd(), "src/components/onboarding/steps/ThemeStep.tsx"),
  "utf8",
);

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

  it("renders both previews from scoped semantic tokens", () => {
    const { container } = renderWithTheme();
    const darkPreview = container.querySelector('[data-theme-preview="dark"]');
    const lightPreview = container.querySelector(
      '[data-theme-preview="light"]',
    );

    expect(darkPreview).toHaveClass("bg-bg");
    expect(lightPreview).toHaveClass("bg-bg");
    expect(darkPreview?.querySelector(".bg-border")).not.toBeNull();
    expect(darkPreview?.querySelector(".bg-accent")).not.toBeNull();
    expect(lightPreview?.querySelector(".bg-border")).not.toBeNull();
    expect(lightPreview?.querySelector(".bg-accent")).not.toBeNull();
  });

  it("contains no literal preview colors", () => {
    expect(themeStepSource).not.toMatch(/#[0-9a-f]{6}/i);
  });
});
