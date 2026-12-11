/**
 * Dual-Engine Physically Based Leather, Fuzz & Fur Material Engine
 * Powered by Three.js (MeshPhysicalMaterial + RoomEnvironment IBL + Clearcoat/Sheen)
 * and Babylon.js (PBRMaterial + Anisotropic Fur Specular + Velvet Fuzz Sheen),
 * plus Seamless Alpha-Image Normal/Height PBR Texture Overlay Synthesizer
 * with Light Mode & Dark Mode adaptive lighting.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type * as BabylonCore from '@babylonjs/core';
import type {
  DirectionalLight as BabDirectionalLight,
  DynamicTexture,
  Engine as BabEngine,
  HemisphericLight as BabHemisphericLight,
  PBRMaterial,
  Scene as BabScene,
} from '@babylonjs/core';

/** Babylon.js is ~7 MB: it is loaded only when a cover actually asks for the Babylon engine,
 *  never with the app (it froze the start of RAQIM for seconds). Until it has arrived, the
 *  Babylon path answers null and the Three.js engine (or the plain maps) is used. */
let BAB: typeof BabylonCore | null = null;
let babLoading: Promise<typeof BabylonCore | null> | null = null;
export function loadBabylon(): Promise<typeof BabylonCore | null> {
  return (babLoading ??= import('@babylonjs/core').then(m => (BAB = m)).catch(() => { babFailed = true; return null; }));
}
import { NotebookCoverType, PbrCoverEngineMode } from '../types';

export interface CoverMaterialRenderParams {
  cover: NotebookCoverType;
  lightAngleDeg: number;
  grainIntensity: number; // 0..200
  fuzzIntensity: number; // 0..200
  isDark: boolean;
  engineMode: PbrCoverEngineMode;
}

export interface RenderedPbrCoverResult {
  url: string;
  engineUsed: 'threejs' | 'babylonjs' | 'hybrid';
  materialClass: 'leather' | 'fuzz' | 'fur';
}

export interface AlphaPbrOverlayResult {
  litDataUrl: string;
  blendMode: 'normal' | 'soft-light' | 'overlay';
  recommendedOpacity: number;
  derivedRoughnessPct?: number;
}

const isSoftwareGl: boolean = (() => {
  if (typeof document === 'undefined') return true;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

const PBR_TEX_SIZE = isSoftwareGl ? 512 : 768;

function seededNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableValueNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const fInt = Math.max(1, Math.round(freq));
  const x0 = ((ix % fInt) + fInt) % fInt;
  const x1 = (x0 + 1) % fInt;
  const y0 = ((iy % fInt) + fInt) % fInt;
  const y1 = (y0 + 1) % fInt;
  const a = seededNoise(x0, y0, seed);
  const b = seededNoise(x1, y0, seed);
  const c = seededNoise(x0, y1, seed);
  const d = seededNoise(x1, y1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function classifyCoverMaterial(cover: NotebookCoverType): 'leather' | 'fuzz' | 'fur' {
  return 'leather';
}

interface ProceduralCoverMaps {
  albedoCanvas: HTMLCanvasElement;
  normalCanvas: HTMLCanvasElement;
  roughnessCanvas: HTMLCanvasElement;
}

/**
 * Generates seamless procedural Albedo + Tangent-Space Normal + Roughness maps
 * tailored for full-grain leather, combed hide/fur hair strands, or suede/linen fuzz.
 */
function buildProceduralCoverMaps(
  cover: NotebookCoverType,
  size: number,
  grainIntensity: number,
  fuzzIntensity: number
): ProceduralCoverMaps {
  const albedoCanvas = document.createElement('canvas');
  const normalCanvas = document.createElement('canvas');
  const roughnessCanvas = document.createElement('canvas');
  albedoCanvas.width = normalCanvas.width = roughnessCanvas.width = size;
  albedoCanvas.height = normalCanvas.height = roughnessCanvas.height = size;

  const aCtx = albedoCanvas.getContext('2d')!;
  const nCtx = normalCanvas.getContext('2d')!;
  const rCtx = roughnessCanvas.getContext('2d')!;

  const aImg = aCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  const gScale = Math.max(0.25, Math.min(2.0, grainIntensity / 100));
  
  const matClass = classifyCoverMaterial(cover);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;

      let r = 140;
      let g = 105;
      let b = 76;
      let h = 0.5;
      let rough = 0.65;

      if (cover === 'dark_leather') {
        // Full-grain pebbled espresso leather
        const cellA = tileableValueNoise(u, v, 28, 11);
        const cellB = tileableValueNoise(u + 0.03, v + 0.02, 56, 23);
        const pore = Math.pow(Math.max(0, 1 - Math.abs(cellA - 0.5) * 3.2), 1.4);
        const micro = tileableValueNoise(u, v, 140, 41);
        h = pore * 0.58 + cellB * 0.28 + micro * 0.14;
        const shade = 0.78 + h * 0.42;
        r = 56 * shade;
        g = 39 * shade;
        b = 29 * shade;
        rough = Math.min(0.95, Math.max(0.28, 0.42 + (1 - pore) * 0.34));
      } else if (cover === 'damask') {
        // Embossed luxury leather-damask weave
        const motif =
          0.5 +
          0.5 *
            Math.cos(u * Math.PI * 12) *
            Math.cos(v * Math.PI * 12) *
            Math.sin((u + v) * Math.PI * 6);
        const leather = tileableValueNoise(u, v, 42, 17);
        const micro = tileableValueNoise(u, v, 128, 29);
        h = motif * 0.52 + leather * 0.32 + micro * 0.16;
        const mixVal = 0.8 + h * 0.36;
        r = 136 * mixVal;
        g = 117 * mixVal;
        b = 98 * mixVal;
        rough = 0.46 + (1 - motif) * 0.3;
      } else if (cover === 'cowhide' || cover === 'fawn' || cover === 'zebra' || cover === 'blush_hide') {
        const grain=tileableValueNoise(u,v,140,41);
        h=grain*.18+tileableValueNoise(u,v,28,11)*.82;
        const patch=tileableValueNoise(u,v,4,3)*.62+tileableValueNoise(u,v,9,8)*.38;
        const stripe=Math.max(0,Math.min(1,(Math.sin((u*7+v*2.2)*Math.PI*2)+.15)*4.2));
        const spot=Math.max(0,Math.min(1,(tileableValueNoise(u,v,14,37)-.74)*7.5));
        const blend=cover==='zebra'?stripe:cover==='fawn'?spot:1-Math.max(0,Math.min(1,(patch-.43)*14));
        const dark=cover==='zebra'?[24,23,21]:cover==='fawn'?[160,113,69]:cover==='blush_hide'?[156,91,87]:[91,52,29];
        const light=cover==='blush_hide'?[221,171,160]:[238,225,205];
        [r,g,b]=dark.map((c,k)=>(c+(light[k]-c)*blend)*(.92+.16*h));
        rough=.65;
      } else {
        // 'linen': tactile woven linen with velvety textile fuzz sheen
        const jitter = (tileableValueNoise(u, v, 10, 31) - 0.5) * 0.04;
        const warp = Math.pow(Math.sin((u + jitter) * Math.PI * 72), 2);
        const weft = Math.pow(Math.sin((v - jitter) * Math.PI * 72), 2);
        const weave = warp * 0.5 + weft * 0.5;
        const fineGrain = tileableValueNoise(u, v, 180, 67);
        h = weave * 0.85 + fineGrain * 0.15;
        const lum = 0.82 + h * 0.28;
        r = 212 * lum;
        g = 199 * lum;
        b = 180 * lum;
        rough = 0.74 + (1 - weave) * 0.22;
      }

      heights[idx] = h;
      aImg.data[p4] = Math.max(0, Math.min(255, Math.round(r)));
      aImg.data[p4 + 1] = Math.max(0, Math.min(255, Math.round(g)));
      aImg.data[p4 + 2] = Math.max(0, Math.min(255, Math.round(b)));
      aImg.data[p4 + 3] = 255;

      const rByte = Math.max(30, Math.min(250, Math.round(rough * 255)));
      rImg.data[p4] = rByte;
      rImg.data[p4 + 1] = rByte;
      rImg.data[p4 + 2] = rByte;
      rImg.data[p4 + 3] = 255;
    }
  }

  // Sobel 3x3 tangent-space Normal Map derivation
  const normalStrength = (3.8) * gScale;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const tl = heights[ym * size + xm];
      const tc = heights[ym * size + x];
      const tr = heights[ym * size + xp];
      const ml = heights[y * size + xm];
      const mr = heights[y * size + xp];
      const bl = heights[yp * size + xm];
      const bc = heights[yp * size + x];
      const br = heights[yp * size + xp];

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * normalStrength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * normalStrength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const p4 = (y * size + x) * 4;
      nImg.data[p4] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[p4 + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[p4 + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      nImg.data[p4 + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return { albedoCanvas, normalCanvas, roughnessCanvas };
}

// ============================================================================
// ENGINE 1: THREE.JS PBR MATERIAL ENGINE (MeshPhysicalMaterial + RoomEnvironment)
// ============================================================================
interface ThreePbrContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  mesh: THREE.Mesh;
  material: THREE.MeshPhysicalMaterial;
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
}

let threeCtx: ThreePbrContext | null = null;
let threeFailed = false;

function getThreeContext(): ThreePbrContext | null {
  if (threeFailed || typeof document === 'undefined') return null;
  if (threeCtx) return threeCtx;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = PBR_TEX_SIZE;
    canvas.height = PBR_TEX_SIZE;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isSoftwareGl,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(1);
    renderer.setSize(PBR_TEX_SIZE, PBR_TEX_SIZE, false);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.set(0, 0, 2);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
    keyLight.position.set(-2.2, 2.2, 2.6);
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0xf6efe6, 0x3b2c20, 0.85);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xe6dccb, 0.65);
    rimLight.position.set(2.0, -1.6, 1.5);
    scene.add(rimLight);

    const geom = new THREE.PlaneGeometry(2, 2, 1, 1);
    geom.computeTangents();
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.02,
      sheen: 0.55,
      sheenRoughness: 0.62,
      sheenColor: new THREE.Color(0xf4ead9),
      clearcoat: 0.18,
      clearcoatRoughness: 0.48,
      envMapIntensity: 0.85,
    });
    const mesh = new THREE.Mesh(geom, material);
    scene.add(mesh);

    threeCtx = { renderer, scene, camera, mesh, material, keyLight, hemiLight, rimLight };
    return threeCtx;
  } catch {
    threeFailed = true;
    return null;
  }
}

function renderWithThreeJs(
  params: CoverMaterialRenderParams,
  maps: ProceduralCoverMaps
): string | null {
  const ctx = getThreeContext();
  if (!ctx) return null;

  const { renderer, scene, camera, material, keyLight, hemiLight, rimLight } = ctx;
  const targetSize = Math.max(512, Math.min(2048, maps.albedoCanvas.width || PBR_TEX_SIZE));
  if (renderer.domElement.width !== targetSize || renderer.domElement.height !== targetSize) {
    renderer.setSize(targetSize, targetSize, false);
  }
  const matClass = classifyCoverMaterial(params.cover);
  const fNorm = Math.max(0, Math.min(2, params.fuzzIntensity / 100));
  const gNorm = Math.max(0.1, Math.min(2, params.grainIntensity / 100));

  const albedoTex = new THREE.CanvasTexture(maps.albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.wrapS = albedoTex.wrapT = THREE.RepeatWrapping;
  albedoTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const normalTex = new THREE.CanvasTexture(maps.normalCanvas);
  normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping;

  const roughTex = new THREE.CanvasTexture(maps.roughnessCanvas);
  roughTex.wrapS = roughTex.wrapT = THREE.RepeatWrapping;

  // Dispose prior textures if any
  material.map?.dispose();
  material.normalMap?.dispose();
  material.roughnessMap?.dispose();

  material.map = albedoTex;
  material.normalMap = normalTex;
  material.roughnessMap = roughTex;

  const nScale = (1.65) * gNorm;
  material.normalScale.set(nScale, nScale);

  if (matClass === 'leather') {
    // Full-grain leather: subtle oiled clearcoat + controlled specular relief
    material.roughness = 0.62;
    material.clearcoat = 0.28 * Math.min(1.4, gNorm);
    material.clearcoatRoughness = 0.42;
    material.sheen = 0;
    material.sheenRoughness = 0.72;
    material.sheenColor.set(params.isDark ? 0xd8c2a6 : 0xf2e4cf);
  }

  material.needsUpdate = true;

  // Align directional key light to lightAngleDeg & adapt intensity to Light / Dark Mode
  const rad = (params.lightAngleDeg * Math.PI) / 180;
  keyLight.position.set(-Math.cos(rad) * 2.6, Math.sin(rad) * 2.6, 2.2);
  keyLight.intensity = params.isDark ? 1.85 : 2.35;
  hemiLight.intensity = params.isDark ? 0.55 : 0.92;
  rimLight.intensity = params.isDark ? 0.75 : 0.52;
  renderer.toneMappingExposure = params.isDark ? 0.94 : 1.08;

  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
}

// ============================================================================
// ENGINE 2: BABYLON.JS PBR ENGINE (PBRMaterial + Anisotropic Fur + Sheen)
// ============================================================================
interface BabylonPbrContext {
  canvas: HTMLCanvasElement;
  engine: BabEngine;
  scene: BabScene;
  material: PBRMaterial;
  keyLight: BabDirectionalLight;
  hemiLight: BabHemisphericLight;
}

let babCtx: BabylonPbrContext | null = null;
let babFailed = false;

function getBabylonContext(): BabylonPbrContext | null {
  if (babFailed || typeof document === 'undefined') return null;
  if (babCtx) return babCtx;
  if (!BAB) { void loadBabylon(); return null; }
  const { Engine: BabEngineC, Scene: BabSceneC, Color3, Color4, FreeCamera, DirectionalLight: BabDirectionalLightC, HemisphericLight: BabHemisphericLightC, MeshBuilder, PBRMaterial: PBRMaterialC, Vector3: BabVector3 } = BAB;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = PBR_TEX_SIZE;
    canvas.height = PBR_TEX_SIZE;

    const engine = new BabEngineC(canvas, !isSoftwareGl, {
      preserveDrawingBuffer: true,
      stencil: false,
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    engine.setHardwareScalingLevel(1);

    const scene = new BabSceneC(engine);
    scene.clearColor = new Color4(0.14, 0.11, 0.09, 1);

    const camera = new FreeCamera('pbrCam', new BabVector3(0, 0, -2.5), scene);
    camera.mode = FreeCamera.ORTHOGRAPHIC_CAMERA;
    camera.orthoLeft = -1;
    camera.orthoRight = 1;
    camera.orthoTop = 1;
    camera.orthoBottom = -1;
    camera.setTarget(BabVector3.Zero());

    const keyLight = new BabDirectionalLightC('keyLight', new BabVector3(0.65, -0.65, 0.85), scene);
    keyLight.intensity = 2.4;
    keyLight.diffuse = new Color3(1.0, 0.96, 0.89);
    keyLight.specular = new Color3(1.0, 0.95, 0.86);

    const hemiLight = new BabHemisphericLightC('hemiLight', new BabVector3(0, 1, -0.5), scene);
    hemiLight.intensity = 0.85;
    hemiLight.diffuse = new Color3(0.96, 0.93, 0.89);
    hemiLight.groundColor = new Color3(0.24, 0.18, 0.13);

    const plane = MeshBuilder.CreatePlane('pbrSurface', { width: 2, height: 2 }, scene);
    const material = new PBRMaterialC('babLeatherFurMat', scene);
    material.metallic = 0.02;
    material.roughness = 0.72;
    material.sheen.isEnabled = true;
    material.sheen.intensity = 0.75;
    material.sheen.roughness = 0.52;
    material.sheen.albedoScaling = true;
    material.anisotropy.isEnabled = true;
    material.anisotropy.intensity = 0.65;
    material.anisotropy.direction.set(0.25, 0.96);
    plane.material = material;

    babCtx = { canvas, engine, scene, material, keyLight, hemiLight };
    return babCtx;
  } catch {
    babFailed = true;
    return null;
  }
}

function canvasToBabylonTexture(
  name: string,
  source: HTMLCanvasElement,
  scene: BabScene,
  isGamma: boolean
): DynamicTexture {
  const { DynamicTexture: DynamicTextureC, Texture: BabTexture } = BAB!;
  const dyn = new DynamicTextureC(
    name,
    { width: source.width, height: source.height },
    scene,
    false,
    BabTexture.BILINEAR_SAMPLINGMODE
  );
  const ctx = dyn.getContext();
  ctx.drawImage(source, 0, 0);
  dyn.update(false);
  dyn.gammaSpace = isGamma;
  return dyn;
}

function renderWithBabylonJs(
  params: CoverMaterialRenderParams,
  maps: ProceduralCoverMaps
): string | null {
  const ctx = getBabylonContext();
  if (!ctx) return null;

  const { canvas, engine, scene, material, keyLight, hemiLight } = ctx;
  const targetSize = Math.max(512, Math.min(2048, maps.albedoCanvas.width || PBR_TEX_SIZE));
  if (canvas.width !== targetSize || canvas.height !== targetSize) {
    canvas.width = targetSize;
    canvas.height = targetSize;
    engine.resize(true);
  }
  const matClass = classifyCoverMaterial(params.cover);
  const fNorm = Math.max(0, Math.min(2, params.fuzzIntensity / 100));
  const gNorm = Math.max(0.1, Math.min(2, params.grainIntensity / 100));

  material.albedoTexture?.dispose();
  material.bumpTexture?.dispose();
  material.metallicTexture?.dispose();

  const albedoTex = canvasToBabylonTexture('albedo', maps.albedoCanvas, scene, true);
  const bumpTex = canvasToBabylonTexture('normal', maps.normalCanvas, scene, false);
  bumpTex.level = (1.35) * gNorm;
  const roughTex = canvasToBabylonTexture('roughness', maps.roughnessCanvas, scene, false);

  material.albedoTexture = albedoTex;
  material.bumpTexture = bumpTex;
  material.metallicTexture = roughTex;
  material.useRoughnessFromMetallicTextureGreen = true;
  material.useRoughnessFromMetallicTextureAlpha = false;
  material.useMetallnessFromMetallicTextureBlue = false;

  {
    // Full-grain leather with clearcoat micro-oil specular
    material.roughness = 0.58;
    material.sheen.isEnabled = true;
    material.sheen.intensity = 0;
    material.sheen.roughness = 0.7;
    material.anisotropy.isEnabled = false;
    material.clearCoat.isEnabled = true;
    material.clearCoat.intensity = 0.34 * Math.min(1.4, gNorm);
    material.clearCoat.roughness = 0.42;
  }

  // Synchronize directional key light with user's Light Angle + Dark/Light Mode adaptation
  const rad = (params.lightAngleDeg * Math.PI) / 180;
  keyLight.direction.set(Math.cos(rad) * 0.85, -Math.sin(rad) * 0.85, 0.92);
  keyLight.intensity = params.isDark ? 1.75 : 2.35;
  hemiLight.intensity = params.isDark ? 0.52 : 0.9;

  scene.render();
  return canvas.toDataURL('image/png');
}

const coverUrlCache = new Map<string, RenderedPbrCoverResult>();

/**
 * Synthesizes a physically based Leather, Fuzz, or Fur cover texture using
 * Three.js (MeshPhysicalMaterial) and Babylon.js (PBRMaterial Anisotropic Fur & Sheen).
 */
export function synthesizePbrCoverTexture(
  params: CoverMaterialRenderParams
): RenderedPbrCoverResult {
  const roundedAngle = Math.round(params.lightAngleDeg / 10) * 10;
  const roundedGrain = Math.round(params.grainIntensity / 10) * 10;
  const roundedFuzz = Math.round(params.fuzzIntensity / 10) * 10;
  const cacheKey = `${params.cover}|${params.engineMode}|${roundedAngle}|${roundedGrain}|${roundedFuzz}|${params.isDark ? 'D' : 'L'}`;
  const cached = coverUrlCache.get(cacheKey);
  if (cached) return cached;

  const matClass = classifyCoverMaterial(params.cover);
  const maps = buildProceduralCoverMaps(
    params.cover,
    PBR_TEX_SIZE,
    params.grainIntensity,
    params.fuzzIntensity
  );

  let renderedUrl: string | null = null;
  let engineUsed: 'threejs' | 'babylonjs' | 'hybrid' = params.engineMode;

  if (params.engineMode === 'threejs') {
    renderedUrl = renderWithThreeJs(params, maps);
    engineUsed = 'threejs';
  } else if (params.engineMode === 'babylonjs') {
    renderedUrl = renderWithBabylonJs(params, maps);
    engineUsed = 'babylonjs';
  } else {
    // Hybrid mode: Babylon.js handles anisotropic Fur/Hide; Three.js handles Leather & Velvet Fuzz
    if (matClass === 'fur') {
      renderedUrl = renderWithBabylonJs(params, maps) || renderWithThreeJs(params, maps);
    } else {
      renderedUrl = renderWithThreeJs(params, maps) || renderWithBabylonJs(params, maps);
    }
    engineUsed = 'hybrid';
  }

  const finalUrl = renderedUrl || maps.albedoCanvas.toDataURL('image/png');
  const result: RenderedPbrCoverResult = {
    url: finalUrl,
    engineUsed,
    materialClass: matClass,
  };

  if (coverUrlCache.size > 24) {
    const oldestKey = coverUrlCache.keys().next().value;
    if (oldestKey) coverUrlCache.delete(oldestKey);
  }
  coverUrlCache.set(cacheKey, result);
  return result;
}

// ============================================================================
// TWO-IMAGE PBR ENGINE (Image 1 = Color/Albedo, Image 2 = Normal/Alpha Light-Shadow)
// Auto-detects RGB Tangent-Space Normal Maps (purple/blue/pink) AND Height/Alpha Maps.
// Caps cleanly at 1500px or 2K (2048px) — no 4K overhead.
// ============================================================================

const alphaImageElementCache = new Map<string, Promise<HTMLImageElement>>();

function loadImageCached(url: string): Promise<HTMLImageElement> {
  const existing = alphaImageElementCache.get(url);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
  alphaImageElementCache.set(url, p);
  return p;
}

/**
 * Detects whether an uploaded Light & Shadow image is a genuine RGB Tangent-Space Normal Map
 * (characterized by strong positive Z in the Blue channel: predominantly violet/blue/pink).
 */
export function detectTangentSpaceNormalMap(data: Uint8ClampedArray): boolean {
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let bHighCount = 0;
  let alphaOpaqueCount = 0;
  let samples = 0;
  const step = Math.max(4, Math.floor(data.length / 4 / 2048)) * 4;
  for (let i = 0; i < data.length; i += step) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    sumR += r;
    sumG += g;
    sumB += b;
    if (b >= 135) bHighCount++;
    if (a >= 245) alphaOpaqueCount++;
    samples++;
  }
  if (samples === 0) return false;
  const avgR = sumR / samples;
  const avgG = sumG / samples;
  const avgB = sumB / samples;
  const opaqueRatio = alphaOpaqueCount / samples;
  const bRatio = bHighCount / samples;
  return opaqueRatio > 0.92 && bRatio > 0.86 && avgB > 165 && avgB > avgR + 18 && avgB > avgG + 18;
}

/**
 * Converts a Height/Alpha image canvas into a Tangent-Space Normal Map canvas for Three.js / Babylon.js.
 * If the image is already a Tangent-Space RGB Normal Map, returns it directly untouched!
 */
function buildNormalAndRoughnessFromLightMap(
  lightImg: HTMLImageElement,
  targetSize: number,
  normalStrengthFactor: number
): { normalCanvas: HTMLCanvasElement; roughnessCanvas: HTMLCanvasElement; isDirectNormalMap: boolean } {
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = targetSize;
  srcCanvas.height = targetSize;
  const sctx = srcCanvas.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(lightImg, 0, 0, targetSize, targetSize);

  const srcImg = sctx.getImageData(0, 0, targetSize, targetSize);
  const src = srcImg.data;
  const isNormal = detectTangentSpaceNormalMap(src);

  const roughnessCanvas = document.createElement('canvas');
  roughnessCanvas.width = targetSize;
  roughnessCanvas.height = targetSize;
  const rctx = roughnessCanvas.getContext('2d')!;
  const rImg = rctx.createImageData(targetSize, targetSize);

  const roughMod = Math.max(0.15, Math.min(2.2, normalStrengthFactor));

  if (isNormal) {
    // Derive per-pixel roughness directly from normal map slope variance (flat = smoother, steep micro-grooves = rougher)
    for (let i = 0; i < targetSize * targetSize; i++) {
      const p4 = i * 4;
      const nx = (src[p4] / 255) * 2 - 1;
      const ny = (src[p4 + 1] / 255) * 2 - 1;
      const slope = Math.min(1, Math.sqrt(nx * nx + ny * ny));
      const roughVal = Math.min(0.98, Math.max(0.14, 0.28 + slope * 0.65 * roughMod));
      const roughByte = Math.round(roughVal * 255);
      rImg.data[p4] = roughByte;
      rImg.data[p4 + 1] = roughByte;
      rImg.data[p4 + 2] = roughByte;
      rImg.data[p4 + 3] = 255;
    }
    rctx.putImageData(rImg, 0, 0);
    return { normalCanvas: srcCanvas, roughnessCanvas, isDirectNormalMap: true };
  }

  // Otherwise derive Tangent-Space Normal Map & Gradient-Based Roughness Map via periodic 3x3 Sobel from Height / Alpha channel
  let hasAlpha = false;
  for (let i = 3; i < src.length; i += 16) {
    if (src[i] < 245) {
      hasAlpha = true;
      break;
    }
  }
  const heights = new Float32Array(targetSize * targetSize);
  for (let i = 0; i < targetSize * targetSize; i++) {
    const p4 = i * 4;
    const lum = (src[p4] * 0.299 + src[p4 + 1] * 0.587 + src[p4 + 2] * 0.114) / 255;
    const a = src[p4 + 3] / 255;
    heights[i] = hasAlpha ? a * (0.65 + lum * 0.35) : lum;
  }

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = targetSize;
  normalCanvas.height = targetSize;
  const nctx = normalCanvas.getContext('2d')!;
  const nImg = nctx.createImageData(targetSize, targetSize);
  const strength = 3.6 * Math.max(0.25, Math.min(2.2, normalStrengthFactor));

  for (let y = 0; y < targetSize; y++) {
    const ym = (y - 1 + targetSize) % targetSize;
    const yp = (y + 1) % targetSize;
    for (let x = 0; x < targetSize; x++) {
      const xm = (x - 1 + targetSize) % targetSize;
      const xp = (x + 1) % targetSize;
      const tl = heights[ym * targetSize + xm];
      const tc = heights[ym * targetSize + x];
      const tr = heights[ym * targetSize + xp];
      const ml = heights[y * targetSize + xm];
      const mr = heights[y * targetSize + xp];
      const bl = heights[yp * targetSize + xm];
      const bc = heights[yp * targetSize + x];
      const br = heights[yp * targetSize + xp];
      const rawDx = tr + 2 * mr + br - (tl + 2 * ml + bl);
      const rawDy = bl + 2 * bc + br - (tl + 2 * tc + tr);
      const dx = rawDx * strength;
      const dy = rawDy * strength;
      const dz = 1.0;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const p4 = (y * targetSize + x) * 4;
      nImg.data[p4] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[p4 + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      nImg.data[p4 + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      nImg.data[p4 + 3] = 255;

      // Roughness determined directly from local texture gradient energy + crevice depth
      const gradEnergy = Math.min(1, Math.sqrt(rawDx * rawDx + rawDy * rawDy) * 1.45);
      const crevice = (1 - heights[y * targetSize + x]) * 0.25;
      const roughVal = Math.min(0.98, Math.max(0.16, (0.24 + gradEnergy * 0.62 + crevice) * roughMod));
      const roughByte = Math.round(roughVal * 255);
      rImg.data[p4] = roughByte;
      rImg.data[p4 + 1] = roughByte;
      rImg.data[p4 + 2] = roughByte;
      rImg.data[p4 + 3] = 255;
    }
  }
  rctx.putImageData(rImg, 0, 0);
  nctx.putImageData(nImg, 0, 0);
  return { normalCanvas, roughnessCanvas, isDirectNormalMap: false };
}

const customPairPbrCache = new Map<string, string>();

/**
 * Physically renders a user's TWO-IMAGE PBR texture pair inside Three.js / Babylon.js:
 *  - colorImageUrl: Image 1 (Albedo / Color texture, e.g. cowhide fur)
 *  - lightShadowImageUrl: Image 2 (Normal Map OR Height/Alpha map that interacts with light & shadow)
 * Resolution is cleanly capped at 1500px or 2K (2048px) (768px on software GL for instant response).
 */
export async function synthesizeCustomPairPbrTexture(options: {
  colorImageUrl: string;
  lightShadowImageUrl: string;
  coverHint: NotebookCoverType;
  lightAngleDeg: number;
  grainIntensity: number; // 0..200
  fuzzIntensity: number; // 0..200
  lightShadowIntensity: number; // 10..150
  isDark: boolean;
  engineMode: PbrCoverEngineMode;
  maxResolution?: 1500 | 2048;
}): Promise<string | null> {
  if (typeof document === 'undefined' || !options.colorImageUrl || !options.lightShadowImageUrl) {
    return null;
  }
  if (options.engineMode !== 'threejs') await loadBabylon();

  const maxRes = options.maxResolution === 2048 ? 2048 : 1500;
  const roundedAngle = Math.round(options.lightAngleDeg / 10) * 10;
  const roundedGrain = Math.round(options.grainIntensity / 10) * 10;
  const roundedFuzz = Math.round(options.fuzzIntensity / 10) * 10;
  const roundedInt = Math.round(options.lightShadowIntensity / 10) * 10;
  const cacheKey = `pair|${options.colorImageUrl.slice(0, 64)}|${options.colorImageUrl.length}|${options.lightShadowImageUrl.slice(0, 64)}|${options.lightShadowImageUrl.length}|${options.engineMode}|${roundedAngle}|${roundedGrain}|${roundedFuzz}|${roundedInt}|${maxRes}|${options.isDark ? 'D' : 'L'}`;
  const cached = customPairPbrCache.get(cacheKey);
  if (cached) return cached;

  try {
    const [colorImg, lightImg] = await Promise.all([
      loadImageCached(options.colorImageUrl),
      loadImageCached(options.lightShadowImageUrl),
    ]);

    // Cap working PBR surface size cleanly at 1500px or 2K (and keep responsive on software GL)
    const naturalMax = Math.max(
      colorImg.naturalWidth || 1024,
      colorImg.naturalHeight || 1024,
      lightImg.naturalWidth || 1024,
      lightImg.naturalHeight || 1024
    );
    const renderSize = isSoftwareGl
      ? Math.min(768, maxRes, naturalMax)
      : Math.min(maxRes, Math.max(768, naturalMax));

    const albedoCanvas = document.createElement('canvas');
    albedoCanvas.width = renderSize;
    albedoCanvas.height = renderSize;
    const actx = albedoCanvas.getContext('2d')!;
    actx.imageSmoothingEnabled = true;
    actx.imageSmoothingQuality = 'high';
    actx.drawImage(colorImg, 0, 0, renderSize, renderSize);

    const { normalCanvas, roughnessCanvas } = buildNormalAndRoughnessFromLightMap(
      lightImg,
      renderSize,
      (options.lightShadowIntensity / 100) * (options.grainIntensity / 100)
    );

    const effectiveGrain = Math.round(
      Math.max(15, Math.min(200, (options.grainIntensity * options.lightShadowIntensity) / 85))
    );
    const maps: ProceduralCoverMaps = { albedoCanvas, normalCanvas, roughnessCanvas };
    const params: CoverMaterialRenderParams = {
      cover: options.coverHint,
      lightAngleDeg: options.lightAngleDeg,
      grainIntensity: effectiveGrain,
      fuzzIntensity: options.fuzzIntensity,
      isDark: options.isDark,
      engineMode: options.engineMode,
    };

    const matClass = classifyCoverMaterial(options.coverHint);
    let url: string | null = null;
    if (options.engineMode === 'threejs') {
      url = renderWithThreeJs(params, maps);
    } else if (options.engineMode === 'babylonjs') {
      url = renderWithBabylonJs(params, maps);
    } else if (matClass === 'fur') {
      url = renderWithBabylonJs(params, maps) || renderWithThreeJs(params, maps);
    } else {
      url = renderWithThreeJs(params, maps) || renderWithBabylonJs(params, maps);
    }

    if (!url) return null;
    if (customPairPbrCache.size > 18) {
      const oldest = customPairPbrCache.keys().next().value;
      if (oldest) customPairPbrCache.delete(oldest);
    }
    customPairPbrCache.set(cacheKey, url);
    return url;
  } catch {
    return null;
  }
}

const alphaOverlayRenderCache = new Map<string, AlphaPbrOverlayResult>();

/**
 * Converts Image 2 (either a Tangent-Space RGB Normal Map OR a seamless Alpha/Height Map)
 * into a physically lit PBR light & shadow overlay tile capped cleanly at 1500px / 2K.
 * Automatically adapts luminance, specular highlights, and micro-shadows for Light & Dark Mode.
 */
export async function buildAlphaOverlayPbrMap(options: {
  imageUrl: string;
  lightAngleDeg: number;
  intensity: number; // 10..150
  roughnessIntensity?: number; // 0..200 (global PBR roughness multiplier)
  isDark: boolean;
  maxResolution?: 1500 | 2048;
}): Promise<AlphaPbrOverlayResult | null> {
  if (typeof document === 'undefined' || !options.imageUrl) return null;

  const maxRes = options.maxResolution === 2048 ? 2048 : 1500;
  const angleKey = Math.round(options.lightAngleDeg / 10) * 10;
  const intKey = Math.round(options.intensity / 10) * 10;
  const roughKey = Math.round((options.roughnessIntensity ?? 100) / 10) * 10;
  const cacheKey = `${options.imageUrl.slice(0, 96)}|${options.imageUrl.length}|${angleKey}|${intKey}|${roughKey}|${maxRes}|${options.isDark ? 'D' : 'L'}`;
  const cached = alphaOverlayRenderCache.get(cacheKey);
  if (cached) return cached;

  try {
    const img = await loadImageCached(options.imageUrl);
    // Keep processing fast and crisp (1024px–1500px max tile — never 4K bloat)
    const hardTileCap = isSoftwareGl ? 768 : Math.min(maxRes, 1500);
    const tileSize = Math.min(
      hardTileCap,
      Math.max(256, Math.max(img.naturalWidth || 512, img.naturalHeight || 512))
    );
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = tileSize;
    srcCanvas.height = tileSize;
    const sctx = srcCanvas.getContext('2d');
    if (!sctx) return null;
    sctx.clearRect(0, 0, tileSize, tileSize);
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(img, 0, 0, tileSize, tileSize);

    const srcData = sctx.getImageData(0, 0, tileSize, tileSize).data;
    const isDirectNormal = detectTangentSpaceNormalMap(srcData);
    const roughnessFactor = Math.max(0.05, Math.min(2.2, (options.roughnessIntensity ?? 100) / 100));

    // Key light 3D vector aligned with app-wide lightAngleDeg
    const rad = (options.lightAngleDeg * Math.PI) / 180;
    const elev = (38 * Math.PI) / 180;
    const lx = -Math.cos(rad) * Math.cos(elev);
    const ly = Math.sin(rad) * Math.cos(elev);
    const lz = Math.sin(elev);

    // Halfway vector H = normalize(L + V), V = (0, 0, 1)
    let hx = lx;
    let hy = ly;
    let hz = lz + 1.0;
    const hLen = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
    hx /= hLen;
    hy /= hLen;
    hz /= hLen;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = tileSize;
    outCanvas.height = tileSize;
    const octx = outCanvas.getContext('2d')!;
    const outImg = octx.createImageData(tileSize, tileSize);
    const out = outImg.data;
    const totalPixels = tileSize * tileSize;

    if (isDirectNormal) {
      // PATH A: Genuine RGB Tangent-Space Normal Map — roughness derived per-pixel from normal slope
      const nScale = Math.max(0.15, Math.min(2.8, (options.intensity / 100) * 1.45 * roughnessFactor));
      let roughnessSum = 0;

      for (let i = 0; i < totalPixels; i++) {
        const p4 = i * 4;
        const rawNx = (srcData[p4] / 255) * 2 - 1;
        const rawNy = (srcData[p4 + 1] / 255) * 2 - 1;
        const rawSlope = Math.min(1, Math.sqrt(rawNx * rawNx + rawNy * rawNy));
        const pixelRoughness = Math.max(0.08, Math.min(0.98, 0.24 + rawSlope * 0.68 * roughnessFactor));
        roughnessSum += pixelRoughness;

        let nx = rawNx * nScale;
        let ny = rawNy * nScale;
        let nz = Math.max(0.08, (srcData[p4 + 2] / 255) * 2 - 1);
        const invN = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= invN;
        ny *= invN;
        nz *= invN;

        const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
        const ndoth = Math.max(0, nx * hx + ny * hy + nz * hz);
        const diffuseDelta = (ndotl - lz) * (1.05 + pixelRoughness * 0.35);
        // Specular lobe tightens on smooth pixels and softens/attenuates on rough pixels
        const specPow = 6 + (1 - pixelRoughness) * (options.isDark ? 34 : 26);
        const specGain = (1 - pixelRoughness * 0.68) * (options.isDark ? 0.66 : 0.52);
        const spec = Math.pow(ndoth, specPow) * specGain;
        // Micro-groove cavity AO intensifies with surface roughness
        const grooveAo = Math.max(0, 1 - nz) * (0.28 + pixelRoughness * 0.28);

        if (options.isDark) {
          const lit = Math.max(0.05, Math.min(0.95, 0.48 + diffuseDelta * 0.46 + spec * 0.68 - grooveAo));
          out[p4] = Math.round(lit * 246);
          out[p4 + 1] = Math.round(lit * 234);
          out[p4 + 2] = Math.round(lit * 214);
          out[p4 + 3] = Math.round(Math.min(238, 125 + options.intensity * 0.72 * Math.min(1.25, 0.65 + roughnessFactor * 0.35)));
        } else {
          const lit = Math.max(0.08, Math.min(0.98, 0.5 + diffuseDelta * 0.48 + spec * 0.6 - grooveAo * 0.78));
          const rTint = lit > 0.52 ? 255 : 226;
          const gTint = lit > 0.52 ? 251 : 216;
          const bTint = lit > 0.52 ? 244 : 202;
          out[p4] = Math.round(lit * rTint);
          out[p4 + 1] = Math.round(lit * gTint);
          out[p4 + 2] = Math.round(lit * bTint);
          out[p4 + 3] = Math.round(Math.min(242, 130 + options.intensity * 0.72 * Math.min(1.25, 0.65 + roughnessFactor * 0.35)));
        }
      }
      octx.putImageData(outImg, 0, 0);
      const derivedRoughnessPct = Math.round((roughnessSum / Math.max(1, totalPixels)) * 100);
      const opacityScale = Math.max(0.2, Math.min(1.15, 0.4 + roughnessFactor * 0.6));
      const result: AlphaPbrOverlayResult = {
        litDataUrl: outCanvas.toDataURL('image/png'),
        blendMode: 'soft-light',
        recommendedOpacity: Math.min(
          0.92,
          (options.isDark
            ? Math.min(0.84, 0.34 + (options.intensity / 150) * 0.48)
            : Math.min(0.9, 0.42 + (options.intensity / 150) * 0.46)) * opacityScale
        ),
        derivedRoughnessPct,
      };
      if (alphaOverlayRenderCache.size > 32) {
        const oldest = alphaOverlayRenderCache.keys().next().value;
        if (oldest) alphaOverlayRenderCache.delete(oldest);
      }
      alphaOverlayRenderCache.set(cacheKey, result);
      return result;
    }

    // PATH B: Alpha / Grayscale Height Map -> Sobel Normal + Texture-Derived Roughness + Micro-Shadows
    const heightMap = new Float32Array(totalPixels);
    const alphaMask = new Float32Array(totalPixels);

    let hasMeaningfulAlpha = false;
    for (let i = 3; i < srcData.length; i += 16) {
      if (srcData[i] < 245) {
        hasMeaningfulAlpha = true;
        break;
      }
    }

    for (let i = 0; i < totalPixels; i++) {
      const p4 = i * 4;
      const lum = (srcData[p4] * 0.299 + srcData[p4 + 1] * 0.587 + srcData[p4 + 2] * 0.114) / 255;
      const a = srcData[p4 + 3] / 255;
      if (hasMeaningfulAlpha) {
        heightMap[i] = a * (0.65 + lum * 0.35);
        alphaMask[i] = a;
      } else {
        heightMap[i] = lum;
        alphaMask[i] = Math.min(1, 0.22 + Math.abs(lum - 0.5) * 1.55);
      }
    }

    const strength = (options.intensity / 100) * 3.4 * roughnessFactor;
    let roughnessSum = 0;

    for (let y = 0; y < tileSize; y++) {
      const ym = (y - 1 + tileSize) % tileSize;
      const yp = (y + 1) % tileSize;
      for (let x = 0; x < tileSize; x++) {
        const xm = (x - 1 + tileSize) % tileSize;
        const xp = (x + 1) % tileSize;
        const idx = y * tileSize + x;
        const p4 = idx * 4;

        const tl = heightMap[ym * tileSize + xm];
        const tc = heightMap[ym * tileSize + x];
        const tr = heightMap[ym * tileSize + xp];
        const ml = heightMap[y * tileSize + xm];
        const mr = heightMap[y * tileSize + xp];
        const bl = heightMap[yp * tileSize + xm];
        const bc = heightMap[yp * tileSize + x];
        const br = heightMap[yp * tileSize + xp];

        const rawDx = tr + 2 * mr + br - (tl + 2 * ml + bl);
        const rawDy = bl + 2 * bc + br - (tl + 2 * tc + tr);
        const gradEnergy = Math.min(1, Math.sqrt(rawDx * rawDx + rawDy * rawDy) * 1.55);
        const pixelRoughness = Math.max(0.08, Math.min(0.98, 0.22 + gradEnergy * 0.7 * roughnessFactor));
        roughnessSum += pixelRoughness;

        const dx = rawDx * strength;
        const dy = rawDy * strength;
        const dz = 1.0;
        const invN = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
        const nx = -dx * invN;
        const ny = -dy * invN;
        const nz = dz * invN;

        const ndotl = Math.max(0, nx * lx + ny * ly + nz * lz);
        const ndoth = Math.max(0, nx * hx + ny * hy + nz * hz);
        const specPow = 6 + (1 - pixelRoughness) * (options.isDark ? 32 : 24);
        const specGain = (1 - pixelRoughness * 0.68) * (options.isDark ? 0.6 : 0.48);
        const spec = Math.pow(ndoth, specPow) * specGain;
        const slopeMag = Math.min(1, Math.sqrt(nx * nx + ny * ny) * 2.1);

        const shadowOffX = ((Math.round(x + lx * 3) % tileSize) + tileSize) % tileSize;
        const shadowOffY = ((Math.round(y - ly * 3) % tileSize) + tileSize) % tileSize;
        const neighborH = heightMap[shadowOffY * tileSize + shadowOffX];
        const microShadow = Math.max(0, neighborH - heightMap[idx]) * (1.25 + pixelRoughness * 0.55);

        const baseA = alphaMask[idx];
        const covA = Math.min(1, Math.max(baseA, microShadow * 0.85, slopeMag * 0.55));

        if (options.isDark) {
          const lit = Math.max(0.06, Math.min(0.86, 0.22 + ndotl * 0.46 + spec - microShadow * 0.48));
          out[p4] = Math.round(lit * 242);
          out[p4 + 1] = Math.round(lit * 224);
          out[p4 + 2] = Math.round(lit * 198);
          out[p4 + 3] = Math.round(covA * Math.min(212, 95 + options.intensity * 0.72));
        } else {
          const diffuseDelta = (ndotl - lz) * 0.82;
          const lit = Math.max(0.14, Math.min(0.98, 0.54 + diffuseDelta * 0.45 + spec * 0.65 - microShadow * 0.42));
          const rTint = lit > 0.55 ? 255 : 196;
          const gTint = lit > 0.55 ? 250 : 182;
          const bTint = lit > 0.55 ? 240 : 164;
          out[p4] = Math.round(lit * rTint);
          out[p4 + 1] = Math.round(lit * gTint);
          out[p4 + 2] = Math.round(lit * bTint);
          out[p4 + 3] = Math.round(covA * Math.min(226, 105 + options.intensity * 0.76));
        }
      }
    }

    octx.putImageData(outImg, 0, 0);
    const derivedRoughnessPct = Math.round((roughnessSum / Math.max(1, totalPixels)) * 100);
    const opacityScale = Math.max(0.2, Math.min(1.15, 0.4 + roughnessFactor * 0.6));
    const result: AlphaPbrOverlayResult = {
      litDataUrl: outCanvas.toDataURL('image/png'),
      blendMode: 'soft-light',
      recommendedOpacity: Math.min(
        0.78,
        (options.isDark
          ? Math.min(0.58, 0.18 + (options.intensity / 150) * 0.36)
          : Math.min(0.68, 0.22 + (options.intensity / 150) * 0.44)) * opacityScale
      ),
      derivedRoughnessPct,
    };

    if (alphaOverlayRenderCache.size > 32) {
      const oldest = alphaOverlayRenderCache.keys().next().value;
      if (oldest) alphaOverlayRenderCache.delete(oldest);
    }
    alphaOverlayRenderCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}
