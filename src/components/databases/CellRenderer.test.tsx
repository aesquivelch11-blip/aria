import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CellRenderer } from "./CellRenderer";

describe("CellRenderer empty values", () => {
  it("shows the existing dash by default", () => {
    render(<CellRenderer columnType="text" config="{}" value={null} />);
    expect(screen.getByText("—")).toBeVisible();
  });

  it("renders no visual placeholder when showEmpty is false", () => {
    const { container } = render(
      <CellRenderer
        columnType="text"
        config="{}"
        value={null}
        showEmpty={false}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});

describe("CellRenderer relation cells", () => {
  it("renders human titles when relationTitles is provided", () => {
    render(
      <CellRenderer
        columnType="relation"
        config="{}"
        value={JSON.stringify([{ entity_type: "task", entity_id: 4 }])}
        relationTitles={new Map([["task:4", "The Great Gatsby"]])}
      />,
    );
    expect(screen.getByText("The Great Gatsby")).toBeVisible();
  });

  it("falls back to the entity format when relationTitles is missing", () => {
    render(
      <CellRenderer
        columnType="relation"
        config="{}"
        value={JSON.stringify([{ entity_type: "task", entity_id: 4 }])}
      />,
    );
    expect(screen.getByText("task #4")).toBeVisible();
  });
});

describe("CellRenderer currency and date formatting", () => {
  it("formats currency with grouping separators and configured decimals", () => {
    render(
      <CellRenderer
        columnType="currency"
        config={JSON.stringify({ symbol: "$", decimals: 2 })}
        value="1234.5"
      />,
    );
    expect(screen.getByText("$1,234.50")).toBeVisible();
  });

  it("renders the raw value when a currency value is not a number", () => {
    render(
      <CellRenderer
        columnType="currency"
        config={JSON.stringify({ symbol: "$", decimals: 2 })}
        value="abc"
      />,
    );
    expect(screen.getByText("abc")).toBeVisible();
  });

  it("formats dates with the runtime locale", () => {
    render(
      <CellRenderer
        columnType="date"
        config="{}"
        value="2026-01-15"
      />,
    );
    const expected = new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date("2026-01-15T00:00:00"));
    expect(screen.getByText(expected)).toBeVisible();
  });
});

describe("CellRenderer select colors", () => {
  it("renders a color dot for a select option with a configured color", () => {
    const { container } = render(
      <CellRenderer
        columnType="select"
        config={JSON.stringify({
          options: [{ id: "amber", label: "Amber", color: "#f59e0b" }],
        })}
        value="amber"
      />,
    );
    expect(screen.getByText("Amber")).toBeVisible();
    const dot = container.querySelector('span[aria-hidden="true"].size-2');
    expect(dot).not.toBeNull();
    expect(dot).toHaveStyle({ backgroundColor: "#f59e0b" });
  });

  it("renders a color dot for multi-select pills with a configured color", () => {
    const { container } = render(
      <CellRenderer
        columnType="multi_select"
        config={JSON.stringify({
          options: [{ id: "red", label: "Red", color: "#ef4444" }],
        })}
        value={JSON.stringify(["red"])}
      />,
    );
    const dot = container.querySelector('span[aria-hidden="true"].size-2');
    expect(dot).not.toBeNull();
    expect(dot).toHaveStyle({ backgroundColor: "#ef4444" });
  });

  it("renders no color dot when the option has no color", () => {
    const { container } = render(
      <CellRenderer
        columnType="select"
        config={JSON.stringify({
          options: [{ id: "plain", label: "Plain", color: "" }],
        })}
        value="plain"
      />,
    );
    expect(screen.getByText("Plain")).toBeVisible();
    expect(
      container.querySelector('span[aria-hidden="true"].size-2'),
    ).toBeNull();
  });
});
