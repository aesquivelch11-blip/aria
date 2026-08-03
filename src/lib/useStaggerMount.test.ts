import { renderHook, act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useStaggerMount } from "./useStaggerMount";

describe("useStaggerMount", () => {
  it("returns empty set initially, then stagger-reveals items", () => {
    vi.useFakeTimers();
    const items = [1, 2, 3, 4, 5];
    const { result } = renderHook(() => useStaggerMount(items, 30));

    expect(result.current.size).toBe(0);

    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(result.current.has(1)).toBe(true);
    expect(result.current.size).toBe(1);

    act(() => {
      vi.advanceTimersByTime(30);
    });
    expect(result.current.has(2)).toBe(true);
    expect(result.current.size).toBe(2);

    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(result.current.size).toBe(5);

    vi.useRealTimers();
  });

  it("adds new items with stagger when array grows", () => {
    vi.useFakeTimers();
    const initialItems = [1, 2, 3];
    const { result, rerender } = renderHook(
      ({ items }) => useStaggerMount(items, 30),
      { initialProps: { items: initialItems } },
    );

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current.size).toBe(3);

    rerender({ items: [1, 2, 3, 4, 5] });

    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(result.current.has(4)).toBe(true);
    expect(result.current.has(5)).toBe(true);

    vi.useRealTimers();
  });

  it("does not re-stagger existing items", () => {
    vi.useFakeTimers();
    const items = [1, 2, 3];
    const { result, rerender } = renderHook(
      ({ items }) => useStaggerMount(items, 30),
      { initialProps: { items } },
    );

    act(() => {
      vi.advanceTimersByTime(100);
    });
    const sizeBefore = result.current.size;

    rerender({ items: [1, 2, 3] });

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current.size).toBe(sizeBefore);

    vi.useRealTimers();
  });
});
