import { useEffect, useRef } from "react";
import { useAmbience } from "../../stores/ambience";
import { useTheme } from "../../stores/theme";
import { DARK_PALETTE, LIGHT_PALETTE, startRainScene } from "./rainScene";

/**
 * Ambient scene behind the app content. Renders nothing unless the user
 * turned ambience on. The canvas is decorative: aria-hidden and
 * pointer-transparent. Under prefers-reduced-motion the scene renders a
 * single static frame with no animation loop.
 */
export function AmbienceLayer() {
  const { mode } = useAmbience();
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (mode !== "rain") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const handle = startRainScene(
      canvas,
      theme === "dark" ? DARK_PALETTE : LIGHT_PALETTE,
      { animate: !reduced },
    );
    return () => handle.destroy();
  }, [mode, theme]);

  if (mode !== "rain") return null;

  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: decorative canvas, not in the tab order; hidden from assistive tech by design
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="ambience-rain"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
