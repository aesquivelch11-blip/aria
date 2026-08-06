import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DatabaseViewTabs } from "./DatabaseViewTabs";

const systemView = { id: 1, database_id: 1, name: "All items", view_type: "table" as const, config: "{}", is_system: 1 as const, is_default: 1 as const, sort_order: 0, created_at: "", updated_at: "" };
const userView = { id: 2, database_id: 1, name: "Reading", view_type: "table" as const, config: "{}", is_system: 0 as const, is_default: 0 as const, sort_order: 1, created_at: "", updated_at: "" };

describe("DatabaseViewTabs", () => {
  it("renders every view as a tab", () => {
    render(<DatabaseViewTabs views={[systemView, userView]} activeViewId={1} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} onChangeType={vi.fn()} />);
    expect(screen.getByRole("tab", { name: "All items" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Reading" })).toBeVisible();
  });

  it("marks the default view's tab with a badge", () => {
    render(<DatabaseViewTabs views={[systemView, userView]} activeViewId={1} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} onChangeType={vi.fn()} />);
    const badge = screen.getByLabelText("Default view");
    expect(badge).toBeVisible();
    expect(screen.getAllByLabelText("Default view")).toHaveLength(1);
    // The badge sits in the same tab wrapper as the default ("All items") tab.
    expect(badge.parentElement).toContainElement(
      screen.getByRole("tab", { name: "All items" }),
    );
  });

  it("calls onSelect when clicking a tab", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<DatabaseViewTabs views={[systemView, userView]} activeViewId={1} onSelect={onSelect} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} onChangeType={vi.fn()} />);
    await user.click(screen.getByRole("tab", { name: "Reading" }));
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("system view menu does not expose Delete", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<DatabaseViewTabs views={[systemView]} activeViewId={1} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={onDelete} onSetDefault={vi.fn()} onChangeType={vi.fn()} />);
    // No delete action available for system view
    // Find menu trigger and verify delete not present
    // ponytail: test presence of non-deletable indicator via menu contents
    await user.click(screen.getByRole("button", { name: "View menu: All items" }));
    expect(screen.queryByRole("menuitem", { name: /delete/i })).not.toBeInTheDocument();
  });

  it("confirms before deleting a user view", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<DatabaseViewTabs views={[userView]} activeViewId={2} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={onDelete} onSetDefault={vi.fn()} onChangeType={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "View menu: Reading" }));
    await user.click(screen.getByRole("menuitem", { name: /delete/i }));
    // The dialog appears first; onDelete stays uncalled.
    expect(await screen.findByRole("heading", { name: "Delete view" })).toBeVisible();
    expect(onDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith(userView);
  });

  it("cancels view deletion without calling onDelete", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(<DatabaseViewTabs views={[userView]} activeViewId={2} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={onDelete} onSetDefault={vi.fn()} onChangeType={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "View menu: Reading" }));
    await user.click(screen.getByRole("menuitem", { name: /delete/i }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("heading", { name: "Delete view" }),
    ).not.toBeInTheDocument();
  });

  it("offers switching a table view to board from the menu", async () => {
    const user = userEvent.setup();
    const onChangeType = vi.fn();
    render(<DatabaseViewTabs views={[userView]} activeViewId={2} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} onChangeType={onChangeType} />);
    await user.click(screen.getByRole("button", { name: "View menu: Reading" }));
    await user.click(screen.getByRole("menuitem", { name: "Change to board" }));
    expect(onChangeType).toHaveBeenCalledWith(userView);
  });

  it("shows create form when New view is clicked", async () => {
    const user = userEvent.setup();
    render(<DatabaseViewTabs views={[systemView]} activeViewId={1} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} onChangeType={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "New view" }));
    expect(screen.getByLabelText("View name")).toBeVisible();
    expect(screen.getByLabelText("Layout")).toBeVisible();
    expect(screen.getByRole("button", { name: "Create view" })).toBeDisabled();
  });

  it("keeps New view outside the tablist", () => {
    render(<DatabaseViewTabs views={[systemView]} activeViewId={1} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} onChangeType={vi.fn()} />);
    const tablist = screen.getByRole("tablist");
    expect(tablist.querySelectorAll('[role="tab"]')).toHaveLength(1);
    expect(tablist.querySelector('[aria-label="New view"]')).toBeNull();
  });

  it("selects the next view with ArrowRight", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<DatabaseViewTabs views={[systemView, userView]} activeViewId={1} onSelect={onSelect} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} onChangeType={vi.fn()} />);
    const tab = screen.getByRole("tab", { name: "All items" });
    tab.focus();
    await user.keyboard("{ArrowRight}");
    expect(onSelect).toHaveBeenCalledWith(2);
  });

  it("reports whether a view menu is expanded", async () => {
    const user = userEvent.setup();
    render(<DatabaseViewTabs views={[systemView]} activeViewId={1} onSelect={vi.fn()} onCreate={vi.fn()} onRename={vi.fn()} onDuplicate={vi.fn()} onDelete={vi.fn()} onSetDefault={vi.fn()} onChangeType={vi.fn()} />);
    const menu = screen.getByRole("button", { name: "View menu: All items" });
    expect(menu).toHaveAttribute("aria-expanded", "false");
    await user.click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");
  });
});
