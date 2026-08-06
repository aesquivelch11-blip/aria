import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { HabitForm } from "./HabitForm";

vi.mock("../../db/repositories/habits", () => ({
  addSkipDate: vi.fn(),
  removeSkipDate: vi.fn(),
  getSkipDates: vi.fn().mockResolvedValue([]),
}));

import { getSkipDates } from "../../db/repositories/habits";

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
    expect(screen.getByRole("dialog", { name: "New habit" })).not.toContainElement(
      screen.getByRole("dialog", { name: "Discard changes?" }),
    );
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

  it("keeps keyboard focus visible on the schedule mode control", () => {
    renderForm();

    const mode = screen.getByRole("radio", { name: "Specific days" });
    const modeLabel = mode.closest("label");

    expect(modeLabel).not.toBeNull();
    expect(modeLabel).toHaveClass(
      "has-[input:focus-visible]:outline-2",
      "has-[input:focus-visible]:outline-offset-[3px]",
      "has-[input:focus-visible]:outline-accent",
    );

    mode.focus();
    expect(mode).toHaveFocus();
  });

  it("disables saving when the frequency is outside the supported bounds", () => {
    renderForm();

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Read" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Every N days" }));
    fireEvent.change(screen.getByLabelText("Repeat every"), {
      target: { value: "31" },
    });

    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a number between 1 and 30.",
    );

    fireEvent.change(screen.getByLabelText("Repeat every"), {
      target: { value: "30" },
    });
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("uses Escape and the backdrop to request discard", () => {
    const { onClose } = renderForm();

    fireEvent.keyDown(screen.getByLabelText("Title"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("confirms before dismissing through the backdrop when dirty", () => {
    renderForm();

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Read" },
    });
    const backdrop = document.querySelector('[aria-hidden="true"]');
    expect(backdrop).not.toBeNull();
    fireEvent.mouseDown(backdrop as HTMLElement);

    expect(
      screen.getByRole("dialog", { name: "Discard changes?" }),
    ).toBeInTheDocument();
  });

  it("does not dismiss while saving is in progress", async () => {
    let resolveSave!: () => void;
    const onSave = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    );
    const { onClose } = renderForm(onSave);

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Read" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    fireEvent.keyDown(screen.getByLabelText("Title"), { key: "Escape" });
    const backdrop = document.querySelector('[aria-hidden="true"]');
    fireEvent.mouseDown(backdrop as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();

    resolveSave();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save" })).toBeEnabled(),
    );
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
      paused_until: null,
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

  it("renders the rest-days disclosure with a count when editing a habit with skips", async () => {
    const initial = makeHabit({ id: 99, title: "Read" });
    vi.mocked(getSkipDates).mockResolvedValueOnce(["2026-07-15", "2026-07-22"]);

    render(<HabitForm initial={initial} onSave={vi.fn().mockResolvedValue(undefined)} onClose={vi.fn()} />);

    await waitFor(() =>
      expect(screen.getByText(/Manage rest days \(2\)/)).toBeInTheDocument(),
    );
  });
});

it("renders the Pause until input pre-populated from initial.paused_until", async () => {
  const user = userEvent.setup();
  const initial = makeHabit({ id: 7, paused_until: "2026-08-15" });
  render(
    <HabitForm initial={initial} onSave={vi.fn().mockResolvedValue(undefined)} onClose={vi.fn()} />,
  );
  const summary = screen.getByText(/Manage rest days/);
  await act(async () => {
    const details = summary.closest("details");
    if (!details) throw new Error("Missing details element");
    details.open = true;
    details.dispatchEvent(new Event("toggle", { bubbles: true }));
  });
  expect(screen.getByLabelText("Pause until date")).toHaveValue("2026-08-15");
});

it("submits paused_until in the save payload", async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<HabitForm onSave={onSave} onClose={vi.fn()} />);
  const summary = screen.getByText(/Manage rest days/);
  await act(async () => {
    const details = summary.closest("details");
    if (!details) throw new Error("Missing details element");
    details.open = true;
    details.dispatchEvent(new Event("toggle", { bubbles: true }));
  });
  await user.type(screen.getByLabelText("Title"), "Read");
  await user.clear(screen.getByLabelText("Pause until date"));
  await user.type(screen.getByLabelText("Pause until date"), "2026-08-15");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ paused_until: "2026-08-15" }),
  );
});

function makeHabit(overrides: Partial<import("../../db/types").Habit> = {}): import("../../db/types").Habit {
  return {
    id: 1,
    title: "Read",
    description: null,
    schedule_type: "fixed",
    schedule_config: JSON.stringify({ days: [1, 3, 5] }),
    created_at: "2026-07-01T00:00:00",
    active: 1,
    paused_until: null,
    ...overrides,
  };
}
