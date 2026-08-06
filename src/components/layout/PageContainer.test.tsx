import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageContainer, PageHeader } from "./PageContainer";

describe("PageContainer", () => {
  it("defaults to the narrow width tier", () => {
    render(
      <PageContainer>
        <p>content</p>
      </PageContainer>,
    );
    const container = screen.getByText("content").parentElement;
    expect(container).toHaveClass("max-w-3xl", "mx-auto", "space-y-6");
  });

  it("supports the wide tier and extra classes", () => {
    render(
      <PageContainer width="wide" className="extra">
        <p>c</p>
      </PageContainer>,
    );
    const container = screen.getByText("c").parentElement;
    expect(container).toHaveClass("max-w-7xl", "extra");
  });
});

describe("PageHeader", () => {
  it("renders an h2 title and an action slot", () => {
    render(<PageHeader title="Tasks" action={<button type="button">New</button>} />);
    expect(
      screen.getByRole("heading", { level: 2, name: "Tasks" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New" })).toBeInTheDocument();
  });

  it("renders an optional description under the title", () => {
    render(<PageHeader title="Test" description="Ship the MVP" />);
    expect(screen.getByText("Ship the MVP")).toBeInTheDocument();
  });

  it("renders no description paragraph when the prop is absent", () => {
    render(<PageHeader title="Test" />);
    expect(screen.queryByText("Ship the MVP")).not.toBeInTheDocument();
  });
});
