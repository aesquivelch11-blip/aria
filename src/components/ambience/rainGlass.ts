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
  tint: [0.94, 0.95, 0.93],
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

// GLSL ES 3.00 droplet-refraction shader, ported from the approved PNW
// drizzle reference (pnw-rain-window.html): static clinging condensation
// plus two runner-drop layers (near/far) that slide down under gravity,
// wiggle, and leave thinning trails that wipe the fog behind them. Rain
// height-field drives screen-space normals for refraction + focus (sharp in
// drop heads, defocused over wet trail haze).
const FRAGMENT_SRC = `#version 300 es
precision highp float;

uniform sampler2D u_tex;
uniform float u_time;
uniform vec2 u_res;
uniform vec2 u_texRes;
uniform vec3 u_tint;
uniform float u_tintStrength;

out vec4 outColor;

const float TIME_SCALE = 0.18;
const float MAX_BLUR = 6.0;
const float MIN_BLUR = 1.25;
const float REFRACT = 0.9;
const float GRAIN = 0.010;

#define S(a, b, t) smoothstep(a, b, t)

float N11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

vec3 N13(float p) {
  vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.11369, 0.13787));
  p3 += dot(p3, p3.yzx + 19.19);
  return fract(vec3((p3.x + p3.y) * p3.z, (p3.x + p3.z) * p3.y, (p3.y + p3.z) * p3.x));
}

float Saw(float b, float t) {
  return S(0.0, b, t) * S(1.0, b, t);
}

// Static condensation: tiny droplets clinging to the pane, slowly fading
// in/out as new moisture condenses.
float StaticDrops(vec2 uv, float t) {
  uv *= 40.0;
  vec2 id = floor(uv);
  uv = fract(uv) - 0.5;
  vec3 n = N13(id.x * 107.45 + id.y * 3543.654);
  vec2 p = (n.xy - 0.5) * 0.7;
  float d = length(uv - p);
  float fade = Saw(0.025, fract(t + n.z));
  return S(0.3, 0.0, d) * fract(n.z * 10.0) * fade;
}

// Running drops: per-cell drops that wiggle down the pane under gravity,
// leaving a thinning trail of micro-droplets behind them. Returns (height,
// trailMask).
vec2 DropLayer(vec2 uv, float t) {
  vec2 UV = uv;
  // Downward scroll. MUST exceed the drop head's peak in-cell rise rate
  // (Saw slope 1.5/0.85 x 0.9 amplitude / gridY 2 ~= 0.79), otherwise heads
  // briefly creep upward mid-cycle. 0.85 keeps every drop falling.
  uv.y += t * 0.85;
  vec2 a = vec2(6.0, 1.0);
  vec2 grid = a * 2.0;
  vec2 id = floor(uv * grid);
  uv.y += N11(id.x); // de-sync columns
  id = floor(uv * grid);
  vec3 n = N13(id.x * 35.2 + id.y * 2376.1);
  vec2 st = fract(uv * grid) - vec2(0.5, 0.0);

  float x = n.x - 0.5;
  float y = UV.y * 20.0;
  float wiggle = sin(y + sin(y)); // meandering path
  x += wiggle * (0.5 - abs(x)) * (n.z - 0.5);
  x *= 0.7;
  float ti = fract(t + n.z);
  y = (Saw(0.85, ti) - 0.5) * 0.9 + 0.5; // accelerate, pause, release

  vec2 p = vec2(x, y);
  float d = length((st - p) * a.yx);
  float mainDrop = S(0.4, 0.0, d);

  // Trail: wide at the head, dissolving behind; only above the drop.
  float r = sqrt(S(1.0, y, st.y));
  float cd = abs(st.x - x);
  float trail = S(0.23 * r, 0.15 * r * r, cd);
  float trailFront = S(-0.02, 0.02, st.y - y);
  trail *= trailFront * r * r;

  // Micro-droplets the runner sheds along its trail.
  float trail2 = S(0.2 * r, 0.0, cd);
  float yy = fract(UV.y * 10.0) + (st.y - 0.5);
  float dd = length(st - vec2(x, yy));
  float droplets = S(0.3, 0.0, dd) * trail2 * trailFront;

  return vec2(mainDrop + droplets * r * trailFront, trail);
}

// Combined rain height-field. Each layer gets a different parallax weight so
// drops sit at visibly different depths on the pane.
vec2 RainField(vec2 uv, vec2 par, float t) {
  float s = StaticDrops(uv + par * 0.4, t) * 1.1; // clinging film
  vec2 m1 = DropLayer(uv + par, t) * 0.9; // near runners
  vec2 m2 = DropLayer((uv + par * 0.65) * 1.85, t) * 0.55; // far runners
  float c = S(0.3, 1.0, s + m1.x + m2.x); // soft merge
  return vec2(c, max(m1.y, m2.y * 0.8));
}

// 16-tap golden-angle disc blur -- the wet-pane defocus.
vec3 BlurSample(vec2 uv, float radius) {
  vec2 px = radius / u_res;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float a = fi * 2.39996;
    float r = sqrt((fi + 0.5) / 16.0);
    acc += texture(u_tex, uv + vec2(cos(a), sin(a)) * r * px).rgb;
  }
  return acc / 16.0;
}

void main() {
  vec2 vUv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  vec2 cuv = (vUv - 0.5) * vec2(aspect, 1.0);

  // Whisper of autonomous drift so the pane feels alive even untouched.
  vec2 par = vec2(sin(u_time * 0.13), cos(u_time * 0.11)) * 0.004;

  float t = u_time * TIME_SCALE;

  // Rain height-field -> screen-space normals (cheap, smooth).
  vec2 drops = RainField(cuv, par, t);
  vec2 n = vec2(dFdx(drops.x), dFdy(drops.x));

  // Focus: sharp inside drop heads, defocused over wet trails.
  float focus = mix(MAX_BLUR - drops.y, MIN_BLUR, S(0.1, 0.2, drops.x));

  // Cover-fit the plate to the viewport, then let it drift against the
  // drops (background moves least -> layered depth).
  float texAspect = u_texRes.x / u_texRes.y;
  vec2 scale = aspect > texAspect
    ? vec2(1.0, aspect / texAspect)
    : vec2(texAspect / aspect, 1.0);
  vec2 bgUv = (vUv - 0.5) * scale + 0.5 + par * 0.35;

  // Refraction: droplets act as lenses, flipping the scene inside.
  vec2 refr = clamp(-n * REFRACT, vec2(-0.06), vec2(0.06));
  vec3 col = BlurSample(bgUv + refr, focus * 1.5);

  // Faint condensation haze along trails.
  col = mix(col, vec3(0.42, 0.47, 0.50), drops.y * 0.06);

  // Glass material: soft interior reflections -- a diagonal ambient sheen
  // and a faint bounce off the interior sill below (stands in for the
  // per-droplet specular highlight).
  float sheen = S(0.55, 0.0, abs(vUv.x + vUv.y * 0.35 - 0.95)) * 0.05;
  float sill = S(0.22, 0.0, vUv.y) * 0.04;
  col += (sheen + sill) * vec3(0.75, 0.85, 0.95);

  col = mix(col, col * u_tint, u_tintStrength);

  // Film grain.
  col += (N11(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + fract(u_time) * 43.7) - 0.5) * GRAIN;

  outColor = vec4(col, 1.0);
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
