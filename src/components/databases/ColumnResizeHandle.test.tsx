import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ColumnResizeHandle } from "./ColumnResizeHandle";

// jsdom (this version) ships no PointerEvent, so DTL's fireEvent would fall
// back to a plain Event and drop clientX; it also lacks pointer capture, so
// the handle's capture calls would throw. Polyfill both so the drag contract
// is what's under test, not DOM capability.
class PointerEventPolyfill extends MouseEvent {
  readonly pointerId: number;
  readonly pointerType: string;
  readonly isPrimary: boolean;
  readonly buttons: number;

  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? "mouse";
    this.isPrimary = init.isPrimary ?? true;
    this.buttons = init.buttons ?? 1;
  }
}

describe("ColumnResizeHandle", () => {
  beforeEach(() => {
    window.PointerEvent = PointerEventPolyfill as unknown as typeof PointerEvent;
    HTMLElement.prototype.setPointerCapture = () => {};
    HTMLElement.prototype.releasePointerCapture = () => {};
  });

  it("ends the drag on pointercancel, persisting the last live width", () => {
    const onResize = vi.fn();
    const onResizeEnd = vi.fn();
    render(
      <ColumnResizeHandle width={120} onResize={onResize} onResizeEnd={onResizeEnd} />,
    );
    const handle = screen.getByRole("separator", { name: "Resize column" });

    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 100 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 140 });
    expect(onResize).toHaveBeenLastCalledWith(160);

    fireEvent.pointerCancel(handle, { pointerId: 1 });

    expect(onResizeEnd).toHaveBeenCalledTimes(1);
    expect(onResizeEnd).toHaveBeenLastCalledWith(160);

    // Drag is over: a stray move must not keep resizing.
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 200 });
    expect(onResize).toHaveBeenCalledTimes(1);
  });

  it("starts a fresh drag after a cancelled one", () => {
    const onResize = vi.fn();
    const onResizeEnd = vi.fn();
    render(
      <ColumnResizeHandle width={120} onResize={onResize} onResizeEnd={onResizeEnd} />,
    );
    const handle = screen.getByRole("separator", { name: "Resize column" });

    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 100 });
    fireEvent.pointerCancel(handle, { pointerId: 1 });
    onResize.mockClear();
    onResizeEnd.mockClear();

    fireEvent.pointerDown(handle, { pointerId: 2, clientX: 100 });
    fireEvent.pointerMove(handle, { pointerId: 2, clientX: 130 });
    expect(onResize).toHaveBeenCalledTimes(1);
    expect(onResize).toHaveBeenLastCalledWith(150);
  });
});
