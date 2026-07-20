import { fireEvent, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useEscapeKey } from "./useEscapeKey";

describe("useEscapeKey", () => {
  it("calls onEscape when Escape is pressed", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("does not call onEscape for other keys", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape));
    fireEvent.keyDown(document, { key: "Enter" });
    fireEvent.keyDown(document, { key: "a" });
    fireEvent.keyDown(document, { key: "Tab" });
    expect(onEscape).not.toHaveBeenCalled();
  });

  it("does not call onEscape when focus is inside an input", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape));
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onEscape).not.toHaveBeenCalled();
    document.body.removeChild(input);
  });

  it("does not call onEscape when focus is inside a textarea", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape));
    const textarea = document.createElement("textarea");
    document.body.appendChild(textarea);
    textarea.focus();
    fireEvent.keyDown(textarea, { key: "Escape" });
    expect(onEscape).not.toHaveBeenCalled();
    document.body.removeChild(textarea);
  });

  it("does not call onEscape when focus is inside a select", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape));
    const select = document.createElement("select");
    document.body.appendChild(select);
    select.focus();
    fireEvent.keyDown(select, { key: "Escape" });
    expect(onEscape).not.toHaveBeenCalled();
    document.body.removeChild(select);
  });

  it("removes the listener on unmount", () => {
    const onEscape = vi.fn();
    const { unmount } = renderHook(() => useEscapeKey(onEscape));
    unmount();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onEscape).not.toHaveBeenCalled();
  });

  it("does not call onEscape when enabled is false", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape, { enabled: false }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onEscape).not.toHaveBeenCalled();
  });

  it("calls onEscape from an input when ignoreFormFields is false", () => {
    const onEscape = vi.fn();
    renderHook(() => useEscapeKey(onEscape, { ignoreFormFields: false }));
    const input = document.createElement("input");
    document.body.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onEscape).toHaveBeenCalledTimes(1);
    document.body.removeChild(input);
  });
});
