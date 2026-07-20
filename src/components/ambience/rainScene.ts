// Rain-on-the-window ambient scene. Pure Canvas 2D, zero dependencies.
// The scene is artwork, not UI chrome: colors are hardcoded per theme on
// purpose and must NOT join the semantic token system.
// ponytail: procedural silhouettes + two small particle loops; if this ever
// feels flat the upgrade path is richer parallax layers, not a video file.

export interface ScenePalette {
  skyTop: string;
  skyBottom: string;
  ridge: string;
  midTrees: string;
  nearTrees: string;
  mist: string;
  rain: string;
  droplet: string;
  scrim: string;
  scrimAlpha: number;
}

/** Twilight rain — pairs with the Dark theme. */
export const DARK_PALETTE: ScenePalette = {
  skyTop: "#141a17",
  skyBottom: "#1b2320",
  ridge: "#182019",
  midTrees: "#141b15",
  nearTrees: "#101610",
  mist: "rgba(178, 184, 179, 0.05)",
  rain: "rgba(176, 205, 188, 0.16)",
  droplet: "rgba(230, 233, 230, 0.10)",
  scrim: "#171917",
  scrimAlpha: 0.42,
};

/** Foggy morning — pairs with the Light theme. */
export const LIGHT_PALETTE: ScenePalette = {
  skyTop: "#e7ebe7",
  skyBottom: "#eff1ee",
  ridge: "#d4dad4",
  midTrees: "#c4cdc5",
  nearTrees: "#b1bbb2",
  mist: "rgba(255, 255, 255, 0.35)",
  rain: "rgba(71, 105, 90, 0.14)",
  droplet: "rgba(38, 43, 39, 0.08)",
  scrim: "#f3f4f2",
  scrimAlpha: 0.38,
};

interface Streak {
  x: number;
  y: number;
  len: number;
  speed: number;
}

interface Runner {
  x: number;
  y: number;
  r: number;
  vy: number;
}

export interface RainSceneHandle {
  destroy(): void;
}

/** Deterministic RNG so the forest is the same forest every launch. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawFir(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  for (let tier = 0; tier < 3; tier++) {
    const tierH = h * (0.45 - 0.08 * tier);
    const tierW = h * (0.42 - 0.09 * tier);
    const tierBase = baseY - h * 0.3 * tier;
    ctx.beginPath();
    ctx.moveTo(x - tierW, tierBase);
    ctx.lineTo(x + tierW, tierBase);
    ctx.lineTo(x, tierBase - tierH);
    ctx.closePath();
    ctx.fill();
  }
}

function buildBackdrop(
  width: number,
  height: number,
  p: ScenePalette,
): HTMLCanvasElement {
  const backdrop = document.createElement("canvas");
  backdrop.width = width;
  backdrop.height = height;
  const ctx = backdrop.getContext("2d");
  if (!ctx) return backdrop;

  const rand = mulberry32(20260714);
  const horizon = height * 0.52;

  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, p.skyTop);
  sky.addColorStop(1, p.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 2);

  // Distant ridge line
  ctx.fillStyle = p.ridge;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= width; x += 16) {
    ctx.lineTo(
      x,
      horizon - 12 - 9 * Math.sin(x / 170) - 5 * Math.sin(x / 53 + 2),
    );
  }
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Mid fir line along the horizon
  for (let x = -10; x < width + 20; x += 14 + rand() * 18) {
    drawFir(ctx, x, horizon + 16, 34 + rand() * 30, p.midTrees);
  }
  ctx.fillStyle = p.midTrees;
  ctx.fillRect(0, horizon + 14, width, height - horizon - 14);

  // Low mist hanging in front of the mid trees
  ctx.fillStyle = p.mist;
  ctx.fillRect(0, horizon + 4, width, 26);

  // Near firs rising from the bottom edge
  for (let x = -20; x < width + 40; x += 26 + rand() * 34) {
    drawFir(
      ctx,
      x,
      height + 30,
      height * 0.34 + rand() * height * 0.14,
      p.nearTrees,
    );
  }

  // Dim the whole scene toward the app background so it stays behind the work
  ctx.fillStyle = p.scrim;
  ctx.globalAlpha = p.scrimAlpha;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;

  // Static micro-droplets clinging to the windowpane
  ctx.strokeStyle = p.droplet;
  for (let i = 0; i < 110; i++) {
    const r = 0.6 + rand() * 1.8;
    ctx.beginPath();
    ctx.arc(rand() * width, rand() * height, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  return backdrop;
}

/**
 * Starts the scene on the given canvas. Pass `animate: false` for a single
 * static frame (used for prefers-reduced-motion). Returns a handle whose
 * `destroy()` cancels the loop and removes all listeners.
 *
 * Safe in test environments: if the 2D context is unavailable (jsdom),
 * returns an inert handle.
 */
export function startRainScene(
  canvas: HTMLCanvasElement,
  palette: ScenePalette,
  options: { animate?: boolean } = {},
): RainSceneHandle {
  const animate = options.animate !== false;
  const ctxRaw = canvas.getContext("2d");
  if (!ctxRaw) return { destroy() {} };
  const ctx: CanvasRenderingContext2D = ctxRaw;

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const rand = mulberry32(Date.now() >>> 0);

  let width = 0;
  let height = 0;
  let backdrop: HTMLCanvasElement | null = null;
  let paneLayer: HTMLCanvasElement | null = null;
  let paneCtx: CanvasRenderingContext2D | null = null;
  let streaks: Streak[] = [];
  let runners: Runner[] = [];
  let raf = 0;
  let last = 0;

  function drawStill(): void {
    if (!backdrop) return;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(backdrop, 0, 0, width, height);
  }

  function resize(): void {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    backdrop = buildBackdrop(width, height, palette);
    paneLayer = document.createElement("canvas");
    paneLayer.width = width;
    paneLayer.height = height;
    paneCtx = paneLayer.getContext("2d");
    const count = Math.min(60, Math.round(width / 28));
    streaks = Array.from({ length: count }, () => ({
      x: rand() * width,
      y: rand() * height,
      len: 14 + rand() * 14,
      speed: 130 + rand() * 90,
    }));
    runners = [];
    drawStill();
  }

  function frame(t: number): void {
    raf = requestAnimationFrame(frame);
    if (t - last < 33) return; // ~30fps is plenty for rain
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (!backdrop || !paneCtx || !paneLayer) return;

    // Rain falling over the forest, beyond the window
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(backdrop, 0, 0, width, height);
    ctx.strokeStyle = palette.rain;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const s of streaks) {
      s.y += s.speed * dt;
      if (s.y > height) {
        s.y = -s.len;
        s.x = rand() * width;
      }
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - 2, s.y + s.len);
    }
    ctx.stroke();

    // Droplets running down the pane, each leaving a slowly fading trail
    paneCtx.globalCompositeOperation = "destination-out";
    paneCtx.fillStyle = "rgba(0, 0, 0, 0.02)";
    paneCtx.fillRect(0, 0, width, height);
    paneCtx.globalCompositeOperation = "source-over";
    if (runners.length < 5 && rand() < dt * 0.5) {
      runners.push({
        x: rand() * width,
        y: -4,
        r: 1.6 + rand() * 1.6,
        vy: 12 + rand() * 20,
      });
    }
    paneCtx.fillStyle = palette.droplet;
    for (const d of runners) {
      d.vy = Math.min(90, d.vy + 30 * dt);
      d.y += d.vy * dt;
      d.x += Math.sin(d.y / 16) * 0.35;
      paneCtx.beginPath();
      paneCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      paneCtx.fill();
    }
    runners = runners.filter((d) => d.y < height + 8);
    ctx.drawImage(paneLayer, 0, 0);
  }

  function onVisibility(): void {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (animate && raf === 0) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  resize();
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibility);
  if (animate) raf = requestAnimationFrame(frame);

  return {
    destroy() {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
