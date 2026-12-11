/**
 * Hyper-Realistic Tactile Material, Physics, Light & Shadow Engine
 *
 * Procedurally generates high-resolution (2048x2048) Normal Maps & Bump/Height Maps
 * via WebGL fragment shaders (with high-res HTML5 2D Canvas fallback) and evaluates
 * directional PBR lighting (Lambertian diffuse + GGX/Blinn-Phong specular + cavity AO)
 * plus physically calculated Z-index cast shadows and Ambient Occlusion across all layers.
 */

export type TactileSurfaceId = 'workspace' | 'calendar' | 'cover' | 'notebook' | 'timeline';

export type PbrTextureResolution = 1500 | 2048;

export interface TactilePbrSettings {
  grainIntensity: number; // 0..200 (default 100)
  lightAngleDeg: number; // 0..360 (default 45 = top-left key light)
  shadowDepth: number; // 20..200 (default 100)
  resolution?: PbrTextureResolution; // 1500 (default) or 2048 (2K)
}

export interface TactileMaterialSpec {
  id: TactileSurfaceId;
  roughness: number; // 0..1
  normalScale: number; // bump relief depth multiplier
  specularStrength: number; // micro-highlight strength along raised peaks
  patternMode: number; // 0 = architectural matte desk, 1 = uncoated cardstock, 2 = woven linen/leather, 3 = heavy matte paper fibers
}

export interface TactileMapBundle {
  workspace: string;
  calendar: string;
  cover: string;
  notebook: string;
  resolution: number;
  engine: 'webgl' | 'canvas2d';
}

export interface LayeredShadowPhysics {
  lightVecX: number;
  lightVecY: number;
  shadowVecX: number;
  shadowVecY: number;
  /** Layer 1: Calendar (Back) -> soft contact shadow onto Workspace Background */
  calendarShadow: string;
  /** Layer 2: Decorative Cover (Middle) -> distinct directional shadow onto Calendar beneath */
  coverShadow: string;
  /** Layer 3: Open Notebook (Front) -> deep elevated shadow + AO onto Cover & Calendar */
  notebookFilterLeft: string;
  notebookFilterRight: string;
  notebookFilterClosed: string;
  /** Side Panels (Timeline & Rails) -> synchronized directional cast shadow */
  timelineShadow: string;
  sideRailShadow: string;
  /** Dynamic workspace ambient light gradient following the key light direction */
  workspaceLightGradient: string;
  /** Dynamic page-arch illumination shift driven by lightAngleDeg */
  pageLightShiftPctLeft: number;
  pageLightShiftPctRight: number;
  pageCreaseBoost: number;
}

export const DEFAULT_TACTILE_PBR_SETTINGS: TactilePbrSettings = {
  grainIntensity: 100,
  lightAngleDeg: 45,
  shadowDepth: 100,
  resolution: 1500,
};

export const TACTILE_MATERIAL_SPECS: Record<Exclude<TactileSurfaceId, 'timeline'>, TactileMaterialSpec> = {
  workspace: {
    id: 'workspace',
    roughness: 0.9,
    normalScale: 0.78,
    specularStrength: 0.14,
    patternMode: 0,
  },
  calendar: {
    id: 'calendar',
    roughness: 0.8,
    normalScale: 1.12,
    specularStrength: 0.24,
    patternMode: 1,
  },
  cover: {
    id: 'cover',
    roughness: 0.55,
    normalScale: 2.35,
    specularStrength: 0.68,
    patternMode: 2,
  },
  notebook: {
    id: 'notebook',
    roughness: 0.88,
    normalScale: 1.18,
    specularStrength: 0.18,
    patternMode: 3,
  },
};

const DEFAULT_TEXTURE_RESOLUTION: PbrTextureResolution = 1500;

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

/**
 * Procedural 1500px / 2K (2048px) PBR Normal/Height/Lighting Fragment Shader.
 * Evaluates a material-specific continuous height field H(uv), derives finite-difference
 * Normal Map N = normalize(-dH/dx * normalScale, -dH/dy * normalScale, 1.0), and shades
 * with directional Key Light (top-left 45° default) + GGX-inspired micro-specular peaks
 * + micro-groove ambient occlusion into a neutral-50% luminance modulation map.
 */
const FRAGMENT_SHADER_SRC = `
  precision highp float;
  varying vec2 v_uv;

  uniform float u_mode;
  uniform float u_roughness;
  uniform float u_normalScale;
  uniform float u_specStrength;
  uniform float u_grainIntensity;
  uniform float u_resolution;
  uniform vec3 u_lightDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.04 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  // Tileable periodic noise helper for crisp seamless 2048x2048 height maps
  float heightField(vec2 uv) {
    // 0: Architectural Matte Desk / Travertine Mineral Grain (roughness 0.90)
    if (u_mode < 0.5) {
      float macro = fbm(uv * 22.0);
      float mid = fbm(uv * 88.0 + vec2(4.2, 9.1));
      float micro = vnoise(uv * 320.0);
      float speckle = vnoise(uv * 680.0);
      return macro * 0.34 + mid * 0.32 + micro * 0.22 + speckle * 0.12;
    }

    // 1: Thick Uncoated Cardstock Paper Relief (Calendar, roughness 0.80)
    if (u_mode < 1.5) {
      float pulp = fbm(uv * 54.0);
      float tooth = vnoise(uv * 260.0);
      float fibersA = vnoise(vec2(uv.x * 420.0, uv.y * 95.0));
      float fibersB = vnoise(vec2(uv.x * 110.0, uv.y * 380.0));
      float emboss = vnoise(uv * 540.0);
      return pulp * 0.28 + tooth * 0.28 + (fibersA + fibersB) * 0.15 + emboss * 0.14;
    }

    // 2: Deeply Textured Woven Linen + Pebble Leather Grain (Cover, roughness 0.55)
    if (u_mode < 2.5) {
      // Woven warp & weft threads with organic irregular tension
      vec2 wuv = uv * 210.0;
      float jitter = (fbm(uv * 32.0) - 0.5) * 1.4;
      float warp = sin((wuv.x + jitter) * 3.14159265);
      float weft = sin((wuv.y - jitter) * 3.14159265);
      float weave = (warp * warp * 0.55 + weft * weft * 0.55) * 0.5 + 0.25 * (warp * weft);
      // Natural full-grain leather cell pebbles layered subtly beneath weave
      float leatherCells = fbm(uv * 72.0);
      float leatherPores = 1.0 - smoothstep(0.66, 0.92, vnoise(uv * 165.0));
      float fineGrain = vnoise(uv * 480.0);
      return weave * 0.44 + leatherCells * 0.28 + leatherPores * 0.16 + fineGrain * 0.12;
    }

    // 3: Heavy Tactile Matte Cotton Paper Fibers (Open Notebook, roughness 0.88)
    float laidLines = 0.5 + 0.5 * sin(uv.y * 620.0 + fbm(uv * 28.0) * 3.5);
    float cotton = fbm(uv * 64.0);
    float fiberH = vnoise(vec2(uv.x * 130.0, uv.y * 520.0));
    float fiberV = vnoise(vec2(uv.x * 460.0, uv.y * 140.0));
    float fineTooth = vnoise(uv * 640.0);
    return cotton * 0.30 + laidLines * 0.14 + fiberH * 0.20 + fiberV * 0.18 + fineTooth * 0.18;
  }

  void main() {
    // High-resolution finite difference step across 1500px or 2K (2048px) texels
    float texel = 1.0 / max(1024.0, u_resolution);
    float hC = heightField(v_uv);
    float hL = heightField(v_uv - vec2(texel * 1.5, 0.0));
    float hR = heightField(v_uv + vec2(texel * 1.5, 0.0));
    float hD = heightField(v_uv - vec2(0.0, texel * 1.5));
    float hU = heightField(v_uv + vec2(0.0, texel * 1.5));

    float strength = u_normalScale * u_grainIntensity * 3.2;
    vec3 N = normalize(vec3((hL - hR) * strength, (hD - hU) * strength, 1.0));
    vec3 L = normalize(u_lightDir);
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H = normalize(L + V);

    // Physically based diffuse + micro-facet specular peak response
    float ndotl = max(dot(N, L), 0.0);
    float baseNdotl = max(L.z, 0.001);
    float diffuseDelta = (ndotl - baseNdotl) * (1.35 + (1.0 - u_roughness) * 0.6);

    float shininess = mix(42.0, 6.0, clamp(u_roughness, 0.05, 0.98));
    float spec = pow(max(dot(N, H), 0.0), shininess) * u_specStrength * (1.15 - u_roughness * 0.65);

    // Micro-cavity Ambient Occlusion inside grooves (darken troughs subtly)
    float cavityAo = (hC - 0.5) * 0.22 * u_grainIntensity;

    // Encode into neutral-gray 0.50 overlay/soft-light modulation buffer
    float lum = clamp(0.5 + diffuseDelta * 0.42 + spec * 0.52 + cavityAo, 0.06, 0.96);

    // Warm sunlit peak tint + cool-umber groove micro-shadow tint
    vec3 warmPeak = vec3(1.02, 1.00, 0.97);
    vec3 umberGroove = vec3(0.95, 0.93, 0.90);
    vec3 tint = mix(umberGroove, warmPeak, smoothstep(0.35, 0.68, lum));
    vec3 finalCol = clamp(vec3(lum) * tint, 0.0, 1.0);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

let sharedWebGlCanvas: HTMLCanvasElement | null = null;
let sharedGl: WebGLRenderingContext | null = null;
let sharedProgram: WebGLProgram | null = null;
let sharedQuadBuffer: WebGLBuffer | null = null;
let webglInitFailed = false;

let activeObjectUrls: string[] = [];

function initSharedWebGl(resolution: number): boolean {
  if (webglInitFailed || typeof document === 'undefined') return false;
  if (sharedGl && sharedProgram && sharedWebGlCanvas) {
    if (sharedWebGlCanvas.width !== resolution || sharedWebGlCanvas.height !== resolution) {
      sharedWebGlCanvas.width = resolution;
      sharedWebGlCanvas.height = resolution;
    }
    return true;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = resolution;
    canvas.height = resolution;
    const gl =
      (canvas.getContext('webgl', {
        preserveDrawingBuffer: true,
        antialias: false,
        alpha: false,
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl', {
        preserveDrawingBuffer: true,
        antialias: false,
        alpha: false,
      }) as WebGLRenderingContext | null);

    if (!gl) {
      webglInitFailed = true;
      return false;
    }

    const compileShader = (type: number, source: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) {
      webglInitFailed = true;
      return false;
    }

    const prog = gl.createProgram();
    if (!prog) {
      webglInitFailed = true;
      return false;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      webglInitFailed = true;
      return false;
    }

    const buf = gl.createBuffer();
    if (!buf) {
      webglInitFailed = true;
      return false;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    sharedWebGlCanvas = canvas;
    sharedGl = gl;
    sharedProgram = prog;
    sharedQuadBuffer = buf;
    return true;
  } catch {
    webglInitFailed = true;
    return false;
  }
}

function getKeyLightVector3(lightAngleDeg: number): [number, number, number] {
  // 45° = Top-Left directional key light shining toward Bottom-Right (+X, +Y in screen space)
  // In UV space (Y up), top-left means lx < 0, ly > 0 when angle = 45°
  const rad = (lightAngleDeg * Math.PI) / 180;
  const elevationRad = (38 * Math.PI) / 180;
  const cosElev = Math.cos(elevationRad);
  const lx = -Math.cos(rad) * cosElev;
  const ly = Math.sin(rad) * cosElev;
  const lz = Math.sin(elevationRad);
  return [lx, ly, lz];
}

function renderMaterialWebGlToUrl(
  spec: TactileMaterialSpec,
  settings: TactilePbrSettings,
  resolution: PbrTextureResolution
): string | null {
  if (
    !initSharedWebGl(resolution) ||
    !sharedGl ||
    !sharedProgram ||
    !sharedWebGlCanvas ||
    !sharedQuadBuffer
  ) {
    return null;
  }
  const gl = sharedGl;
  const prog = sharedProgram;

  gl.viewport(0, 0, resolution, resolution);
  gl.useProgram(prog);

  const posLoc = gl.getAttribLocation(prog, 'a_pos');
  gl.bindBuffer(gl.ARRAY_BUFFER, sharedQuadBuffer);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const [lx, ly, lz] = getKeyLightVector3(settings.lightAngleDeg);
  const intensity = Math.max(0, Math.min(2.2, settings.grainIntensity / 100));

  gl.uniform1f(gl.getUniformLocation(prog, 'u_mode'), spec.patternMode);
  gl.uniform1f(gl.getUniformLocation(prog, 'u_roughness'), spec.roughness);
  gl.uniform1f(gl.getUniformLocation(prog, 'u_normalScale'), spec.normalScale);
  gl.uniform1f(gl.getUniformLocation(prog, 'u_specStrength'), spec.specularStrength);
  gl.uniform1f(gl.getUniformLocation(prog, 'u_grainIntensity'), intensity);
  gl.uniform1f(gl.getUniformLocation(prog, 'u_resolution'), resolution);
  gl.uniform3f(gl.getUniformLocation(prog, 'u_lightDir'), lx, ly, lz);

  gl.drawArrays(gl.TRIANGLES, 0, 6);
  gl.finish();

  return sharedWebGlCanvas.toDataURL('image/png');
}

/**
 * Pure 2D Canvas 1500px / 2K (2048px) procedural Bump/Normal lighting fallback when WebGL is unavailable.
 */
function renderMaterialCanvas2DFallback(
  spec: TactileMaterialSpec,
  settings: TactilePbrSettings,
  resolution: PbrTextureResolution
): string {
  if (typeof document === 'undefined') return '';
  const size = resolution;
  // Synthesize crisp 512x512 procedural normal tile and stamp seamlessly across a full 2048x2048 high-res surface
  const tileSize = 512;
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = tileSize;
  tileCanvas.height = tileSize;
  const tctx = tileCanvas.getContext('2d');
  if (!tctx) return '';

  const img = tctx.createImageData(tileSize, tileSize);
  const data = img.data;
  const [lx, ly, lz] = getKeyLightVector3(settings.lightAngleDeg);
  const intensity = Math.max(0, Math.min(2.2, settings.grainIntensity / 100));
  const seedBase = (spec.patternMode + 1) * 9187;

  const heightAt = (x: number, y: number): number => {
    const wx = ((x % tileSize) + tileSize) % tileSize;
    const wy = ((y % tileSize) + tileSize) % tileSize;
    const n1 = Math.sin(wx * 12.9898 + wy * 78.233 + seedBase) * 43758.5453;
    const rnd = n1 - Math.floor(n1);
    if (spec.patternMode === 2) {
      // Woven linen + leather grain
      const warp = Math.sin((wx / tileSize) * Math.PI * 64);
      const weft = Math.sin((wy / tileSize) * Math.PI * 64);
      return 0.5 + (warp * warp * 0.35 + weft * weft * 0.35 - 0.35) + (rnd - 0.5) * 0.32;
    }
    if (spec.patternMode === 3) {
      // Paper fibers + subtle laid lines
      const laid = Math.sin((wy / tileSize) * Math.PI * 96) * 0.14;
      return 0.5 + laid + (rnd - 0.5) * 0.36;
    }
    return 0.5 + (rnd - 0.5) * (spec.patternMode === 1 ? 0.34 : 0.24);
  };

  for (let y = 0; y < tileSize; y++) {
    for (let x = 0; x < tileSize; x++) {
      const hC = heightAt(x, y);
      const hL = heightAt(x - 1, y);
      const hR = heightAt(x + 1, y);
      const hD = heightAt(x, y + 1);
      const hU = heightAt(x, y - 1);

      const s = spec.normalScale * intensity * 2.2;
      let nx = (hL - hR) * s;
      let ny = (hD - hU) * s;
      let nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
      const diffuseDelta = (ndotl - lz) * 1.4;
      const lum = Math.max(18, Math.min(242, Math.round((0.5 + diffuseDelta * 0.45 + (hC - 0.5) * 0.18 * intensity) * 255)));
      const idx = (y * tileSize + x) * 4;
      data[idx] = lum;
      data[idx + 1] = lum;
      data[idx + 2] = lum;
      data[idx + 3] = 255;
    }
  }
  tctx.putImageData(img, 0, 0);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = size;
  outCanvas.height = size;
  const octx = outCanvas.getContext('2d');
  if (!octx) return tileCanvas.toDataURL('image/png');
  const pat = octx.createPattern(tileCanvas, 'repeat');
  if (pat) {
    octx.fillStyle = pat;
    octx.fillRect(0, 0, size, size);
  }
  return outCanvas.toDataURL('image/png');
}

function dataUrlToBlobUrl(dataUrl: string): string {
  try {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bin = atob(parts[1]);
    const len = bin.length;
    const arr = new Uint8Array(len);
    for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
    const blob = new Blob([arr], { type: mime });
    const url = URL.createObjectURL(blob);
    activeObjectUrls.push(url);
    return url;
  } catch {
    return dataUrl;
  }
}

/**
 * Generates or re-shades all 4 high-resolution (1500px or 2K/2048px) PBR Normal/Bump Light Maps
 * synchronized to the current directional Key Light Angle and Texture Roughness/Grain Intensity.
 */
export function buildTactilePbrMapBundle(settings: TactilePbrSettings): TactileMapBundle {
  const prevUrls = activeObjectUrls;
  activeObjectUrls = [];
  const resolution: PbrTextureResolution =
    settings.resolution === 2048 ? 2048 : DEFAULT_TEXTURE_RESOLUTION;

  let usedWebGl = false;
  const renderOne = (id: Exclude<TactileSurfaceId, 'timeline'>): string => {
    const spec = TACTILE_MATERIAL_SPECS[id];
    const webglData = renderMaterialWebGlToUrl(spec, settings, resolution);
    if (webglData) {
      usedWebGl = true;
      return dataUrlToBlobUrl(webglData);
    }
    return dataUrlToBlobUrl(renderMaterialCanvas2DFallback(spec, settings, resolution));
  };

  const bundle: TactileMapBundle = {
    workspace: renderOne('workspace'),
    calendar: renderOne('calendar'),
    cover: renderOne('cover'),
    notebook: renderOne('notebook'),
    resolution,
    engine: usedWebGl ? 'webgl' : 'canvas2d',
  };

  // Defer revoking old URLs slightly so painted frames never flash blank
  if (prevUrls.length > 0 && typeof window !== 'undefined') {
    window.setTimeout(() => {
      prevUrls.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      });
    }, 350);
  }

  return bundle;
}

/**
 * Computes physically accurate, Z-index layered cast shadows & Ambient Occlusion
 * driven by the real-time Key Light Angle (default 45° top-left) and Shadow Depth.
 */
export function computeLayeredShadowPhysics(
  settings: TactilePbrSettings,
  isDark: boolean
): LayeredShadowPhysics {
  const rad = (settings.lightAngleDeg * Math.PI) / 180;
  // Light originates from direction (-cos(a), -sin(a)) in screen coordinates:
  // At 45°: light is at Top-Left (-0.707, -0.707), casting shadows toward Bottom-Right (+0.707, +0.707)
  const lightVecX = -Math.cos(rad);
  const lightVecY = -Math.sin(rad);
  const shadowVecX = -lightVecX;
  const shadowVecY = -lightVecY;

  const d = Math.max(0.2, Math.min(2.0, settings.shadowDepth / 100));
  const inkRgb = isDark ? '0, 0, 0' : '26, 18, 11';
  const alphaBoost = isDark ? 1.55 : 1.0;

  const clampA = (a: number) => Math.min(0.88, +(a * alphaBoost).toFixed(3));
  const px = (v: number) => `${Math.round(v * 10) / 10}px`;

  // Layer 1 (Red Calendar - Back): Soft tight contact AO + gentle shadow onto Workspace Background
  const calX = shadowVecX * 7 * d;
  const calY = shadowVecY * 7 * d + 2 * d;
  const calendarShadow = [
    `${px(calX)} ${px(calY)} ${px(16 * d)} rgba(${inkRgb}, ${clampA(0.14 * d)})`,
    `${px(shadowVecX * 2.5 * d)} ${px(shadowVecY * 2.5 * d + 1)} ${px(5 * d)} rgba(${inkRgb}, ${clampA(0.16 * d)})`,
    `0 1px 2px rgba(${inkRgb}, ${clampA(0.12)})`,
    isDark
      ? `inset ${px(-shadowVecX * 1)} ${px(-shadowVecY * 1)} 0 rgba(255, 244, 224, 0.06)`
      : `inset ${px(-shadowVecX * 1.2)} ${px(-shadowVecY * 1.2)} 0 rgba(255, 255, 252, 0.85)`,
  ].join(', ');

  // Layer 2 (Green Cover - Middle): Elevated above Calendar -> distinct directional cast shadow + AO onto Calendar
  const covX = shadowVecX * 15 * d;
  const covY = shadowVecY * 15 * d + 4 * d;
  const coverShadow = [
    `${px(covX)} ${px(covY)} ${px(26 * d)} rgba(${inkRgb}, ${clampA(0.32 * d)})`,
    `${px(shadowVecX * 5.5 * d)} ${px(shadowVecY * 5.5 * d + 2)} ${px(10 * d)} rgba(${inkRgb}, ${clampA(0.26 * d)})`,
    `-2px 1px 0 ${isDark ? '#2A231D' : '#EFE8DB'}`,
    `-4px 2px 0 ${isDark ? '#201A15' : '#DDD3C2'}`,
    `-5.5px 3px 0 ${isDark ? '#17120F' : '#CBC0AD'}`,
    `inset ${px(-shadowVecX * 1.4)} ${px(-shadowVecY * 1.4)} 2px rgba(255, 250, 240, ${isDark ? 0.14 : 0.34})`,
  ].join(', ');

  // Layer 3 (Black Open Notebook - Front): Elevated highest -> deep dramatic directional shadow + AO onto Cover & Calendar
  const nbX = shadowVecX * 22 * d;
  const nbY = shadowVecY * 22 * d + 6 * d;
  const nbAoX = shadowVecX * 6 * d;
  const nbAoY = shadowVecY * 6 * d + 2.5 * d;
  const notebookFilterLeft = [
    `drop-shadow(${px(nbX)} ${px(nbY)} ${px(30 * d)} rgba(${inkRgb}, ${clampA(0.36 * d)}))`,
    `drop-shadow(${px(nbAoX)} ${px(nbAoY)} ${px(10 * d)} rgba(${inkRgb}, ${clampA(0.28 * d)}))`,
  ].join(' ');

  const notebookFilterRight = [
    `drop-shadow(${px(nbX * 0.92)} ${px(nbY)} ${px(28 * d)} rgba(${inkRgb}, ${clampA(0.32 * d)}))`,
    `drop-shadow(${px(nbAoX * 0.9)} ${px(nbAoY)} ${px(9 * d)} rgba(${inkRgb}, ${clampA(0.25 * d)}))`,
  ].join(' ');

  const notebookFilterClosed = [
    `drop-shadow(${px(covX * 1.15)} ${px(covY * 1.15)} ${px(28 * d)} rgba(${inkRgb}, ${clampA(0.36 * d)}))`,
    `drop-shadow(${px(nbAoX * 0.85)} ${px(nbAoY * 0.85)} ${px(10 * d)} rgba(${inkRgb}, ${clampA(0.24 * d)}))`,
  ].join(' ');

  // Side Timeline Panel & Architectural Rails
  const tlX = shadowVecX * 12 * d;
  const tlY = shadowVecY * 12 * d + 3 * d;
  const timelineShadow = [
    `${px(tlX)} ${px(tlY)} ${px(24 * d)} rgba(${inkRgb}, ${clampA(0.24 * d)})`,
    `${px(shadowVecX * 3.5 * d)} ${px(shadowVecY * 3.5 * d + 1)} ${px(8 * d)} rgba(${inkRgb}, ${clampA(0.18 * d)})`,
    `inset 0 1px 1px rgba(255, 236, 212, ${isDark ? 0.1 : 0.22})`,
    `inset 0 -2px 5px rgba(15, 10, 6, ${isDark ? 0.58 : 0.4})`,
  ].join(', ');

  const sideRailShadow = [
    `${px(shadowVecX * 6 * d)} ${px(shadowVecY * 6 * d + 2)} ${px(14 * d)} rgba(${inkRgb}, ${clampA(0.14 * d)})`,
    `0 1px 3px rgba(${inkRgb}, ${clampA(0.1)})`,
  ].join(', ');

  // Key-light radial illumination sweep across the 1920x1080 architectural desk surface
  const lightSpotX = Math.round(50 + lightVecX * 38);
  const lightSpotY = Math.round(50 + lightVecY * 38);
  const workspaceLightGradient = isDark
    ? `radial-gradient(ellipse 90% 85% at ${lightSpotX}% ${lightSpotY}%, rgba(255, 238, 210, 0.08) 0%, rgba(18, 15, 12, 0.0) 56%, rgba(0, 0, 0, 0.34) 100%)`
    : `radial-gradient(ellipse 95% 90% at ${lightSpotX}% ${lightSpotY}%, rgba(255, 253, 248, 0.52) 0%, rgba(240, 234, 223, 0.12) 52%, rgba(74, 58, 42, 0.14) 100%)`;

  // Shift specular crest across the curved open-notebook pages as the light rotates
  const pageLightShiftPctLeft = Math.round(44 + lightVecX * 18);
  const pageLightShiftPctRight = Math.round(44 + lightVecX * 18);
  const pageCreaseBoost = +(0.82 + 0.38 * d).toFixed(2);

  return {
    lightVecX,
    lightVecY,
    shadowVecX,
    shadowVecY,
    calendarShadow,
    coverShadow,
    notebookFilterLeft,
    notebookFilterRight,
    notebookFilterClosed,
    timelineShadow,
    sideRailShadow,
    workspaceLightGradient,
    pageLightShiftPctLeft,
    pageLightShiftPctRight,
    pageCreaseBoost,
  };
}

/**
 * Loads a local texture file cleanly capped at 1500px or 2K (2048px) — no 4K memory bloat.
 * Preserves native pixels if the file is already within the target cap.
 */
export function loadCappedLocalTexture(
  file: File,
  maxDim: PbrTextureResolution = 1500
): Promise<{ url: string; name: string; width: number; height: number; sizeMb: string }> {
  return new Promise((resolve, reject) => {
    try {
      const objectUrl = URL.createObjectURL(file);
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      const img = new Image();
      img.onload = () => {
        const nw = img.naturalWidth || 0;
        const nh = img.naturalHeight || 0;
        const longest = Math.max(nw, nh);
        if (!longest || longest <= maxDim) {
          resolve({
            url: objectUrl,
            name: file.name,
            width: nw,
            height: nh,
            sizeMb,
          });
          return;
        }
        // Downscale oversized images (e.g. 4K+) cleanly to 1500px or 2K (2048px)
        const scale = maxDim / longest;
        const targetW = Math.max(1, Math.round(nw * scale));
        const targetH = Math.max(1, Math.round(nh * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ url: objectUrl, name: file.name, width: nw, height: nh, sizeMb });
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const keepAlpha = /png|webp/i.test(file.type || file.name);
        const mime = keepAlpha ? 'image/png' : 'image/jpeg';
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve({ url: objectUrl, name: file.name, width: nw, height: nh, sizeMb });
              return;
            }
            try {
              URL.revokeObjectURL(objectUrl);
            } catch {
              // ignore
            }
            const cappedUrl = URL.createObjectURL(blob);
            resolve({
              url: cappedUrl,
              name: file.name,
              width: targetW,
              height: targetH,
              sizeMb: (blob.size / (1024 * 1024)).toFixed(2),
            });
          },
          mime,
          keepAlpha ? undefined : 0.92
        );
      };
      img.onerror = () => {
        resolve({
          url: objectUrl,
          name: file.name,
          width: 0,
          height: 0,
          sizeMb,
        });
      };
      img.src = objectUrl;
    } catch (err) {
      reject(err);
    }
  });
}

/** Backwards-compatible alias capped to 1500px / 2K */
export const loadUncompressed4kTexture = loadCappedLocalTexture;
