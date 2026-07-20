import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HabitForm } from "./HabitForm";

function renderForm(onSave = vi.fn().mockResolvedValue(undefined)) {
  const onClose = vi.fn();
  render(<HabitForm onSave={onSave} onClose={onClose} />);
  return { onSave, onClose };
}

describe("HabitForm", () => {
  it("exposes the schedule as a group with Monday selected by default", () => {
    renderForm();

    expect(screen.getByRole("group", { name: "Schedule" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Monday" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("requires a fixed schedule to include at least one day", () => {
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "Monday" }));
    fireEvent.click(screen.getByRole("button", { name: "Wednesday" }));
    fireEvent.click(screen.getByRole("button", { name: "Friday" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose at least one day.",
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("confirms before cancelling description-only changes", () => {
    renderForm();

    fireEvent.change(screen.getByLabelText("Description (optional)"), {
      target: { value: "A note" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(
      screen.getByRole("dialog", { name: "Discard changes?" }),
    ).toBeInTheDocument();
  });

  it("provides an explicit close control that closes a pristine form", () => {
    const { onClose } = renderForm();

    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("exposes schedule modes and weekdays with accessible selection semantics", () => {
    renderForm();

    const modeGroup = screen.getByRole("radiogroup", { name: "Schedule mode" });
    expect(
      within(modeGroup).getByRole("radio", { name: "Specific days" }),
    ).toBeChecked();
    expect(
      within(modeGroup).getByRole("radio", { name: "Every N days" }),
    ).not.toBeChecked();

    const weekdays = screen.getByRole("group", { name: "Days of week" });
    expect(
      within(weekdays).getByRole("button", { name: "Monday" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("serializes the frequency schedule without changing the persisted contract", async () => {
    const { onSave } = renderForm();

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Read" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Every N days" }));
    fireEvent.change(screen.getByLabelText("Repeat every"), {
      target: { value: "5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith({
      title: "Read",
      description: "",
      schedule_type: "frequency",
      schedule_config: '{"per":"days","count":1,"every":5}',
    });
  });

  it("retains form values and shows an alert when saving fails", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("network"));
    renderForm(onSave);

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Read" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Couldn't save this habit. Your changes are still here.",
      ),
    );
    expect(screen.getByLabelText("Title")).toHaveValue("Read");
  });
});
