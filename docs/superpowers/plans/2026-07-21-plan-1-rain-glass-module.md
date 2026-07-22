# Rain Glass — Plan 1: Assets + WebGL Rain-Glass Module

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce the two final `.webp` backdrop assets and a standalone, fully-tested `src/components/ambience/rainGlass.ts` module that draws a photoreal WebGL2 droplet-refraction rain-on-glass effect over a backdrop image, returning `null` when WebGL2 is unavailable. This plan does NOT touch `AmbienceLayer.tsx` or delete `rainScene.ts` — that is Plan 2's job. This plan's module must work and pass its own tests in isolation.

**Architecture:** One new module, `src/components/ambience/rainGlass.ts`, exporting a pure `startRainGlass(canvas, options)` function (no React, no app-state imports) that owns a full WebGL2 render loop: shader compile/link, a single fullscreen-triangle vertex buffer, a mipmapped backdrop texture loaded via `Image`, a droplet-refraction fragment shader (static clinging droplets + two runner-droplet layers with trails), and the same lifecycle rigor as the canvas-2D `rainScene.ts` it replaces (resize, `document.hidden` pause, ~30 fps frame gate, `destroy()` teardown). It additionally listens for `webglcontextlost` and reports it once via `options.onContextLost`. Two source photos are cropped/scaled/converted to `.webp` via ffmpeg as a prerequisite asset step.

**Tech Stack:** Raw WebGL2 (`#version 300 es` GLSL ES 3.00), TypeScript, zero new npm dependencies, no three.js. Vitest + jsdom for the module's fallback-path tests. ffmpeg (on PATH, Git Bash) for asset conversion.

## Global Constraints

- Zero new npm dependencies. Raw WebGL2 only, no three.js (spec Locked decision 1).
- Final assets: `public/ambience/rain-dark.webp`, `public/ambience/rain-light.webp`, 1920px wide, target ≤ 500 KB each; source `public/ambience/dark.jpeg` and `public/ambience/Light.jpeg` are deleted after conversion (spec Locked decision 2).
- Context attributes for `canvas.getContext("webgl2", ...)` are exactly `{ alpha: false, antialias: false, preserveDrawingBuffer: true }` (spec Locked decision 7, and the module contract below).
- Perf guards: ~30 fps cap (skip frames < 33 ms apart), pause the render loop on `document.hidden`, `devicePixelRatio` clamped to `1.5`, a `resize` handler (spec Locked decision 6). Mirror the rigor already in `src/components/ambience/rainScene.ts` — read it for the resize/visibility/destroy pattern, but do not modify or delete it in this plan.
- Shader scope is exactly: static droplet field clinging to glass (refraction + specular), runner droplets sliding down leaving trails, faint condensation fog wiped by trails. NO beyond-glass rain-streak layer (spec Locked decision 3).
- `startRainGlass` returns `null` when WebGL2 is unavailable (this includes jsdom, which has no WebGL2 support) — callers (Plan 2) fall back to a plain `<img>`. This plan does not build the fallback `<img>` — only the contract that makes it possible.
- This plan does NOT build the `qa-rain.html` visual QA harness described in the spec's "Visual QA method" section — that harness is Plan 2's responsibility.
- Working directory for every command below: `C:\Users\aesqu\projects\Life-tracker`. Shell: Git Bash (POSIX syntax, forward slashes). Branch: `aria-redesign` (already checked out — do not create a new branch).
- Every commit message ends with the line `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` (blank line before it). Use conventional-commit prefixes exactly as given in each task.
- Test runner: `npx vitest run <path>` (not `npm test`, which runs in watch mode). Lint: `npm run source:lint` (runs `biome lint .`). Type-check: `npx tsc --noEmit`.
- Style: match the existing codebase — double quotes, semicolons, 2-space indent, trailing commas, named exports (no default exports).
- Hard constraint: `scripts/check-ui-patterns.mjs` fails the build if the standalone lowercase word "glass" (regex `\bglass\b`, case-sensitive) appears on any line of any file under `src/`, and the allowlist does NOT cover ambience files. Identifiers like `startRainGlass`, `DARK_GLASS`, `RainGlassPalette` are safe (capitalized "Glass" inside a camelCase/PascalCase word never matches a lowercase, word-bounded pattern). Comments, JSDoc, and string literals in `src/components/ambience/rainGlass.ts` and `src/components/ambience/rainGlass.test.ts` must never contain the lowercase word "glass" — write "pane" or "window" instead (the old `rainScene.ts` follows this same convention). Every code block in this plan has already been written to comply; Task 3 adds a step that runs the checker to prove it.

---

## Shared contracts (verbatim from the spec — copy exactly)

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

### Asset prep (exact commands, Git Bash, run from repo root)

```bash
ffmpeg -y -i public/ambience/dark.jpeg -vf "crop=2320:1220:240:60,scale=1920:-2" -c:v libwebp -quality 78 public/ambience/rain-dark.webp
ffmpeg -y -i public/ambience/Light.jpeg -vf "scale=1920:-2" -c:v libwebp -quality 78 public/ambience/rain-light.webp
rm public/ambience/dark.jpeg public/ambience/Light.jpeg
```

If either webp exceeds 500000 bytes, re-run its command with `-quality 65`.

---

### Task 1: Asset prep

**Files:**
- Create: `public/ambience/rain-dark.webp`
- Create: `public/ambience/rain-light.webp`
- Delete: `public/ambience/dark.jpeg`, `public/ambience/Light.jpeg` (already on disk, untracked by git — confirmed via `git status --porcelain public/ambience` showing only `?? public/ambience/`)

**Interfaces:**
- Consumes: nothing.
- Produces: the two backdrop URLs `/ambience/rain-dark.webp` and `/ambience/rain-light.webp` that Task 3's `RainGlassOptions.imageUrl` and Plan 2's `AmbienceLayer.tsx` will reference by exact path.

- [ ] **Step 1: Run the two ffmpeg conversion commands (do NOT delete the source jpegs yet)**

From the repo root (`C:\Users\aesqu\projects\Life-tracker`), run exactly:

```bash
ffmpeg -y -i public/ambience/dark.jpeg -vf "crop=2320:1220:240:60,scale=1920:-2" -c:v libwebp -quality 78 public/ambience/rain-dark.webp
ffmpeg -y -i public/ambience/Light.jpeg -vf "scale=1920:-2" -c:v libwebp -quality 78 public/ambience/rain-light.webp
```

Expected: each command prints an encoding summary ending in a line like `Lsize=  NNNkB time=...` and exits 0. `public/ambience/` now has four files: `dark.jpeg`, `Light.jpeg`, `rain-dark.webp`, `rain-light.webp`.

- [ ] **Step 2: Check the size of the two new webp files, re-encoding at lower quality if needed**

Run:

```bash
ls -la public/ambience
```

Read the file-size column (the 5th whitespace-separated field in `ls -la` output, in bytes) for `rain-dark.webp` and `rain-light.webp` (ignore the two `.jpeg` entries — they are source files, not budget-checked).

For each webp file:
- If its size is ≤ 500000: leave it as-is.
- If its size is > 500000: re-run that file's ffmpeg command from Step 1 with `-quality 65` in place of `-quality 78`, keeping every other flag identical (the source jpeg is still present, so this re-run is safe). For example, if `rain-dark.webp` was oversized:

  ```bash
  ffmpeg -y -i public/ambience/dark.jpeg -vf "crop=2320:1220:240:60,scale=1920:-2" -c:v libwebp -quality 65 public/ambience/rain-dark.webp
  ```

  Then re-run `ls -la public/ambience` and confirm that file is now ≤ 500000 bytes.

- [ ] **Step 3: Delete the source jpegs**

Once both webp files are confirmed ≤ 500000 bytes, run:

```bash
rm public/ambience/dark.jpeg public/ambience/Light.jpeg
```

Expected: no output.

- [ ] **Step 4: Verify only the two webp files remain**

Run:

```bash
ls -la public/ambience
```

Expected output: exactly two entries besides `.` and `..`:

```
rain-dark.webp
rain-light.webp
```

- [ ] **Step 5: Commit**

```bash
git add public/ambience/rain-dark.webp public/ambience/rain-light.webp
git commit -m "$(cat <<'EOF'
chore(ambience): add photoreal rain backdrops

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>
EOF
)"
```

Expected: commit succeeds. Run `git status --porcelain public/ambience` afterward — expected output is empty (clean; the deleted jpegs were never tracked, so their removal is not a git change).

---

### Task 2: rainGlass fallback contract (TDD)

**Files:**
- Create: `src/components/ambience/rainGlass.ts`
- Test: `src/components/ambience/rainGlass.test.ts`

**Interfaces:**
- Consumes: nothing (this module has zero imports from the rest of the app).
- Produces (this task's minimal slice — Task 3 fills in the real rendering behind the same names): `RainGlassPalette`, `DARK_GLASS`, `LIGHT_GLASS`, `RainGlassOptions`, `RainGlassHandle`, `startRainGlass(canvas, options): RainGlassHandle | null` — exact shapes from the "Shared contracts" block above. Plan 2 imports these same names from this file path.

- [ ] **Step 1: Write the failing test file**

Create `src/components/ambience/rainGlass.test.ts` with this exact content:

```ts
import { describe, expect, it } from "vitest";
import { DARK_GLASS, LIGHT_GLASS, startRainGlass } from "./rainGlass";

describe("rainGlass", () => {
  it("returns null when WebGL2 is unavailable (jsdom has no webgl2 context)", () => {
    const canvas = document.createElement("canvas");
    const handle = startRainGlass(canvas, {
      imageUrl: "/ambience/rain-dark.webp",
      palette: DARK_GLASS,
    });
    expect(handle).toBeNull();
  });

  it("exports the exact DARK_GLASS values", () => {
    expect(DARK_GLASS).toEqual({
      tint: [0.72, 0.8, 0.76],
      tintStrength: 0.25,
    });
  });

  it("exports the exact LIGHT_GLASS values", () => {
    expect(LIGHT_GLASS).toEqual({
      tint: [0.93, 0.95, 0.93],
      tintStrength: 0.22,
    });
  });
});
```

- [ ] **Step 2: Run the test file and verify it fails**

Run:

```bash
npx vitest run src/components/ambience/rainGlass.test.ts
```

Expected: FAIL. The error will say something like `Failed to resolve import "./rainGlass"` or `Cannot find module './rainGlass'`, because `src/components/ambience/rainGlass.ts` does not exist yet.

- [ ] **Step 3: Write the minimal implementation**

Create `src/components/ambience/rainGlass.ts` with this exact content:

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
```

- [ ] **Step 4: Run the test file and verify it passes**

Run:

```bash
npx vitest run src/components/ambience/rainGlass.test.ts
```

Expected: `3 passed` (all three tests in the file).

- [ ] **Step 5: Commit**

```bash
git add src/components/ambience/rainGlass.ts src/components/ambience/rainGlass.test.ts
git commit -m "$(cat <<'EOF'
feat(ambience): rain glass module fallback contract

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Full WebGL implementation

**Files:**
- Modify: `src/components/ambience/rainGlass.ts` (complete rewrite of the function body; the exported type/const declarations from Task 2 are unchanged)

**Interfaces:**
- Consumes: nothing new (still zero imports from the rest of the app — this stays a self-contained module).
- Produces: the same exported names as Task 2 (`RainGlassPalette`, `DARK_GLASS`, `LIGHT_GLASS`, `RainGlassOptions`, `RainGlassHandle`, `startRainGlass`), now with a real WebGL2 render loop behind `startRainGlass` instead of a stub. Plan 2 relies on: `startRainGlass(canvas, options)` returning `null` synchronously when WebGL2 is unavailable, otherwise a `RainGlassHandle` whose `destroy()` fully tears the scene down; `options.onContextLost` firing at most once if the GL context is lost later.

**Requirements this task must satisfy (from the spec):**
- GLSL ES 3.00, fullscreen triangle (single 3-vertex buffer), fragment shader using the exact uniform names `u_tex`, `u_time`, `u_res`, `u_texRes`, `u_tint`, `u_tintStrength`, with the layering formula: fog = `textureLod(u_tex, uv, 3.0)`, sharp refracted view = `textureLod(u_tex, uv + dropletOffset, 1.0)`, final = `mix(fog, sharp, clarity)`, then tint via `mix(color, color * u_tint, u_tintStrength)`, plus a specular rim highlight on droplet edges.
- Droplet model, written directly in the fragment shader (no textures for noise, hash functions inline): one static droplet layer (small drops clinging to the glass, slight refraction, no motion) and two runner layers at different scales, where droplets travel downward within vertical cell columns as `u_time` advances, with a per-column pseudo-random x-wiggle, leaving a fading vertical trail behind them that raises clarity (wipes the fog).
- Texture load: `new Image()`, `img.src = options.imageUrl`; on load, upload as RGBA8, `gl.generateMipmap(gl.TEXTURE_2D)`, `LINEAR_MIPMAP_LINEAR` min filter, `CLAMP_TO_EDGE` wrap S/T. Until load completes, the render loop must skip frames (draw nothing).
- Cover-fit UV computed from `u_res`/`u_texRes` in the shader (CSS `object-fit: cover` equivalent).
- Loop: `requestAnimationFrame` with a 33 ms frame gate (~30 fps), pause/resume on `document.visibilitychange`, a resize handler reading `canvas.clientWidth`/`clientHeight` with `devicePixelRatio` clamped to `1.5`, a `webglcontextlost` listener (`preventDefault()`, cancel the loop, call `options.onContextLost` exactly once).
- `destroy()`: cancels the rAF loop, removes every listener added, deletes the GL program/texture/buffer, and is safe to call twice (no exceptions on the second call).
- The three Task 2 tests must still pass unchanged (the jsdom null-path is untouched — `canvas.getContext("webgl2", ...)` still returns `null` in jsdom before any of the new code runs).
- No comment, JSDoc, or string literal in the file may contain the standalone lowercase word "glass" (see the `scripts/check-ui-patterns.mjs` constraint in Global Constraints) — Step 5 below runs the checker to confirm this.

- [ ] **Step 1: Replace `src/components/ambience/rainGlass.ts` with the full implementation**

Replace the entire file contents with exactly this:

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

const VERTEX_SRC = `#version 300 es
layout(location = 0) in vec2 a_position;

void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

// GLSL ES 3.00 droplet-refraction shader. Hash/noise are written out below —
// no textures used for noise. Layers: static clinging droplets (no motion),
// plus two runner layers (different cell scale/speed) that slide down their
// column over u_time, leave a fading trail, and wipe the fog behind them.
const FRAGMENT_SRC = `#version 300 es
precision highp float;

uniform sampler2D u_tex;
uniform float u_time;
uniform vec2 u_res;
uniform vec2 u_texRes;
uniform vec3 u_tint;
uniform float u_tintStrength;

out vec4 outColor;

const float REFRACT_STRENGTH = 0.035;

const float STATIC_DENSITY = 11.0;
const float STATIC_OCCUPANCY = 0.62;
const float STATIC_RADIUS_MIN = 0.16;
const float STATIC_RADIUS_MAX = 0.30;

const float RUNNER1_COLUMNS = 13.0;
const float RUNNER1_CELL_HEIGHT = 0.30;
const float RUNNER1_SPEED = 0.07;
const float RUNNER1_RADIUS = 0.22;
const float RUNNER1_TRAIL_LEN = 2.6;
const float RUNNER1_WIGGLE = 0.12;

const float RUNNER2_COLUMNS = 21.0;
const float RUNNER2_CELL_HEIGHT = 0.20;
const float RUNNER2_SPEED = 0.12;
const float RUNNER2_RADIUS = 0.16;
const float RUNNER2_TRAIL_LEN = 3.4;
const float RUNNER2_WIGGLE = 0.18;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Static droplets clinging to the pane: fine grid, ~62% occupancy, small
// refraction, no motion.
void staticDroplets(vec2 aspectUv, out float clarity, out vec2 offset, out float rim) {
  clarity = 0.0;
  offset = vec2(0.0);
  rim = 0.0;

  vec2 cell = aspectUv * STATIC_DENSITY;
  vec2 cellId = floor(cell);
  vec2 localUv = fract(cell) - 0.5;
  float seed = hash21(cellId);
  if (seed > STATIC_OCCUPANCY) {
    return;
  }

  vec2 center = (hash22(cellId + 4.2) - 0.5) * 0.5;
  float radius = mix(STATIC_RADIUS_MIN, STATIC_RADIUS_MAX, hash11(dot(cellId, vec2(13.1, 71.7))));
  float d = length(localUv - center);
  float mask = 1.0 - smoothstep(radius * 0.4, radius, d);
  clarity = mask;
  rim = smoothstep(radius * 0.75, radius, d) * (1.0 - smoothstep(radius, radius * 1.2, d));
  offset = (localUv - center) * REFRACT_STRENGTH * 0.6 * mask;
}

// Runner droplets: within vertical cell columns, a droplet slides downward
// as u_time advances, with a per-column x-wiggle and a fading trail above it
// that raises clarity (wipes the fog).
void runnerLayer(
  vec2 aspectUv,
  float columns,
  float cellHeight,
  float speed,
  float radius,
  float trailLen,
  float wiggle,
  out float clarity,
  out vec2 offset,
  out float rim
) {
  clarity = 0.0;
  offset = vec2(0.0);
  rim = 0.0;

  float colId = floor(aspectUv.x * columns);
  float colSeed = hash11(colId + columns * 71.0);
  float xWiggle = sin(u_time * 0.6 + colSeed * 6.2831) * wiggle / columns;
  float colCenterX = (colId + 0.5) / columns + xWiggle;

  float scroll = aspectUv.y / cellHeight + u_time * speed / cellHeight;
  float cellId = floor(scroll);
  float cellSeed = hash21(vec2(colId, cellId));
  if (cellSeed > 0.5) {
    return;
  }

  float localY = fract(scroll);
  // dx in column-local units (column spans [-0.5, 0.5]) so the head can never
  // outgrow its column and clip at the boundary.
  float dx = (aspectUv.x - colCenterX) * columns;
  float dropDist = length(vec2(dx, localY));

  float head = 1.0 - smoothstep(radius * 0.3, radius, dropDist);
  rim = smoothstep(radius * 0.75, radius, dropDist) * (1.0 - smoothstep(radius, radius * 1.2, dropDist));
  offset = vec2(dx, -localY) * REFRACT_STRENGTH * head;

  float trail = clamp(1.0 - localY / trailLen, 0.0, 1.0) * (1.0 - smoothstep(0.0, radius * 1.6, abs(dx)));
  clarity = max(head, trail * 0.6);
}

void main() {
  vec2 fragUv = gl_FragCoord.xy / u_res;

  float canvasAspect = u_res.x / u_res.y;
  float texAspect = u_texRes.x / u_texRes.y;
  vec2 scale = canvasAspect > texAspect
    ? vec2(1.0, canvasAspect / texAspect)
    : vec2(texAspect / canvasAspect, 1.0);
  vec2 coverUv = (fragUv - 0.5) * scale + 0.5;

  vec2 aspectUv = vec2(fragUv.x * canvasAspect, fragUv.y);

  float staticClarity;
  vec2 staticOffset;
  float staticRim;
  staticDroplets(aspectUv, staticClarity, staticOffset, staticRim);

  float r1Clarity;
  vec2 r1Offset;
  float r1Rim;
  runnerLayer(
    aspectUv, RUNNER1_COLUMNS, RUNNER1_CELL_HEIGHT, RUNNER1_SPEED,
    RUNNER1_RADIUS, RUNNER1_TRAIL_LEN, RUNNER1_WIGGLE,
    r1Clarity, r1Offset, r1Rim
  );

  float r2Clarity;
  vec2 r2Offset;
  float r2Rim;
  runnerLayer(
    aspectUv, RUNNER2_COLUMNS, RUNNER2_CELL_HEIGHT, RUNNER2_SPEED,
    RUNNER2_RADIUS, RUNNER2_TRAIL_LEN, RUNNER2_WIGGLE,
    r2Clarity, r2Offset, r2Rim
  );

  float clarity = clamp(staticClarity + r1Clarity + r2Clarity, 0.0, 1.0);
  vec2 dropletOffset = staticOffset + r1Offset + r2Offset;
  float rim = clamp(staticRim + r1Rim + r2Rim, 0.0, 1.0);

  vec4 fog = textureLod(u_tex, coverUv, 3.0);
  vec4 sharp = textureLod(u_tex, coverUv + dropletOffset, 1.0);
  vec4 color = mix(fog, sharp, clarity);

  color.rgb = mix(color.rgb, color.rgb * u_tint, u_tintStrength);
  color.rgb += rim * 0.18;

  outColor = vec4(color.rgb, 1.0);
}
`;

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("rainGlass shader compile error:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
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

  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SRC);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SRC);
  if (!vertexShader || !fragmentShader) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error("rainGlass program link error:", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }

  const buffer = gl.createBuffer();
  if (!buffer) {
    gl.deleteProgram(program);
    return null;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  // A single fullscreen triangle: (-1,-1), (3,-1), (-1,3) covers the whole
  // clip-space quad without a second triangle or an index buffer.
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  if (!texture) {
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    return null;
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  const uTex = gl.getUniformLocation(program, "u_tex");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uRes = gl.getUniformLocation(program, "u_res");
  const uTexRes = gl.getUniformLocation(program, "u_texRes");
  const uTint = gl.getUniformLocation(program, "u_tint");
  const uTintStrength = gl.getUniformLocation(program, "u_tintStrength");

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  let textureReady = false;
  let texWidth = 0;
  let texHeight = 0;
  let raf = 0;
  let last = 0;
  let destroyed = false;
  let contextLostCalled = false;

  // Invisible until the first real frame: with alpha:false the drawing buffer
  // composites as opaque black while the backdrop loads, which would flash
  // behind the app (worst on the light theme). Fade in once ready.
  canvas.style.opacity = "0";
  canvas.style.transition = "opacity 400ms ease";

  const image = new Image();
  image.onload = () => {
    if (destroyed) return;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    texWidth = image.naturalWidth;
    texHeight = image.naturalHeight;
    textureReady = true;
  };
  image.src = options.imageUrl;

  function resize(): void {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function render(t: number): void {
    raf = requestAnimationFrame(render);
    if (t - last < 33) return; // ~30fps is plenty for rain
    last = t;
    if (!textureReady || canvas.width === 0 || canvas.height === 0) return;

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uTex, 0);
    gl.uniform1f(uTime, t / 1000);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform2f(uTexRes, texWidth, texHeight);
    gl.uniform3f(uTint, options.palette.tint[0], options.palette.tint[1], options.palette.tint[2]);
    gl.uniform1f(uTintStrength, options.palette.tintStrength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (canvas.style.opacity === "0") canvas.style.opacity = "1";
  }

  function onVisibility(): void {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (raf === 0 && !destroyed && !contextLostCalled) {
      last = performance.now();
      raf = requestAnimationFrame(render);
    }
  }

  // No webglcontextrestored handling: per spec, context loss is a one-shot
  // signal to the caller to swap to the <img> fallback, not something this
  // module tries to recover from itself.
  function onContextLost(event: Event): void {
    event.preventDefault();
    cancelAnimationFrame(raf);
    raf = 0;
    if (!contextLostCalled) {
      contextLostCalled = true;
      options.onContextLost?.();
    }
  }

  resize();
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onContextLost);
  raf = requestAnimationFrame(render);

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      image.onload = null;
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
```

- [ ] **Step 2: Run the module's tests and verify they still pass**

Run:

```bash
npx vitest run src/components/ambience/rainGlass.test.ts
```

Expected: `3 passed` — the same three tests from Task 2, unchanged, still green (jsdom's `canvas.getContext("webgl2", ...)` still returns `null`, so `startRainGlass` returns `null` before any of the new shader/texture code executes).

- [ ] **Step 3: Lint**

Run:

```bash
npm run source:lint
```

Expected: exits 0 with no reported violations for `src/components/ambience/rainGlass.ts`. If biome reports formatting issues (not lint errors), run `npx biome format --write src/components/ambience/rainGlass.ts` and re-run the lint command.

- [ ] **Step 4: Type-check**

Run:

```bash
npx tsc --noEmit
```

Expected: no output (exit code 0). `tsconfig.json` has `"noEmit": true` and `"strict": true`; every variable narrowed from `gl.createShader`/`createProgram`/`createBuffer`/`createTexture` via an `if (!x) return null;` guard stays narrowed inside the closures below it because each is declared `const`. If TypeScript reports a possibly-null error on `gl`, `program`, `buffer`, or `texture` inside `resize`/`render`/`destroy`, it means one of those was accidentally declared with `let` instead of `const` — fix the declaration, not the type.

- [ ] **Step 5: Check UI patterns (banned-word lint)**

Run:

```bash
node scripts/check-ui-patterns.mjs
```

Expected: passes. This script fails the build if the standalone lowercase word "glass" appears on any line under `src/`, and `src/components/ambience/` is not on its allowlist. The file written in Step 1 above already avoids it (comments use "pane" instead of "glass"; `RainGlassPalette`/`DARK_GLASS`/etc. are safe because the checker's `\bglass\b` pattern is case-sensitive and lowercase "glass" never appears as its own word inside those identifiers). If this fails, search the diff for a literal lowercase "glass" in a comment or string and reword it (e.g. "pane", "window") — do not touch the exported identifier names, they are already compliant.

- [ ] **Step 6: Commit**

```bash
git add src/components/ambience/rainGlass.ts
git commit -m "$(cat <<'EOF'
feat(ambience): photoreal webgl rain-on-glass scene

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>
EOF
)"
```

---

## End of Plan 1

`src/components/ambience/rainGlass.ts` now exists, exports the full contract (`RainGlassPalette`, `DARK_GLASS`, `LIGHT_GLASS`, `RainGlassOptions`, `RainGlassHandle`, `startRainGlass`), and is fully tested for its fallback path. `public/ambience/rain-dark.webp` and `public/ambience/rain-light.webp` exist and are under the size budget. The module is NOT yet wired into the app (this is expected — that is Plan 2's job). Do not modify `src/components/ambience/AmbienceLayer.tsx`, `src/components/ambience/AmbienceLayer.test.tsx`, or `src/components/ambience/rainScene.ts` in this plan.

## Self-Review

- **Spec coverage:** Locked decision 1 (raw WebGL2, no three.js) — Task 3. Locked decision 2 (asset conversion, crop, size budget) — Task 1. Locked decision 3 (shader scope: static + 2 runner layers + fog, no beyond-glass streaks) — Task 3's `staticDroplets`/`runnerLayer`/fog-mix. Locked decision 4's module half (return `null` when WebGL2 unavailable) — Task 2, preserved through Task 3. Locked decision 6 (perf guards) — Task 3's 33 ms gate, visibility pause, dpr clamp, resize handler. Locked decision 7 (`preserveDrawingBuffer: true`) — Task 2/3 context attributes. The "Module" and "Shader uniforms" shared contracts are copied verbatim and implemented exactly. The "Asset prep" commands are copied verbatim into Task 1. Locked decision 5 (scrim overlay) and the `AmbienceLayer.tsx` component contract belong to Plan 2, correctly out of scope here. The "Visual QA method" harness is explicitly called out as Plan 2's job in Global Constraints.
- **Placeholder scan:** No TBD/TODO/"handle edge cases" language. All code shown is complete, runnable file content — the Task 2 stub and Task 3 full file are both given verbatim, not diffs against an unshown base.
- **Type consistency:** `RainGlassPalette`, `RainGlassOptions`, `RainGlassHandle`, and `startRainGlass`'s signature are byte-identical across the Shared Contracts block, Task 2's stub, and Task 3's full implementation. Uniform names (`u_tex`, `u_time`, `u_res`, `u_texRes`, `u_tint`, `u_tintStrength`) match the spec and are used consistently between the GLSL source and the `gl.getUniformLocation` calls. `DARK_GLASS`/`LIGHT_GLASS` values match the spec and the test assertions exactly.
- **Banned-word scan (`scripts/check-ui-patterns.mjs`):** every code block in Task 2 and Task 3 was re-checked for a standalone lowercase "glass" (`\bglass\b`, case-sensitive). Two hits were found and fixed: the test descriptions `"exports the exact dark glass palette"` / `"...light glass palette"` were reworded to `"exports the exact DARK_GLASS values"` / `"...LIGHT_GLASS values"`, and the GLSL comment `"clinging to the glass"` inside `FRAGMENT_SRC` was reworded to `"clinging to the pane"`. Identifiers (`RainGlassPalette`, `DARK_GLASS`, `startRainGlass`, etc.) never match because the checker's pattern is case-sensitive and lowercase "glass" never appears as its own word inside a capitalized compound. Task 3 Step 5 runs the checker directly as a build-time proof.
