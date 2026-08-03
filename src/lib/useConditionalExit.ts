import { useEffect, useRef, useState } from "react";

const DEFAULT_DURATION = 180; // matches --motion-duration-base

/**
 * Manages exit animation for conditionally-mounted elements.
 *
 * When `show` flips false → sets exiting=true for `duration` ms, then
 * sets visible=false (caller should unmount). When `show` flips true,
 * resets immediately.
 */
export function useConditionalExit(show: boolean, duration = DEFAULT_DURATION) {
  const [visible, setVisible] = useState(show);
  const [exiting, setExiting] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const prevShowRef = useRef(show);

  useEffect(() => {
    if (show && !prevShowRef.current) {
      // Re-showing: reset immediately
      setVisible(true);
      setExiting(false);
      if (timerRef.current) clearTimeout(timerRef.current);
    } else if (!show && prevShowRef.current) {
      // Hiding: start exit animation
      setExiting(true);
      timerRef.current = setTimeout(() => {
        setExiting(false);
        setVisible(false);
      }, duration);
    }
    prevShowRef.current = show;
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [show, duration]);

  return { visible, exiting } as const;
}
