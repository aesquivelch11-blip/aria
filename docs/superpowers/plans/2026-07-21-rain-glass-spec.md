# Rain Glass Spec — photorealistic WebGL rain-on-glass ambience

Replaces the procedural canvas-2D scene in `src/components/ambience/rainScene.ts`
with a photoreal backdrop image refracted through a WebGL2 droplet shader.
Decisions below are locked (grilled 2026-07-21); do not re-litigate.

## Locked decisions

1. **WebGL2 droplet-refraction shader** (Steinrucken-style droplet grid), raw WebGL, zero new dependencies. No three.js.
2. **Backdrop = photoreal images**, one per theme, generated already:
   - `public/ambience/dark.jpeg` (2752×1536) — twilight PNW firs, cabin light. Has a baked window frame/sill that MUST be cropped out (crop rect below).
   - `public/ambience/Light.jpeg` (2752×1536) — foggy morning firs. Clean; scale + convert only.
   - Final assets: `public/ambience/rain-dark.webp`, `public/ambience/rain-light.webp`, 1920px wide, target ≤ 500 KB each. Originals deleted after conversion.
3. **Shader scope:** static droplet field clinging to glass (refraction + specular), runner droplets sliding down leaving trails, faint condensation fog wiped by trails. NO beyond-glass rain streak layer.
4. **Fallback = static image.** WebGL2 unavailable (includes jsdom), `prefers-reduced-motion`, or context loss → plain `<img>` of the same backdrop. The old canvas-2D scene (`rainScene.ts`) is deleted entirely.
5. **Readability comes from a scrim overlay**, not blur: a solid overlay div above canvas/img. Dark theme `rgba(23, 25, 23, 0.42)`, light theme `rgba(243, 244, 242, 0.38)`.
6. **Perf guards carried over:** ~30 fps cap (skip frames < 33 ms apart), pause on `document.hidden`, devicePixelRatio clamped to 1.5, resize handling.
7. `preserveDrawingBuffer: true` in the context attributes (screenshot QA needs it).

## Current integration points (verified by grep)

- `src/components/ambience/AmbienceLayer.tsx` — only consumer of `rainScene.ts`. Mounted once in `src/components/layout/AppShell.tsx`.
- `src/stores/ambience.tsx` — `useAmbience()` returns `{ mode: "off" | "rain", setMode }`. Unchanged.
- `src/stores/theme` — `useTheme()` returns `{ theme }`, `"dark" | "light"`. Unchanged.
- `mulberry32` is exported from `rainScene.ts` but has no consumers outside that file — safe to delete with the file.
- `src/components/ambience/AmbienceLayer.test.tsx` — currently asserts a `<canvas>` mounts when rain is on. jsdom has no WebGL2, so after this change the rain-on path in tests renders the `<img>` fallback; tests must be rewritten to the new contract.
- Performance budget script (`scripts/check-performance-budget.mjs`) checks JS chunk sizes only; images in `public/` are exempt.
- Test runner: vitest (jsdom). Full gate: `npm run check`. Lint/format: biome. ffmpeg is on PATH (Git Bash).

## Shared contracts (verbatim — all plans must match exactly)

### Module: `src/components/ambience/rainGlass.ts`

```ts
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
): RainGlassHandle | null;
```

### Shader uniforms (exact names)

`u_tex` (sampler2D, mipmapped backdrop), `u_time` (float, seconds),
`u_res` (vec2, canvas px), `u_texRes` (vec2, texture px),
`u_tint` (vec3), `u_tintStrength` (float).

GLSL ES 3.00 (`#version 300 es`). Fullscreen triangle, no vertex buffers needed
beyond `gl_VertexID` trick or a single 3-vertex buffer. Cover-fit UV mapping
(like CSS `object-fit: cover`) computed from `u_res`/`u_texRes`.
Fog = `textureLod(u_tex, uv, 3.0)`; sharp refracted view = `textureLod(u_tex, uv + dropletOffset, 1.0)`;
final = `mix(fog, sharp, clarity)` where clarity rises inside droplets and trails,
then `mix(color, color * u_tint, u_tintStrength)`, plus a small specular highlight
on droplet rims.

### Component contract: `src/components/ambience/AmbienceLayer.tsx`

- `mode !== "rain"` → renders `null`.
- Otherwise renders wrapper:
  `<div aria-hidden="true" data-testid="ambience-rain" className="pointer-events-none absolute inset-0 overflow-hidden">`
- Inside the wrapper, exactly one of:
  - `<canvas data-testid="ambience-rain-canvas" className="h-full w-full" />` (WebGL path), or
  - `<img data-testid="ambience-rain-still" src={imageUrl} alt="" className="h-full w-full object-cover" />` (fallback path: reduced motion, `startRainGlass` returned null, or context lost).
- Above canvas/img, scrim: `<div data-testid="ambience-scrim" className="absolute inset-0" style={{ backgroundColor: scrim }} />` with the theme values from Locked decision 5.
- Backdrop URL by theme: dark → `/ambience/rain-dark.webp`, light → `/ambience/rain-light.webp`.

### Asset prep (exact commands, Git Bash, run from repo root)

```bash
ffmpeg -y -i public/ambience/dark.jpeg -vf "crop=2320:1220:240:60,scale=1920:-2" -c:v libwebp -quality 78 public/ambience/rain-dark.webp
ffmpeg -y -i public/ambience/Light.jpeg -vf "scale=1920:-2" -c:v libwebp -quality 78 public/ambience/rain-light.webp
rm public/ambience/dark.jpeg public/ambience/Light.jpeg
```

If either webp exceeds 500000 bytes, re-run its command with `-quality 65`.

## Visual QA method (Plan 2)

Temporary harness, NOT committed: `qa-rain.html` at repo root loading a temp
`src/qaRain.ts` that imports `startRainGlass` directly and runs it fullscreen
(button or `?theme=light` query to switch palettes). Serve with `npm run dev`
(vite, port 1420), drive with the agent-browser skill, screenshot both themes,
delete harness files afterwards. Screenshots judged by orchestrator against:
droplets visibly refract (inverted/distorted firs inside droplets), runners leave
trails, fog layer present, fir silhouettes recognizable, no obvious tiling/banding.
