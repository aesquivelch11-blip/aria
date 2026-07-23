import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AttendeeInput } from "./AttendeeInput";

describe("AttendeeInput", () => {
  it("renders an input with type email", () => {
    render(<AttendeeInput attendees={[]} onChange={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: "Attendees" })).toHaveAttribute(
      "type",
      "email",
    );
  });

  it("rejects invalid email on Enter", () => {
    const onChange = vi.fn();
    render(<AttendeeInput attendees={[]} onChange={onChange} />);
    const input = screen.getByRole("textbox", { name: "Attendees" });
    fireEvent.change(input, { target: { value: "not-an-email" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/valid email/i)).toBeInTheDocument();
  });

  it("rejects invalid email on comma", () => {
    const onChange = vi.fn();
    render(<AttendeeInput attendees={[]} onChange={onChange} />);
    const input = screen.getByRole("textbox", { name: "Attendees" });
    fireEvent.change(input, { target: { value: "bad" } });
    fireEvent.keyDown(input, { key: "," });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/valid email/i)).toBeInTheDocument();
  });

  it("adds valid email as a removable chip on Enter", () => {
    const onChange = vi.fn();
    render(<AttendeeInput attendees={[]} onChange={onChange} />);
    const input = screen.getByRole("textbox", { name: "Attendees" });
    fireEvent.change(input, { target: { value: "alice@example.com" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(["alice@example.com"]);
  });

  it("adds valid email on comma", () => {
    const onChange = vi.fn();
    render(<AttendeeInput attendees={[]} onChange={onChange} />);
    const input = screen.getByRole("textbox", { name: "Attendees" });
    fireEvent.change(input, { target: { value: "bob@example.com" } });
    fireEvent.keyDown(input, { key: "," });
    expect(onChange).toHaveBeenCalledWith(["bob@example.com"]);
  });

  it("shows chips with accessible remove labels", () => {
    render(
      <AttendeeInput
        attendees={["alice@example.com", "bob@example.com"]}
        onChange={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Remove alice@example.com" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Remove bob@example.com" }),
    ).toBeInTheDocument();
  });

  it("removes chip via remove button", () => {
    const onChange = vi.fn();
    render(
      <AttendeeInput
        attendees={["alice@example.com", "bob@example.com"]}
        onChange={onChange}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Remove alice@example.com" }),
    );
    expect(onChange).toHaveBeenCalledWith(["bob@example.com"]);
  });

  it("rejects duplicate emails", () => {
    const onChange = vi.fn();
    render(
      <AttendeeInput
        attendees={["alice@example.com"]}
        onChange={onChange}
      />,
    );
    const input = screen.getByRole("textbox", { name: "Attendees" });
    fireEvent.change(input, { target: { value: "alice@example.com" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
    expect(
      screen.getByText(/already added/i),
    ).toBeInTheDocument();
  });

  it("shows validation message for already-added emails", () => {
    const onChange = vi.fn();
    render(
      <AttendeeInput
        attendees={["alice@example.com"]}
        onChange={onChange}
      />,
    );
    const input = screen.getByRole("textbox", { name: "Attendees" });
    fireEvent.change(input, { target: { value: "alice@example.com" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
    const message = screen.getByText("alice@example.com is already added.");
    expect(message).toBeInTheDocument();
    expect(message).toHaveClass("text-danger");
  });
});
