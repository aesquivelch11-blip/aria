import { useEffect, useRef, useState } from "react";

const DEFAULT_STAGGER_MS = 30;

/**
 * Returns a Set of items that have "arrived" with a stagger cadence.
 *
 * On mount, items are revealed one at a time with `staggerMs` intervals.
 * New items appended to the array also stagger in. Existing items are
 * never re-staggered.
 */
export function useStaggerMount<T>(
  items: T[],
  staggerMs = DEFAULT_STAGGER_MS,
): Set<T> {
  const [arrived, setArrived] = useState<Set<T>>(() => new Set());
  const arrivedRef = useRef(new Set<T>());
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    const newItems = items.filter((item) => !arrivedRef.current.has(item));
    if (newItems.length === 0) return;

    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];

    newItems.forEach((item, index) => {
      const timer = setTimeout(() => {
        arrivedRef.current = new Set(arrivedRef.current).add(item);
        setArrived(new Set(arrivedRef.current));
      }, index * staggerMs);
      timersRef.current.push(timer);
    });

    return () => {
      for (const t of timersRef.current) clearTimeout(t);
      timersRef.current = [];
    };
  }, [items, staggerMs]);

  // Reset arrived set when items are removed
  useEffect(() => {
    const itemSet = new Set(items);
    let changed = false;
    for (const item of arrivedRef.current) {
      if (!itemSet.has(item)) {
        arrivedRef.current.delete(item);
        changed = true;
      }
    }
    if (changed) setArrived(new Set(arrivedRef.current));
  }, [items]);

  return arrived;
}
