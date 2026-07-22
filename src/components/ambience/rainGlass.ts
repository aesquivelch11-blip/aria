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
    console.error(
      "rainGlass shader compile error:",
      gl.getShaderInfoLog(shader),
    );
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
    console.error(
      "rainGlass program link error:",
      gl.getProgramInfoLog(program),
    );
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
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );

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
    if (!gl) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function render(t: number): void {
    if (!gl) return;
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
    gl.uniform3f(
      uTint,
      options.palette.tint[0],
      options.palette.tint[1],
      options.palette.tint[2],
    );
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
