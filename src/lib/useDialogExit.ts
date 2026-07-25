import { useCallback, useEffect, useRef, useState } from "react";

const EXIT_DURATION = 180; // matches --motion-duration-base

/**
 * Manages dialog exit animation. Returns [visible, exiting, handleClose].
 *
 * Two close paths:
 * 1. handleClose() — called by the component (button click, backdrop, etc.)
 * 2. open prop flips false externally — detected via prevOpenRef
 *
 * Both paths trigger the exit animation, then unmount after EXIT_DURATION.
 */
export function useDialogExit(open: boolean) {
  const [visible, setVisible] = useState(open);
  const [exiting, setExiting] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const prevOpenRef = useRef(open);

  // Detect open→false (parent-managed close) or open→true (mount)
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      // Re-opening: reset state immediately
      setVisible(true);
      setExiting(false);
    } else if (!open && prevOpenRef.current) {
      // External close: start exit animation
      setExiting(true);
      timerRef.current = setTimeout(() => {
        setExiting(false);
        setVisible(false);
      }, EXIT_DURATION);
    }
    prevOpenRef.current = open;
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [open]);

  // handleClose — called by the component itself (button, backdrop, etc.)
  const handleClose = useCallback((onDone?: () => void) => {
    setExiting(true);
    timerRef.current = setTimeout(() => {
      setExiting(false);
      setVisible(false);
      onDone?.();
    }, EXIT_DURATION);
  }, []);

  return { visible, exiting, handleClose } as const;
}
