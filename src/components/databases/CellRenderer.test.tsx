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
