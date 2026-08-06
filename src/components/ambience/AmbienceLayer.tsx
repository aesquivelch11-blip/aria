import { useEffect, useRef, useState } from "react";
import { useAmbience } from "../../stores/ambience";
import { useTheme } from "../../stores/theme";
import { DARK_GLASS, LIGHT_GLASS, startRainGlass } from "./rainGlass";

const BACKDROP_URL: Record<"dark" | "light", string> = {
  dark: "/ambience/rain-dark.webp",
  light: "/ambience/rain-light.webp",
};

const SCRIM_COLOR: Record<"dark" | "light", string> = {
  dark: "rgba(23, 25, 23, 0.42)",
  light: "rgba(245, 243, 241, 0.38)",
};

/**
 * Ambient scene behind the app content. Renders nothing unless the user
 * turned ambience on. The pane is decorative: aria-hidden and
 * pointer-transparent. Falls back to a static backdrop image when WebGL2
 * is unavailable, prefers-reduced-motion is set, or the WebGL context is
 * lost after starting.
 */
export function AmbienceLayer() {
  const { mode } = useAmbience();
  const { theme } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);

  const imageUrl = BACKDROP_URL[theme];
  const palette = theme === "dark" ? DARK_GLASS : LIGHT_GLASS;
  const scrim = SCRIM_COLOR[theme];

  // Reset the fallback flag on every mode/theme change so a fresh WebGL
  // attempt happens after a theme switch, even if a prior attempt fell
  // back (context loss, reduced motion, etc). This must be a separate
  // effect from the one below: if it lived in the same effect, a change
  // straight from "fallback" back to "canvas" would read a stale (still
  // unmounted) canvasRef.current on the same pass.
  // biome-ignore lint/correctness/useExhaustiveDependencies: mode/theme aren't read in the body, but every change should reset the fallback flag (see comment above).
  useEffect(() => {
    setFallback(false);
  }, [mode, theme]);

  useEffect(() => {
    if (mode !== "rain" || fallback) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setFallback(true);
      return;
    }

    const handle = startRainGlass(canvas, {
      imageUrl,
      palette,
      onContextLost: () => setFallback(true),
    });
    if (!handle) {
      setFallback(true);
      return;
    }
    return () => handle.destroy();
  }, [mode, fallback, imageUrl, palette]);

  if (mode !== "rain") return null;

  return (
    <div
      aria-hidden="true"
      data-testid="ambience-rain"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {fallback ? (
        <img
          data-testid="ambience-rain-still"
          src={imageUrl}
          alt=""
          className="h-full w-full object-cover"
        />
      ) : (
        <canvas
          ref={canvasRef}
          data-testid="ambience-rain-canvas"
          className="h-full w-full"
        />
      )}
      <div
        data-testid="ambience-scrim"
        className="absolute inset-0"
        style={{ backgroundColor: scrim }}
      />
    </div>
  );
}
