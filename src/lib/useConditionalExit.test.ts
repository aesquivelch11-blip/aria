import { renderHook, act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useConditionalExit } from "./useConditionalExit";

describe("useConditionalExit", () => {
  it("returns visible=true and exiting=false when show is true", () => {
    const { result } = renderHook(() => useConditionalExit(true));
    expect(result.current.visible).toBe(true);
    expect(result.current.exiting).toBe(false);
  });

  it("sets exiting=true when show flips to false", () => {
    const { result, rerender } = renderHook(
      ({ show }) => useConditionalExit(show),
      { initialProps: { show: true } },
    );
    rerender({ show: false });
    expect(result.current.exiting).toBe(true);
    expect(result.current.visible).toBe(true);
  });

  it("sets visible=false after duration elapses", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ show }) => useConditionalExit(show, 200),
      { initialProps: { show: true } },
    );
    rerender({ show: false });
    expect(result.current.exiting).toBe(true);

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current.exiting).toBe(false);
    expect(result.current.visible).toBe(false);
    vi.useRealTimers();
  });

  it("resets immediately when show flips back to true", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ show }) => useConditionalExit(show, 200),
      { initialProps: { show: true } },
    );
    rerender({ show: false });
    expect(result.current.exiting).toBe(true);

    rerender({ show: true });
    expect(result.current.exiting).toBe(false);
    expect(result.current.visible).toBe(true);
    vi.useRealTimers();
  });

  it("defaults to 180ms duration", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ show }) => useConditionalExit(show),
      { initialProps: { show: true } },
    );
    rerender({ show: false });

    act(() => {
      vi.advanceTimersByTime(179);
    });
    expect(result.current.visible).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.visible).toBe(false);
    vi.useRealTimers();
  });
});
