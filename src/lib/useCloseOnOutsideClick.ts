import { useEffect, useRef, type RefObject } from "react";

// Notion-style cell editors close when the user clicks elsewhere. The handler
// is read through a ref so the listener binds once and always invokes the
// freshest callback — callers never need to re-subscribe when their state
// changes.
export function useCloseOnOutsideClick(
  ref: RefObject<HTMLElement | null>,
  onOutside: () => void,
) {
  const onOutsideRef = useRef(onOutside);
  onOutsideRef.current = onOutside;

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onOutsideRef.current();
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [ref]);
}
