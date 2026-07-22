export interface RainGlassPalette {
  /** RGB 0–1, multiplied over the backdrop to pull it toward the app theme. */
  tint: [number, number, number];
  /** 0–1 mix factor for the tint. */
  tintStrength: number;
}

export const DARK_GLASS: RainGlassPalette = {
  tint: [0.72, 0.8, 0.76],
  tintStrength: 0.25,
};

export const LIGHT_GLASS: RainGlassPalette = {
  tint: [0.93, 0.95, 0.93],
  tintStrength: 0.22,
};

export interface RainGlassOptions {
  /** Backdrop URL, e.g. "/ambience/rain-dark.webp". */
  imageUrl: string;
  palette: RainGlassPalette;
  /** Called once if the WebGL context is lost; caller swaps to the img fallback. */
  onContextLost?: () => void;
}

export interface RainGlassHandle {
  destroy(): void;
}

/**
 * Returns null when WebGL2 is unavailable (caller must fall back to <img>).
 * Context attributes: { alpha: false, antialias: false, preserveDrawingBuffer: true }.
 */
export function startRainGlass(
  canvas: HTMLCanvasElement,
  options: RainGlassOptions,
): RainGlassHandle | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) return null;

  // ponytail: stub returned only so the fallback-path tests are green; Task 3
  // replaces this whole function body with the real shader/texture/loop setup.
  void options;
  return {
    destroy() {},
  };
}
