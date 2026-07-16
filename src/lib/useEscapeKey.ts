import { useEffect } from "react";

interface EscapeKeyOptions {
  enabled?: boolean;
  ignoreFormFields?: boolean;
}

export function useEscapeKey(
  onEscape: () => void,
  options: EscapeKeyOptions = {},
): void {
  const { enabled = true, ignoreFormFields = true } = options;
  useEffect(() => {
    if (!enabled) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (ignoreFormFields) {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag === "input" || tag === "textarea" || tag === "select") return;
      }
      onEscape();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onEscape, enabled, ignoreFormFields]);
}
