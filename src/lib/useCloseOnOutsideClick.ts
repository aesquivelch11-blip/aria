import { useEffect, useRef, type DependencyList, type RefObject } from "react";

// Notion-style cell editors close when the user clicks elsewhere. Callers
// pass the dependency list explicitly because the handler often re-binds on
// state the hook cannot see (e.g. the multi-select editor's draft). The
// handler itself is read through a ref so the effect only re-runs when the
// caller's deps change.
export function useCloseOnOutsideClick(
  ref: RefObject<HTMLElement | null>,
  onOutside: () => void,
  deps: DependencyList,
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
  }, [ref, ...deps]);
}
