import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { applySmartShadow } from '../scene/smartShadow';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type {
  CameraPresetId,
  CameraProximityLevel,
  RenderQualityPreset,
  SahifaBook,
  SahifaState,
  StudioEphemeraItem,
  StudioLightingPreset,
} from '../types/sahifa';
import {
  buildSahifaStudioScene,
  type BookEdgeActionResult,
  type ClickZone,
  type EphemeraSurfaceHit,
  type InteractiveMeta,
  type SahifaStudioHandles,
} from '../scene/sahifaSceneBuilder';
import { createStudioHDRIEnvironment } from '../scene/sahifaBaker';
import { createLightStudio, type LightStudioHandle } from '../scene/lightStudio';
import { MAX_DESK_BOOKS } from '../data/sahifaData';
import { trackLoad } from '../scene/loadProgress';
import { BOARD_2D_MARGIN_PX } from '../scene/boardPaper';
import type { Board2DScreenRect } from './Board2DEditOverlay';

// PlayStation / Cinema 35mm Finishing Pass:
// Subtle filmic S-curve micro-contrast, warm-highlight / cool-shadow split-tone balance,
// whisper-subtle edge lens dispersion, organic micro-grain, and optical vignette.
const CinematicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    offset: { value: 0.16 },
    darkness: { value: 0.2 },
    contrast: { value: 1.045 },
    saturation: { value: 1.055 },
    warmth: { value: 0.025 },
    grain: { value: 0.0 },
    chromaEdge: { value: 0.0 },
    noirMode: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float offset;
    uniform float darkness;
    uniform float contrast;
    uniform float saturation;
    uniform float warmth;
    uniform float grain;
    uniform float chromaEdge;
    uniform float noirMode;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - vec2(0.5);
      float r2 = dot(centered, centered);

      // Subtle cinema anamorphic edge chromatic dispersion (only near far outer corners, zero text blur at center!)
      vec2 caShift = centered * (r2 * chromaEdge);
      float cr = texture2D(tDiffuse, vUv + caShift).r;
      vec4 base = texture2D(tDiffuse, vUv);
      float cb = texture2D(tDiffuse, vUv - caShift).b;
      vec3 col = vec3(cr, base.g, cb);

      // Gentle filmic S-curve contrast preserving highlight rolloff & shadow detail
      col = clamp((col - 0.5) * contrast + 0.5, 0.0, 1.0);

      // Balanced saturation (or Noir Detective chiaroscuro monochrome with selective amber & blood-velvet retention!)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      if (noirMode > 0.5) {
        // Selective Neo-Noir palette ("The Last Statement"):
        // Deep asphalt shadows, aged case-file ivory highlights, and preserved Warning Amber / Blood Velvet accents
        float warmDominance = clamp((col.r - col.b) * 2.15 + (col.r - col.g) * 0.55, 0.0, 1.0);
        float selectiveSat = mix(0.24, 0.92, smoothstep(0.18, 0.62, warmDominance));
        // Subtle aged silver-gelatin ivory lift in upper midtones + deep charcoal blacks
        vec3 silverBase = vec3(luma) * mix(vec3(0.90, 0.92, 0.96), vec3(1.03, 0.99, 0.91), smoothstep(0.22, 0.82, luma));
        col = mix(silverBase, col, selectiveSat);
        // Crisp chiaroscuro S-curve punch
        col = clamp((col - 0.48) * 1.16 + 0.46, 0.0, 1.0);
      } else {
        col = mix(vec3(luma), col, saturation);
        // Cinematic warm-highlight / cool-shadow split-tone balance
        vec3 shadowTint = vec3(0.975, 0.99, 1.025);
        vec3 highTint = vec3(1.0 + warmth, 1.0 + warmth * 0.45, 1.0 - warmth * 0.65);
        col *= mix(shadowTint, highTint, smoothstep(0.15, 0.85, luma));
      }

      // Delicate optical lens vignette (deeper viewfinder shadow framing in Noir mode)
      vec2 uvVig = centered * vec2(1.0 + offset);
      float vig = clamp(1.0 - dot(uvVig, uvVig) * darkness, 0.0, 1.0);
      col *= vig;

      // 35mm luminance grain (tactile vintage detective film texture in Noir mode!)
      float n = (hash12(gl_FragCoord.xy) - 0.5) * grain;
      col = clamp(col + vec3(n), 0.0, 1.0);

      gl_FragColor = vec4(col, base.a);
    }
  `,
};

function detectIPadOrMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod|Android|Mobile/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export interface PageFlipRequest {
  nonce: number;
  direction: 1 | -1;
  target: 'binder' | string;
}

export interface SheetStatusEvent {
  target: 'binder' | string;
  sheet: number;
  total: number;
  action: BookEdgeActionResult['action'];
}

export interface DeskBookDragState {
  active: boolean;
  bookId: string | null;
  /** عنصر (ورقة/صورة/ملصق) يُسحب نحو سلة المشهد */
  ephemeraId?: string | null;
  clientX: number;
  clientY: number;
}

/** بيانات الكاميرا الظاهرة جنب التكبير والتصغير (الزوايا بالدرجات) */
export interface CameraReadout {
  dist: number;
  pos: [number, number, number];
  rot: [number, number, number]; // X = رفع/خفض النظر، Y = الالتفات، Z = الميل
}

/** محطة كاميرا محفوظة */
export interface CameraStation {
  id: string;
  name: string;
  pos: [number, number, number];
  target: [number, number, number];
  roll: number; // راديان
  fov: number;
}

export interface SahifaCanvasBridge {
  projectClientToDesk: (clientX: number, clientY: number) => { x: number; z: number } | null;
  /** هل النقطة فوق الرف؟ (إسقاط الكتاب عليه يعيده إلى الرف كالمغناطيس) */
  isOverWallShelves: (clientX: number, clientY: number) => boolean;
  setPendingBookDropPos: (bookId: string, worldX: number, worldZ: number) => void;
  pickEphemeraDropAtClient: (
    clientX: number,
    clientY: number,
    magneticSnap: boolean
  ) => EphemeraSurfaceHit | null;
  setMagneticPreviewAtClient: (
    clientX: number,
    clientY: number,
    magneticSnap: boolean
  ) => EphemeraSurfaceHit | null;
  clearMagneticPreview: () => void;
  getCurrentBinderSheet: () => number;
  getBookCurrentSheet: (bookId: string) => number;
  zoomBy: (factor: number) => void;
  setCameraReadout: (patch: Partial<CameraReadout>) => void;
  captureStation: () => Omit<CameraStation, 'id' | 'name'>;
  goToStation: (st: CameraStation) => void;
}

interface Sahifa3DCanvasProps {
  state: SahifaState;
  activeBook: SahifaBook;
  viewYear: number;
  viewMonth: number;
  selectedDate: string;
  cameraPreset: CameraPresetId;
  cameraProximity?: CameraProximityLevel;
  cameraRequestNonce: number;
  folioOpen: boolean;
  binderFolded: boolean;
  stationBookId: string | null;
  pageFlipRequest: PageFlipRequest;
  lensFov: number;
  editorialFocusTarget?: 'binder' | 'calendar' | 'board' | string;
  selectedEphemeraId?: string | null;
  lightStudioOpen?: boolean;
  canvasBridgeRef?: React.MutableRefObject<SahifaCanvasBridge | null>;
  /** zoom = true فقط عند النقر المزدوج على وسط الكتاب: وحده يقرّب الكاميرا */
  onInteract: (meta: InteractiveMeta, zone: ClickZone, zoom?: boolean) => void;
  onHoverChange: (meta: InteractiveMeta | null) => void;
  onStationBookChange?: (bookId: string | null) => void;
  onSheetStatusChange?: (status: SheetStatusEvent) => void;
  onDeskBookDragChange?: (drag: DeskBookDragState) => void;
  onDeskBookDropReturnCheck?: (bookId: string, clientX: number, clientY: number) => boolean;
  /** سحب كتاب من الرف نحو الطاولة */
  onShelfBookDragStart?: (bookId: string, clientX: number, clientY: number) => void;
  onEphemeraDropBinCheck?: (ephemeraId: string, clientX: number, clientY: number) => boolean;
  onSelectEphemera?: (id: string | null) => void;
  onUpdateEphemera?: (id: string, patch: Partial<StudioEphemeraItem>) => void;
  onBringEphemeraToFront?: (id: string) => void;
  onEphemeraScreensDetected?: (assetId: string, count: number) => void;
  onSelectBoardPage?: (page: number) => void;
  onCloseLightStudio?: () => void;
  onBoard2DRectChange?: (rect: Board2DScreenRect | null) => void;
  onCameraChange?: (cam: CameraReadout) => void;
  /** نقرتان على عنصر: خيار إيداعه في سلة المشهد */
  onRequestSceneBin?: (req: { kind: 'book' | 'ephemera'; id: string; clientX: number; clientY: number }) => void;
}

/** Exact narrow telephoto FOV (10°, ~135mm eq.) for a flat, 2D vector-like wall-board editing perspective */
export const BOARD_2D_FOV = 10;

export function isFrontBoardEditCamera(
  preset: CameraPresetId,
  proximity: CameraProximityLevel
): boolean {
  return preset === 'board2d' || preset === 'front' || (preset === 'board' && proximity >= 4);
}

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  // Immersive studio flat-angled perspective filling the viewport edge-to-edge with the knotty wood desk, corkboard ledge & props
  // عين شخص جالس على المكتب: ٤٥ سم فوق سطح الطاولة (الوحدة ≈ ١٩ سم)، فوق مقدمة الطاولة،
  // تنظر للأمام بشكل طبيعي بميل خفيف ~١٠° للأسفل — ليست عمودية من فوق
  overview: { pos: [0.02, 2.37, 1.15], target: [0.02, 1.85, -1.8] },
  // Pure vertical Top-Down / Bird's-Eye View directly overhead (90° flat-lay with tiny 0.004 Z guard against polar gimbal lock)
  topdown: { pos: [0.02, 5.25, 0.104], target: [0.02, 0.0, 0.1] },
  // Pure dead-level Frontal View facing the 9:6 wall board straight ahead
  front: { pos: [-0.04, 1.62, 16.4], target: [-0.04, 1.62, -1.47] },
  // Front-View 2D Editing Mood (wall-mounted 9:6 board): dynamically solved at exact 10° focal length & perpendicular distance
  board2d: { pos: [-0.04, 1.62, 16.4], target: [-0.04, 1.62, -1.47] },
  // Dead-Flat Frontal Paper Folio Spread (2D kraft folder collage overlay over matte black backdrop)
  folio2d: { pos: [0.68, 2.35, 0.084], target: [0.68, 0.05, 0.08] },
  // Vertical Editorial Framing (dynamically recomputed from live object Box3 for exact 10px edge margin!)
  editorial: { pos: [-0.56, 2.38, 0.224], target: [-0.56, 0.06, 0.22] },
  // Right Half of Desk (Paper Folio, Satin-Gold Desk Lamp & Right Workspace)
  deskRight: { pos: [1.46, 2.22, 1.56], target: [1.34, 0.08, 0.12] },
  // Left Half of Desk (Brown Leather Binder, Stacked Journals & Loose Sheets)
  deskLeft: { pos: [-1.42, 2.22, 1.58], target: [-1.36, 0.08, 0.16] },
  // Focused view on the Matte Ribbed Calendar Portfolio
  calendar: { pos: [1.46, 2.15, 1.48], target: [1.48, 0.05, 0.08] },
  // Intimate close-up on the Open Full-Grain Leather Sewn Notebook & Curved Pages
  notebook: { pos: [-0.52, 1.72, 1.32], target: [-0.56, 0.06, 0.22] },
  // Architectural eye-level view of the 9:6 Natural Cork Pinboard, Blueprint & Walnut Ledge
  board: { pos: [-0.04, 1.64, 2.58], target: [-0.04, 1.62, -1.52] },
  // Head-on studio view of the Two Floating Solid-Wood Wall Bookshelves
  shelves: { pos: [-3.44, 1.54, 1.24], target: [-3.48, 1.48, -1.42] },
  // Macro close-up of the Left Dishonored-Style Books with Loose Sheets, Brass Corners & Buckles
  bookshelf: { pos: [-2.54, 1.68, 1.44], target: [-2.68, 0.08, 0.06] },
  // Cinematic macro view of the Spun Satin-Gold Dome Lamp, Ribbed Folio & Morning Sunbeam
  lamp: { pos: [2.8, 1.48, 1.56], target: [2.95, 0.44, 0.04] },
};

function resolveCameraWithProximity(
  presetId: CameraPresetId,
  proximity: CameraProximityLevel,
  fovDeg: number,
  aspect: number
): { pos: [number, number, number]; target: [number, number, number] } {
  const halfTan = Math.tan(THREE.MathUtils.degToRad(Math.max(12, fovDeg)) * 0.5);
  const safeAspect = Math.max(0.6, aspect);

  // Handcrafted 5-step proximity positions for the 4 quick-navigation zones:
  // 1 = Far, 2 = Medium, 3 = Close, 4 = Pure Frontal (wall) or Pure Overhead 90° (desk),
  // 5 = Edge-to-Edge Full-Screen Vertical/Frontal (outer edges touch viewport borders!)
  if (presetId === 'board') {
    if (proximity === 1) return { pos: [-0.04, 1.76, 4.35], target: [-0.04, 1.54, -1.52] };
    if (proximity === 2) return { pos: [-0.04, 1.64, 2.72], target: [-0.04, 1.62, -1.52] };
    if (proximity === 3) return { pos: [-0.04, 1.62, 1.48], target: [-0.04, 1.62, -1.52] };
    const fill = proximity === 5 ? 0.96 : 0.84;
    const distY = (2.58 / fill) / (2 * halfTan);
    const distX = (3.72 / fill) / (2 * halfTan * safeAspect);
    const dist = Math.max(1.45, Math.min(7.5, Math.max(distY, distX)));
    return { pos: [-0.04, 1.62, -1.46 + dist], target: [-0.04, 1.62, -1.46] };
  }

  if (presetId === 'shelves') {
    if (proximity === 1) return { pos: [-2.55, 1.65, 3.15], target: [-3.35, 1.36, -1.42] };
    if (proximity === 2) return { pos: [-3.18, 1.54, 1.68], target: [-3.48, 1.46, -1.42] };
    if (proximity === 3) return { pos: [-3.38, 1.5, 0.56], target: [-3.48, 1.48, -1.42] };
    const fill = proximity === 5 ? 0.99 : 0.84;
    const distY = (1.56 / fill) / (2 * halfTan);
    const distX = (1.88 / fill) / (2 * halfTan * safeAspect);
    const dist = Math.max(1.15, Math.min(6.2, Math.max(distY, distX)));
    return { pos: [-3.48, 1.48, -1.24 + dist], target: [-3.48, 1.48, -1.24] };
  }

  if (presetId === 'deskRight') {
    if (proximity === 1) return { pos: [1.58, 3.55, 2.45], target: [1.18, 0.08, 0.1] };
    if (proximity === 2) return { pos: [1.46, 2.22, 1.56], target: [1.34, 0.08, 0.12] };
    if (proximity === 3) return { pos: [1.22, 1.38, 0.92], target: [1.12, 0.06, 0.1] };
    const fill = proximity === 5 ? 0.99 : 0.84;
    const distZ = (1.86 / fill) / (2 * halfTan);
    const distX = (2.75 / fill) / (2 * halfTan * safeAspect);
    const height = Math.max(1.45, Math.min(5.2, Math.max(distZ, distX)));
    return { pos: [1.52, 0.06 + height, 0.104], target: [1.52, 0.06, 0.1] };
  }

  if (presetId === 'deskLeft') {
    if (proximity === 1) return { pos: [-1.52, 3.55, 2.45], target: [-1.22, 0.08, 0.14] };
    if (proximity === 2) return { pos: [-1.42, 2.22, 1.58], target: [-1.36, 0.08, 0.16] };
    if (proximity === 3) return { pos: [-1.18, 1.38, 0.94], target: [-1.18, 0.06, 0.18] };
    const fill = proximity === 5 ? 0.99 : 0.84;
    const distZ = (1.86 / fill) / (2 * halfTan);
    const distX = (2.75 / fill) / (2 * halfTan * safeAspect);
    const height = Math.max(1.45, Math.min(5.2, Math.max(distZ, distX)));
    return { pos: [-1.42, 0.06 + height, 0.164], target: [-1.42, 0.06, 0.16] };
  }

  const base = CAMERA_PRESETS[presetId] || CAMERA_PRESETS.overview;
  if (proximity === 2) return base;

  const [tx, ty, tz] = base.target;
  const dx = base.pos[0] - tx;
  const dy = base.pos[1] - ty;
  const dz = base.pos[2] - tz;
  const baseDist = Math.max(0.8, Math.hypot(dx, dy, dz));

  if (proximity === 4 || proximity === 5) {
    const tightMul = proximity === 5 ? 0.68 : 0.92;
    if (presetId === 'front') {
      const dist = Math.max(1.6, Math.min(6.4, baseDist * tightMul));
      return { pos: [tx, ty, tz + dist], target: [tx, ty, tz] };
    }
    const height = Math.max(1.15, Math.min(5.4, baseDist * tightMul));
    return { pos: [tx, ty + height, tz + 0.004], target: [tx, ty, tz] };
  }

  const scale = proximity === 1 ? 1.42 : 0.62;
  return {
    pos: [tx + dx * scale, Math.max(0.45, ty + dy * scale), tz + dz * scale],
    target: [tx, ty, tz],
  };
}

const LIGHTING_PRESETS: Record<
  StudioLightingPreset,
  {
    bg: number;
    fogNear: number;
    fogFar: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    keyColor: number;
    keyIntensity: number;
    keyPos: [number, number, number];
    windowWashColor: number;
    windowWashIntensity: number;
    rimColor: number;
    rimIntensity: number;
    exposure: number;
  }
> = {
  // Ultra-Dark Chiaroscuro («عاتم للغاية»): pitch-dark atmosphere, velvet shadows, minimal moonlight edge
  noir: {
    bg: 0xf4f4f2,
    fogNear: 14,
    fogFar: 36,
    hemiSky: 0x262c38,
    hemiGround: 0x0d0b09,
    hemiIntensity: 0.045,
    keyColor: 0xa2b2c8,
    keyIntensity: 0.24,
    keyPos: [5.6, 3.85, 2.2],
    windowWashColor: 0xd0884a,
    windowWashIntensity: 0.08,
    rimColor: 0x5c708c,
    rimIntensity: 0.14,
    exposure: 0.72,
  },
  // Soft Diffused Studio Light («ضوء ناعم»): calm overcast studio light, zero overexposure or white glare
  morning: {
    bg: 0xf8f8f6,
    fogNear: 24,
    fogFar: 54,
    hemiSky: 0xd8dce0,
    hemiGround: 0x7b6f60,
    hemiIntensity: 0.36,
    keyColor: 0xfff0da,
    keyIntensity: 1.05,
    keyPos: [6.0, 4.15, 2.05],
    windowWashColor: 0xffe8c6,
    windowWashIntensity: 0.45,
    rimColor: 0xa8bbd0,
    rimIntensity: 0.24,
    exposure: 0.9,
  },
  // Gently / Slightly Lit Studio («مضيء قليلاً»): warm restrained dusk glow with crisp shadow modeling
  golden: {
    bg: 0xf5f4f0,
    fogNear: 22,
    fogFar: 48,
    hemiSky: 0x9b8e7d,
    hemiGround: 0x4b3f32,
    hemiIntensity: 0.22,
    keyColor: 0xffd29e,
    keyIntensity: 0.78,
    keyPos: [6.3, 3.1, 2.3],
    windowWashColor: 0xf4c288,
    windowWashIntensity: 0.32,
    rimColor: 0x8ea0ba,
    rimIntensity: 0.2,
    exposure: 0.85,
  },
  // Dim Intimate Evening («خافت دافئ»): deeply dimmed twilight study lit softly by the desk lamp
  evening: {
    bg: 0xf4f3f0,
    fogNear: 20,
    fogFar: 44,
    hemiSky: 0x353c4c,
    hemiGround: 0x1d1712,
    hemiIntensity: 0.1,
    keyColor: 0xc9b498,
    keyIntensity: 0.42,
    keyPos: [4.8, 4.2, 2.7],
    windowWashColor: 0xe6a866,
    windowWashIntensity: 0.16,
    rimColor: 0x627494,
    rimIntensity: 0.15,
    exposure: 0.8,
  },
};

const _ndc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _goalPos = new THREE.Vector3();
const _goalTarget = new THREE.Vector3();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.22);
const _dragHit = new THREE.Vector3();

let cachedSoftwareGl: boolean | null = null;

function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    // Release the probe context immediately so we never leak a browser WebGL context slot!
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = false;
    return false;
  }
}

export const Sahifa3DCanvas: React.FC<Sahifa3DCanvasProps> = ({
  state,
  activeBook,
  viewYear,
  viewMonth,
  selectedDate,
  cameraPreset,
  cameraProximity = 2 as CameraProximityLevel,
  cameraRequestNonce,
  folioOpen,
  binderFolded,
  stationBookId,
  pageFlipRequest,
  lensFov,
  editorialFocusTarget = 'binder',
  selectedEphemeraId = null,
  lightStudioOpen = false,
  canvasBridgeRef,
  onInteract,
  onHoverChange,
  onStationBookChange,
  onSheetStatusChange,
  onDeskBookDragChange,
  onDeskBookDropReturnCheck,
  onShelfBookDragStart,
  onEphemeraDropBinCheck,
  onSelectEphemera,
  onUpdateEphemera,
  onBringEphemeraToFront,
  onEphemeraScreensDetected,
  onSelectBoardPage,
  onCloseLightStudio,
  onBoard2DRectChange,
  onCameraChange,
  onRequestSceneBin,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [glEpoch, setGlEpoch] = useState(0);

  const onInteractRef = useRef(onInteract);
  const onHoverRef = useRef(onHoverChange);
  const onStationChangeRef = useRef(onStationBookChange);
  const onSheetStatusRef = useRef(onSheetStatusChange);
  const onDeskBookDragRef = useRef(onDeskBookDragChange);
  const onDeskBookDropReturnRef = useRef(onDeskBookDropReturnCheck);
  const onSelectEphemeraRef = useRef(onSelectEphemera);
  const onUpdateEphemeraRef = useRef(onUpdateEphemera);
  const onBringEphemeraToFrontRef = useRef(onBringEphemeraToFront);
  const onScreensDetectedRef = useRef(onEphemeraScreensDetected);
  const onSelectBoardPageRef = useRef(onSelectBoardPage);
  const onCloseLightStudioRef = useRef(onCloseLightStudio);
  const onBoard2DRectChangeRef = useRef(onBoard2DRectChange);
  onInteractRef.current = onInteract;
  onHoverRef.current = onHoverChange;
  onStationChangeRef.current = onStationBookChange;
  onSheetStatusRef.current = onSheetStatusChange;
  onDeskBookDragRef.current = onDeskBookDragChange;
  onDeskBookDropReturnRef.current = onDeskBookDropReturnCheck;
  const onShelfBookDragStartRef = useRef(onShelfBookDragStart);
  onShelfBookDragStartRef.current = onShelfBookDragStart;
  const onRequestSceneBinRef = useRef(onRequestSceneBin);
  onRequestSceneBinRef.current = onRequestSceneBin;
  const onCameraChangeRef = useRef(onCameraChange);
  onCameraChangeRef.current = onCameraChange;
  const onEphemeraDropBinRef = useRef(onEphemeraDropBinCheck);
  onEphemeraDropBinRef.current = onEphemeraDropBinCheck;
  onSelectEphemeraRef.current = onSelectEphemera;
  onUpdateEphemeraRef.current = onUpdateEphemera;
  onBringEphemeraToFrontRef.current = onBringEphemeraToFront;
  onScreensDetectedRef.current = onEphemeraScreensDetected;
  onSelectBoardPageRef.current = onSelectBoardPage;
  onCloseLightStudioRef.current = onCloseLightStudio;
  onBoard2DRectChangeRef.current = onBoard2DRectChange;
  const isBoard2DActive = isFrontBoardEditCamera(cameraPreset, cameraProximity);
  const isBoard2DRef = useRef<boolean>(isBoard2DActive);
  isBoard2DRef.current = isBoard2DActive;
  const controlsRef = useRef<OrbitControls | null>(null);
  const board2DLockApiRef = useRef<((active: boolean) => void) | null>(null);
  const exitBookEditRef = useRef<(() => void) | null>(null);
  const resetRollRef = useRef<(() => void) | null>(null);

  const magneticSnapRef = useRef<boolean>(state.preferences.magneticSnapEnabled !== false);
  magneticSnapRef.current = state.preferences.magneticSnapEnabled !== false;

  const isEditModeRef = useRef<boolean>((state.preferences.renderQuality || 'high') === 'edit');
  isEditModeRef.current = (state.preferences.renderQuality || 'high') === 'edit';

  const ephemeraItemsRef = useRef<StudioEphemeraItem[]>(state.ephemeraItems || []);
  ephemeraItemsRef.current = state.ephemeraItems || [];

  const latestDeskBooksRef = useRef<SahifaBook[]>([]);
  latestDeskBooksRef.current = (state.deskBookIds || [])
    .map((id) => state.books.find((b) => b.id === id))
    .filter((b): b is SahifaBook => Boolean(b))
    .slice(0, MAX_DESK_BOOKS);

  const studioRef = useRef<SahifaStudioHandles | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const defaultLightsRef = useRef<THREE.Object3D[]>([]);
  const lightStudioRef = useRef<LightStudioHandle | null>(null);
  const lightingPresetRef = useRef<{ preset: StudioLightingPreset; lampOn: boolean }>({
    preset: state.preferences.lightingPreset,
    lampOn: state.preferences.lampOn,
  });
  lightingPresetRef.current = {
    preset: state.preferences.lightingPreset,
    lampOn: state.preferences.lampOn,
  };
  const qualityApiRef = useRef<((q: RenderQualityPreset) => void) | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const cameraGoalRef = useRef<{
    active: boolean;
    pos: [number, number, number];
    target: [number, number, number];
  }>({
    active: false,
    pos: CAMERA_PRESETS.overview.pos,
    target: CAMERA_PRESETS.overview.target,
  });
  const targetFovRef = useRef<number>(lensFov);
  const folioTargetAngleRef = useRef<number>(folioOpen ? -Math.PI * 0.54 : 0);
  const pageFlipRef = useRef<{
    active: boolean;
    progress: number;
    direction: 1 | -1;
    target: 'binder' | string;
  }>({
    active: false,
    progress: 0,
    direction: 1,
    target: 'binder',
  });
  const lightingApiRef = useRef<((preset: StudioLightingPreset, lampOn: boolean) => void) | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    // صفحة التحميل: بناء المشهد مهمة تنتهي بعد أول إطارين مرسومين
    const endSceneBuild = trackLoad();

    const isSoftwareGl = detectSoftwareGl();
    const isIPadOrMobile = detectIPadOrMobile();
    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    let viewportW = width;
    let viewportH = height;

    const computeTargetDpr = (
      quality: RenderQualityPreset,
      forceUncapped: boolean,
      cssW: number
    ): number => {
      if (isSoftwareGl) return 1.0;
      const nativeDpr = window.devicePixelRatio || 1;
      if (quality === 'edit') {
        const editCap = isIPadOrMobile ? 1.25 : 1.5;
        return Math.min(Math.max(nativeDpr, 1.25), editCap);
      }
      // High Quality Usage Mode: crisp supersampling so distant book silhouettes & spines stay razor-smooth
      const minSupersample = isIPadOrMobile ? 1.25 : forceUncapped ? 2.0 : 1.75;
      const maxCap = forceUncapped
        ? isIPadOrMobile
          ? 2.25
          : 3.0
        : isIPadOrMobile
          ? 1.75
          : 2.5;
      const maxSafeByWidth = Math.max(1.25, 3600 / Math.max(640, cssW));
      return Math.min(Math.max(nativeDpr, minSupersample), maxCap, maxSafeByWidth);
    };

    const initQuality: RenderQualityPreset = state.preferences.renderQuality || 'high';
    const initDpr = computeTargetDpr(initQuality, false, width);

    // AgX Tone Mapping + sRGB Output + WebGL2 4x Hardware MSAA + Linear-Space SMAA
    const usePostFX = !isSoftwareGl;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      stencil: false,
      depth: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(initDpr);
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const glContext = renderer.getContext();
    const supportsHalfFloat =
      renderer.capabilities.isWebGL2 &&
      (renderer.extensions.has('EXT_color_buffer_float') ||
        renderer.extensions.has('EXT_color_buffer_half_float'));
    const maxTexSize = renderer.capabilities.maxTextureSize || 2048;

    const scene = new THREE.Scene();
    const initLightCfg = LIGHTING_PRESETS[state.preferences.lightingPreset];
    scene.background = new THREE.Color(initLightCfg.bg);
    scene.fog = null;

    // Custom High-Contrast Studio Softbox HDRI Environment (frames=1 baked PMREM!)
    let activeEnvPreset: StudioLightingPreset = state.preferences.lightingPreset;
    let envRT = createStudioHDRIEnvironment(renderer, activeEnvPreset);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.12, 65);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.075;
    controls.minDistance = 0.45;
    controls.maxDistance = 48;
    controls.minPolarAngle = 0.05;
    controls.maxPolarAngle = Math.PI * 0.72;
    // Strictly limit vertical-axis (Y-axis / azimuth) orbit rotation:
    // سحب بإصبع واحد = حركة رأس حول الكاميرا نفسها (التفات أفقي + رفع وخفض النظر)
    // الالتفات يمينًا ويسارًا حول الكاميرا نفسها يغيّر الزاوية الأفقية بحرية
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.screenSpacePanning = true;
    controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: null as unknown as THREE.MOUSE,
    };
    controls.touches = {
      ONE: null as unknown as THREE.TOUCH,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.panSpeed = 1.05;
    controls.rotateSpeed = 0.48;
    controls.update();

    // حالة سحب الكاميرا (أفقي = التفات، عمودي = رفع وخفض النظر)
    const _camDragOffset = new THREE.Vector3();
    const _camDragSpherical = new THREE.Spherical();
    const activePointers = new Set<number>();
    let camDragArmed = false;
    let isCameraDragging = false;
    let camDragPointerId: number | null = null;
    let camDragLastX = 0;
    let camDragLastY = 0;
    let camVelX = 0;
    let camVelPhi = 0;

    // سحب بإصبع واحد = حركة رأس: أفقي يلتفت يمين/يسار، عمودي يرفع/يخفض النظر — والكاميرا ثابتة في مكانها
    const applySplitCameraDelta = (deltaYaw: number, deltaPhi: number) => {
      if (deltaYaw !== 0 || deltaPhi !== 0) rotateAroundSelf(deltaYaw, deltaPhi);
    };

    // الدوران حول الكاميرا نفسها (لا حول عنصر): الكاميرا ثابتة والنقطة التي تنظر إليها هي التي تتحرك
    function rotateAroundSelf(deltaYaw: number, deltaPhi: number) {
      _camDragOffset.copy(controls.target).sub(camera.position);
      _camDragSpherical.setFromVector3(_camDragOffset);
      // اتجاه النظر: π/2 أفقي، π للأسفل تمامًا، وأقل من π/2 رفع الرأس للأعلى
      const nextPhi = THREE.MathUtils.clamp(_camDragSpherical.phi - deltaPhi, Math.PI * 0.3, Math.PI - 0.06);
      const nextTheta = _camDragSpherical.theta + deltaYaw;
      if (nextPhi === _camDragSpherical.phi && deltaYaw === 0) return;
      _camDragSpherical.phi = nextPhi;
      _camDragSpherical.theta = nextTheta;
      _camDragSpherical.makeSafe();
      _camDragOffset.setFromSpherical(_camDragSpherical);
      controls.target.copy(camera.position).add(_camDragOffset);
      camera.lookAt(controls.target);
    }

    // ميل الكاميرا (Z): OrbitControls يلغيه مع كل تحديث، فيُعاد تطبيقه بعد التحديث
    let cameraRoll = 0;
    resetRollRef.current = () => {
      cameraRoll = 0;
    };
    const _readDir = new THREE.Vector3();
    const readCamera = (): CameraReadout => {
      _readDir.copy(controls.target).sub(camera.position);
      const dist = _readDir.length();
      _readDir.normalize();
      const pitch = Math.asin(THREE.MathUtils.clamp(_readDir.y, -1, 1));
      const yaw = Math.atan2(-_readDir.x, -_readDir.z);
      const deg = THREE.MathUtils.radToDeg;
      return {
        dist,
        pos: [camera.position.x, camera.position.y, camera.position.z],
        rot: [deg(pitch), deg(yaw), deg(cameraRoll)],
      };
    };
    let lastCamEmit = 0;
    let lastCamKey = '';
    const emitCamera = (force: boolean) => {
      const cb = onCameraChangeRef.current;
      if (!cb) return;
      const now = performance.now();
      if (!force && now - lastCamEmit < 80) return;
      const r = readCamera();
      const key = [r.dist, ...r.pos, ...r.rot].map((v) => v.toFixed(3)).join(',');
      if (key === lastCamKey) return;
      lastCamKey = key;
      lastCamEmit = now;
      cb(r);
    };

    // Multi-Light Bedroom Chiaroscuro Rig (STRICTLY 1 live castShadow light!)
    const hemiLight = new THREE.HemisphereLight(
      initLightCfg.hemiSky,
      initLightCfg.hemiGround,
      initLightCfg.hemiIntensity
    );
    scene.add(hemiLight);

    // Primary Warm Architectural Window / Study Key SpotLight (4096px Desktop / 1024px Mobile, PCFSoftShadowMap!)
    const keySpot = new THREE.SpotLight(
      initLightCfg.keyColor,
      initLightCfg.keyIntensity * 27,
      19,
      0.84,
      0.88,
      1.35
    );
    keySpot.position.fromArray(initLightCfg.keyPos);
    keySpot.target.position.set(-0.25, 0.0, 0.12);
    keySpot.castShadow = !isSoftwareGl;
    const shadowRes =
      isIPadOrMobile || maxTexSize < 4096
        ? 1024
        : 2048;
    keySpot.shadow.mapSize.set(shadowRes, shadowRes);
    keySpot.shadow.camera.near = 1.5;
    keySpot.shadow.camera.far = 14.5;
    keySpot.shadow.bias = -0.0003;
    keySpot.shadow.normalBias = 0.028;
    keySpot.shadow.radius = 2.5;
    scene.add(keySpot);
    scene.add(keySpot.target);

    // Warm sunlit window rim PointLight (castShadow = false — outlines paper stack thickness, brass bevels & steel rings!)
    const windowWashLight = new THREE.PointLight(
      initLightCfg.windowWashColor,
      initLightCfg.windowWashIntensity,
      8.8,
      1.55
    );
    windowWashLight.position.set(2.85, 1.45, 0.75);
    windowWashLight.castShadow = false;
    scene.add(windowWashLight);

    // Cool architectural shadow fill DirectionalLight (warm-vs-cool PlayStation chiaroscuro modeling!)
    const rimLight = new THREE.DirectionalLight(initLightCfg.rimColor, initLightCfg.rimIntensity);
    rimLight.position.set(-4.8, 3.8, 2.2);
    rimLight.castShadow = false;
    scene.add(rimLight);

    // Physical Studio Softboxes (RectAreaLight — real elongated specular highlights across leather, lacquered wood & brass!)
    let warmSoftbox: THREE.RectAreaLight | null = null;
    let coolSoftbox: THREE.RectAreaLight | null = null;
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      warmSoftbox = new THREE.RectAreaLight(0xffdfb4, 2.1, 4.6, 2.6);
      warmSoftbox.position.set(4.8, 2.75, 1.35);
      warmSoftbox.lookAt(-0.3, 0.05, 0.15);
      scene.add(warmSoftbox);

      coolSoftbox = new THREE.RectAreaLight(0xa4c4eb, 1.05, 4.8, 2.6);
      coolSoftbox.position.set(-4.8, 2.95, 1.2);
      coolSoftbox.lookAt(0.2, 0.1, 0.1);
      scene.add(coolSoftbox);
    }

    sceneRef.current = scene;
    rendererRef.current = renderer;
    defaultLightsRef.current = [
      hemiLight,
      keySpot,
      windowWashLight,
      rimLight,
      ...(warmSoftbox ? [warmSoftbox] : []),
      ...(coolSoftbox ? [coolSoftbox] : []),
    ];

    // PlayStation AAA HDR Post-Processing Composer:
    // 4x WebGL2 Hardware MSAA RenderTarget -> RenderPass -> Full-Res GTAO -> Restrained Optical Bloom -> Linear SMAA -> AgX OutputPass -> 35mm Grade
    let composer: EffectComposer | null = null;
    let composerRT: THREE.WebGLRenderTarget | null = null;
    let gtaoPass: GTAOPass | null = null;
    let gradePass: ShaderPass | null = null;
    const canUseGtao = !isIPadOrMobile && supportsHalfFloat && maxTexSize >= 4096;
    if (usePostFX && !glContext.isContextLost()) {
      const msaaSamples = renderer.capabilities.isWebGL2
        ? Math.min(4, renderer.capabilities.maxSamples || 4)
        : 0;
      composerRT = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(width * initDpr)),
        Math.max(1, Math.floor(height * initDpr)),
        {
          type: supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
          format: THREE.RGBAFormat,
          samples: msaaSamples,
        }
      );
      composer = new EffectComposer(renderer, composerRT);
      composer.addPass(new RenderPass(scene, camera));

      // Ground-Truth Ambient Occlusion at FULL 1.0x resolution (smoothly denoised to prevent diagonal banding on bright paper!)
      if (canUseGtao) {
        gtaoPass = new GTAOPass(scene, camera, width, height);
        gtaoPass.output = GTAOPass.OUTPUT.Default;
        gtaoPass.blendIntensity = 0.14;
        gtaoPass.setSceneClipBox(
          new THREE.Box3(new THREE.Vector3(-4.8, -0.4, -2.1), new THREE.Vector3(4.8, 3.2, 2.3))
        );
        gtaoPass.updateGtaoMaterial({
          radius: 0.09,
          distanceExponent: 2.0,
          thickness: 0.45,
          distanceFallOff: 0.96,
          scale: 1.0,
          samples: 24,
        });
        gtaoPass.updatePdMaterial({
          lumaPhi: 10,
          depthPhi: 5.0,
          normalPhi: 5.5,
          radius: 3,
          radiusExponent: 2,
          rings: 2,
          samples: 16,
        });
        composer.addPass(gtaoPass);
      }

      // Bloom disabled to prevent any blurry glow dots or light haze across books and paper

      // Crisp Subpixel Anti-Aliasing in linear-sRGB space (BEFORE OutputPass per Three.js SMAAPass contract!)
      composer.addPass(new SMAAPass());

      // Linear HDR -> AgX Filmic Tone Mapping + sRGB output
      composer.addPass(new OutputPass());

      // Subtle 35mm Cinema Contrast, Warm/Cool Split-Tone, Micro-Grain & Lens Vignette
      gradePass = new ShaderPass(CinematicGradeShader);
      composer.addPass(gradePass);

      // Size composer AFTER all passes are attached so SMAAPass & GTAOPass initialize at full pixel resolution on frame 1!
      composer.setPixelRatio(initDpr);
      composer.setSize(width, height);
    }

    let triggerRender = () => {};
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const studio = buildSahifaStudioScene(
      state,
      activeBook,
      viewYear,
      viewMonth,
      selectedDate,
      maxAniso,
      isIPadOrMobile,
      () => triggerRender(),
      isSoftwareGl,
      (assetId, count) => onScreensDetectedRef.current?.(assetId, count)
    );
    scene.add(studio.root);
    studioRef.current = studio;

    studio.folioPivot.rotation.x = folioTargetAngleRef.current;

    let activeLampOn: boolean = state.preferences.lampOn;
    let hasInitializedLighting = false;

    // Coalesced On-Demand Rendering Loop + Software-GL Fence Guard
    let rafId = 0;
    let renderNeeded = true;
    let lastTime = performance.now();
    let lastTexelCheck = 0;
    let destroyed = false;
    let contextLost = false;
    const isGlAlive = () => !destroyed && !contextLost && !glContext.isContextLost();

    const applyLighting = (preset: StudioLightingPreset, lampOn: boolean) => {
      if (!isGlAlive()) return;
      const cfg = LIGHTING_PRESETS[preset];
      scene.background = new THREE.Color(cfg.bg);
      scene.fog = null;
      hemiLight.color.setHex(cfg.hemiSky);
      hemiLight.groundColor.setHex(cfg.hemiGround);
      hemiLight.intensity = cfg.hemiIntensity;
      keySpot.color.setHex(cfg.keyColor);
      keySpot.intensity = cfg.keyIntensity * 27;
      keySpot.position.set(...cfg.keyPos);
      windowWashLight.color.setHex(cfg.windowWashColor);
      windowWashLight.intensity = cfg.windowWashIntensity;
      rimLight.color.setHex(cfg.rimColor);
      rimLight.intensity = cfg.rimIntensity;
      renderer.toneMappingExposure = cfg.exposure;

      const isNoir = preset === 'noir';
      if (warmSoftbox && coolSoftbox) {
        if (isNoir) {
          warmSoftbox.color.setHex(0xd88846);
          warmSoftbox.intensity = lampOn ? 0.42 : 0.06;
          coolSoftbox.color.setHex(0x526480);
          coolSoftbox.intensity = 0.12;
        } else if (preset === 'evening') {
          warmSoftbox.color.setHex(0xe8a864);
          warmSoftbox.intensity = lampOn ? 0.68 : 0.16;
          coolSoftbox.color.setHex(0x5e769c);
          coolSoftbox.intensity = 0.18;
        } else if (preset === 'golden') {
          warmSoftbox.color.setHex(0xf2c58e);
          warmSoftbox.intensity = 0.78;
          coolSoftbox.color.setHex(0x839cbe);
          coolSoftbox.intensity = 0.28;
        } else {
          warmSoftbox.color.setHex(0xf6e6d0);
          warmSoftbox.intensity = 0.85;
          coolSoftbox.color.setHex(0xa8bdd6);
          coolSoftbox.intensity = 0.42;
        }
      }

      if (gradePass) {
        gradePass.uniforms.noirMode.value = isNoir ? 0.38 : 0.0;
        gradePass.uniforms.darkness.value = isNoir
          ? 0.46
          : preset === 'evening'
            ? 0.32
            : preset === 'golden'
              ? 0.18
              : 0.1;
        gradePass.uniforms.warmth.value = isNoir
          ? 0.018
          : preset === 'evening'
            ? 0.025
            : preset === 'golden'
              ? 0.022
              : 0.008;
        gradePass.uniforms.grain.value = 0.0;
        gradePass.uniforms.contrast.value = isNoir ? 1.07 : 1.03;
      }

      // Respect the user's lamp switch honestly — turning the lamp OFF truly dims the desk!
      studio.lampLight.color.setHex(isNoir ? 0xffae62 : 0xffc684);
      studio.lampLight.intensity = lampOn
        ? isNoir
          ? 3.8
          : preset === 'evening'
            ? 4.6
            : preset === 'golden'
              ? 3.2
              : 2.2
        : 0.0;
      studio.lampBulbMat.emissiveIntensity = lampOn ? (isNoir ? 2.4 : 2.6) : 0.08;
      studio.lampShadeMat.emissiveIntensity = lampOn ? 0.55 : 0.05;

      const presetChanged = preset !== activeEnvPreset;
      const lampChanged = lampOn !== activeLampOn;

      if (presetChanged && !glContext.isContextLost()) {
        const nextEnv = createStudioHDRIEnvironment(renderer, preset);
        scene.environment = nextEnv.texture;
        envRT.dispose();
        envRT = nextEnv;
        activeEnvPreset = preset;
      }

      if (hasInitializedLighting && (presetChanged || lampChanged)) {
        studio.updateBakedAtmosphere(preset, lampOn);
      }
      activeLampOn = lampOn;
      hasInitializedLighting = true;
    };
    lightingApiRef.current = applyLighting;
    applyLighting(state.preferences.lightingPreset, state.preferences.lampOn);

    // Stage 4 Speed-to-Quality Runtime Scaling + Uncapped Full-Precision Close-Up Boost!
    // Whenever the camera is close (<= 3.15 units, proximity >= 2 close-up, or narrow macro lens),
    // all DPR, shadow map, GTAO, and texel-density caps are lifted for maximum optical sharpness.
    let activeUseComposer = Boolean(composer);
    let currentQualityPreset: RenderQualityPreset = initQuality;
    let closeUpUncappedActive = false;

    // أثناء الحركة فقط: دقة الشاشة الأصلية وبدون GTAO، وتعود الجودة الكاملة عند التوقف
    let motionLite = false;
    let motionLiteTimer = 0;
    const applyRenderQuality = (quality: RenderQualityPreset, forceUncapped = closeUpUncappedActive) => {
      motionLite = false;
      const effectiveUncapped = quality === 'high' && forceUncapped;
      currentQualityPreset = quality;
      closeUpUncappedActive = effectiveUncapped;
      if (!isGlAlive()) return;
      studio.setSceneQualityMode(quality);
      if (isSoftwareGl) {
        activeUseComposer = false;
        renderer.setPixelRatio(1);
        return;
      }
      const cw = Math.max(1, container.clientWidth);
      const ch = Math.max(1, container.clientHeight);
      const nextDpr = computeTargetDpr(quality, effectiveUncapped, cw);
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(cw, ch, false);

      const nextShadowRes =
        quality === 'edit'
          ? isIPadOrMobile || maxTexSize < 4096
            ? 1024
            : 2048
          : effectiveUncapped
            ? Math.min(4096, maxTexSize)
            : !isIPadOrMobile && maxTexSize >= 4096
              ? 2048
              : 1024;
      if (keySpot.shadow.mapSize.x !== nextShadowRes) {
        keySpot.shadow.mapSize.set(nextShadowRes, nextShadowRes);
        if (keySpot.shadow.map) {
          keySpot.shadow.map.dispose();
          keySpot.shadow.map = null;
        }
      }

      if (composer) {
        composer.setPixelRatio(nextDpr);
        composer.setSize(cw, ch);
        if (gtaoPass) {
          // Disable screen-space GTAO during close-up inspection & edit mode so bright paper pages stay silky smooth
          gtaoPass.enabled = quality === 'high' && canUseGtao && !effectiveUncapped;
          gtaoPass.setSize(cw, ch);
        }
        if (gradePass) {
          gradePass.enabled = quality === 'high';
        }
        activeUseComposer = true;
      } else {
        activeUseComposer = false;
      }
    };
    qualityApiRef.current = (q: RenderQualityPreset) => applyRenderQuality(q, closeUpUncappedActive);
    const enterMotionLite = () => {
      if (motionLite || isSoftwareGl || !isGlAlive()) return;
      motionLite = true;
      const cw = Math.max(1, container.clientWidth);
      const ch = Math.max(1, container.clientHeight);
      const d = Math.min(window.devicePixelRatio || 1, renderer.getPixelRatio());
      if (Math.abs(renderer.getPixelRatio() - d) > 0.01) {
        renderer.setPixelRatio(d);
        renderer.setSize(cw, ch, false);
        if (composer) {
          composer.setPixelRatio(d);
          composer.setSize(cw, ch);
        }
      }
      if (gtaoPass) gtaoPass.enabled = false;
    };
    applyRenderQuality(initQuality, false);

    const afterDraw = (): Promise<void> => {
      if (!isSoftwareGl) return Promise.resolve();
      return new Promise((resolve) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          if (sync) {
            setTimeout(() => {
              try {
                gl.deleteSync(sync);
              } catch {
                // ignore
              }
              resolve();
            }, 80);
            return;
          }
        }
        setTimeout(resolve, 80);
      });
    };

    let board2DScan = false;
    let lastSmartShadowAt = 0;
    const tick = () => {
      rafId = 0;
      if (!isGlAlive()) return;
      // الظل الذكي لخامات المجسمات (يشمل ما يُضاف لاحقاً من دفاتر وعناصر)
      if (performance.now() - lastSmartShadowAt > 1500) {
        lastSmartShadowAt = performance.now();
        applySmartShadow(scene);
      }

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let keepAnimating = false;

      if (cameraGoalRef.current.active) {
        _goalPos.fromArray(cameraGoalRef.current.pos);
        _goalTarget.fromArray(cameraGoalRef.current.target);

        if (isSoftwareGl) {
          camera.position.copy(_goalPos);
          controls.target.copy(_goalTarget);
          cameraGoalRef.current.active = false;
        } else {
          const lambda = 7.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _goalPos.x, lambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _goalPos.y, lambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _goalPos.z, lambda, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _goalTarget.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _goalTarget.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _goalTarget.z, lambda, dt);

          const posDist = camera.position.distanceTo(_goalPos);
          const tgtDist = controls.target.distanceTo(_goalTarget);
          if (posDist < 0.015 && tgtDist < 0.015) {
            camera.position.copy(_goalPos);
            controls.target.copy(_goalTarget);
            cameraGoalRef.current.active = false;
          } else {
            keepAnimating = true;
          }
        }
      }

      // Smooth Lens Focal-Length (FOV) Transitions
      if (Math.abs(camera.fov - targetFovRef.current) > 0.05) {
        if (isSoftwareGl) {
          camera.fov = targetFovRef.current;
        } else {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFovRef.current, 7.5, dt);
          keepAnimating = true;
        }
        camera.updateProjectionMatrix();
      }

      // Smooth Hinged Ribbed Calendar Portfolio Cover Open/Close
      const targetAngle = folioTargetAngleRef.current;
      const curAngle = studio.folioPivot.rotation.x;
      if (Math.abs(curAngle - targetAngle) > 0.004) {
        if (isSoftwareGl) {
          studio.folioPivot.rotation.x = targetAngle;
        } else {
          studio.folioPivot.rotation.x = THREE.MathUtils.damp(curAngle, targetAngle, 8.5, dt);
          keepAnimating = true;
        }
      } else if (curAngle !== targetAngle) {
        studio.folioPivot.rotation.x = targetAngle;
      }

      // Smooth Maya/masarat-style Curved 3D Page-Turning Rig on ANY active book (flipDuration = 0.5s!)
      if (pageFlipRef.current.active) {
        const flipTarget = pageFlipRef.current.target;
        if (isSoftwareGl) {
          pageFlipRef.current.active = false;
          studio.finishTargetBookPageTurn(flipTarget);
          renderNeeded = true;
        } else {
          pageFlipRef.current.progress = Math.min(1, pageFlipRef.current.progress + dt * 2.0);
          const p = pageFlipRef.current.progress;
          const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          const theta = pageFlipRef.current.direction === 1 ? ease * Math.PI : (1 - ease) * Math.PI;
          const bend = Math.sin(p * Math.PI) * 0.58 * pageFlipRef.current.direction;
          if (p >= 1) {
            pageFlipRef.current.active = false;
            studio.finishTargetBookPageTurn(flipTarget);
            renderNeeded = true;
          } else {
            studio.setTargetBookPageTurn(flipTarget, theta, bend, true);
            keepAnimating = true;
          }
        }
      }

      // Smoothly animate articulated brown binder 2-stage fold, soft-wrap journal covers, and open-desk glides
      const studioMoving = studio.stepAnimations(dt, isSoftwareGl);
      if (studioMoving) {
        keepAnimating = true;
      }

      // Smooth inertia damping for split-axis horizontal pan + vertical pitch camera drag
      if (cameraGoalRef.current.active || isBoard2DRef.current || bookEdit?.flat || !controls.enabled) {
        camVelX = 0;
        camVelPhi = 0;
      } else if (!isSoftwareGl && !isCameraDragging && (Math.abs(camVelX) > 1e-5 || Math.abs(camVelPhi) > 1e-5)) {
        const decay = Math.exp(-dt * 11.5);
        applySplitCameraDelta(camVelX * dt * 60, camVelPhi * dt * 60);
        camVelX *= decay;
        camVelPhi *= decay;
        if (Math.abs(camVelX) <= 1e-5) camVelX = 0;
        if (Math.abs(camVelPhi) <= 1e-5) camVelPhi = 0;
        keepAnimating = true;
      }

      const controlsMoved = controls.update();
      if (controlsMoved && !isSoftwareGl) {
        keepAnimating = true;
      }
      // زاويتا Y (الالتفات الأفقي) وZ (الميل) مقفلتان دائماً على الصفر: النظر للأمام دائماً
      cameraRoll = 0;
      if (!isBoard2DRef.current && !bookEdit?.flat) {
        const dz = controls.target.z - camera.position.z;
        if (Math.abs(controls.target.x - camera.position.x) > 1e-6 || dz > 0) {
          controls.target.x = camera.position.x;
          if (dz > 0) controls.target.z = camera.position.z - dz;
          camera.lookAt(controls.target);
        }
      }

      if (bookEdit) {
        syncFlatMaps();
        if (bookEdit.flat && !cameraGoalRef.current.active) {
          const d = camera.position.distanceTo(controls.target);
          if (bookEdit.settledDist === 0) {
            bookEdit.settledDist = d;
          } else if (d > bookEdit.settledDist * 1.03) {
            // تصغير واحد: الورق يرجع ثلاثي الأبعاد والبعد يبقى كما هو
            setBookFlat(false);
            controls.enableRotate = true;
            controls.enablePan = true;
            keepAnimating = true;
          }
        }
      }

      // Project the exact wall-mounted board surface rect to screen pixels when in 2D Editing Mood
      if (isBoard2DRef.current) {
        emitBoard2DScreenRect();
      }

      // Update Geometry LODs, Uncapped Close-Up Quality Boost & 2x/4K Texel Density Matching!
      studio.updateLODs(camera);
      if (now - lastTexelCheck > 220) {
        lastTexelCheck = now;
        const camDist = camera.position.distanceTo(controls.target);
        const wantUncapped =
          !isSoftwareGl &&
          currentQualityPreset === 'high' &&
          (camDist <= 3.15 || camera.fov <= 24 || isBoard2DRef.current);
        if (wantUncapped !== closeUpUncappedActive) {
          applyRenderQuality(currentQualityPreset, wantUncapped);
          renderNeeded = true;
        }
        const upgraded = studio.syncTexelDensity(
          camera,
          viewportW,
          viewportH,
          isIPadOrMobile,
          wantUncapped
        );
        if (upgraded) renderNeeded = true;
      }

      // Subtle floating dust motes drift inside warm sunbeam (active during motion/camera frames)
      studio.updateDust(now * 0.001);

      emitCamera(!keepAnimating && !isCameraDragging);

      if (keepAnimating || isCameraDragging) {
        if (motionLiteTimer) {
          clearTimeout(motionLiteTimer);
          motionLiteTimer = 0;
        }
        enterMotionLite();
      } else if (motionLite && !motionLiteTimer) {
        motionLiteTimer = window.setTimeout(() => {
          motionLiteTimer = 0;
          if (!isGlAlive() || !motionLite) return;
          applyRenderQuality(currentQualityPreset, closeUpUncappedActive);
          triggerRender();
        }, 180);
      }

      if (renderNeeded || keepAnimating) {
        renderNeeded = false;
        if (!isGlAlive()) return;
        try {
          // وضع 2D كأنه مسح ضوئي: رسم مباشر بدون تدرّج سينمائي ولا توهّج حتى تظهر الخامات كما هي
          if (composer && activeUseComposer && !board2DScan) {
            composer.render();
          } else {
            renderer.render(scene, camera);
          }
        } catch {
          // If post-processing hits a GPU limit/context issue, degrade cleanly to direct rendering
          activeUseComposer = false;
          if (isGlAlive()) {
            try {
              renderer.render(scene, camera);
            } catch {
              contextLost = true;
              return;
            }
          }
        }
        afterDraw().then(() => {
          if (isGlAlive() && (keepAnimating || renderNeeded) && !rafId) {
            rafId = requestAnimationFrame(tick);
          }
        });
      }
    };

    const lastBoard2DRect = { left: -1, top: -1, width: -1, height: -1 };
    const emitBoard2DScreenRect = () => {
      if (!isBoard2DRef.current || !onBoard2DRectChangeRef.current) return;
      camera.updateMatrixWorld(true);
      const corners = studio.getBoard2DSurfaceCorners();
      const tl = corners.topLeft.clone().project(camera);
      const br = corners.bottomRight.clone().project(camera);
      const left = (tl.x * 0.5 + 0.5) * viewportW;
      const top = (-tl.y * 0.5 + 0.5) * viewportH;
      const right = (br.x * 0.5 + 0.5) * viewportW;
      const bottom = (-br.y * 0.5 + 0.5) * viewportH;
      const w = Math.max(40, right - left);
      const h = Math.max(40, bottom - top);
      if (
        Math.abs(left - lastBoard2DRect.left) > 0.4 ||
        Math.abs(top - lastBoard2DRect.top) > 0.4 ||
        Math.abs(w - lastBoard2DRect.width) > 0.4 ||
        Math.abs(h - lastBoard2DRect.height) > 0.4
      ) {
        lastBoard2DRect.left = left;
        lastBoard2DRect.top = top;
        lastBoard2DRect.width = w;
        lastBoard2DRect.height = h;
        onBoard2DRectChangeRef.current({
          left,
          top,
          width: w,
          height: h,
          surfaceW: corners.width,
          surfaceH: corners.height,
          boardW: corners.boardW,
          boardH: corners.boardH,
        });
      }
    };

    const computeExactBoard2DCamera = (vw: number, vh: number) => {
      const corners = studio.getBoard2DSurfaceCorners();
      const aspect = Math.max(0.4, vw / Math.max(1, vh));
      const halfTan = Math.tan(THREE.MathUtils.degToRad(BOARD_2D_FOV * 0.5));
      // سطح اللوحة يملأ الشاشة وحولها هامش ٢٠ بكسل يظهر فيه الإطار
      const usableWFrac = Math.max(0.5, (vw - BOARD_2D_MARGIN_PX * 2) / Math.max(320, vw));
      const usableHFrac = Math.max(0.5, (vh - BOARD_2D_MARGIN_PX * 2) / Math.max(320, vh));
      const distForY = corners.height / usableHFrac / (2 * halfTan);
      const distForX = corners.width / usableWFrac / (2 * halfTan * aspect);
      const camDist = Math.max(distForY, distForX);
      const cx = corners.center.x;
      return {
        pos: [cx, corners.center.y, corners.frontZ + camDist] as [number, number, number],
        target: [cx, corners.center.y, corners.frontZ] as [number, number, number],
      };
    };

    board2DLockApiRef.current = (active: boolean) => {
      board2DScan = active;
      controls.enableRotate = !active;
      controls.enableZoom = !active;
      controls.enablePan = !active;
      studio.setBoard2DEditMode(active);
      scene.fog = null;
      if (active) {
        const goal = computeExactBoard2DCamera(viewportW, viewportH);
        targetFovRef.current = BOARD_2D_FOV;
        cameraGoalRef.current = { active: true, pos: goal.pos, target: goal.target };
        lastBoard2DRect.left = -1;
      } else {
        lastBoard2DRect.left = -1;
        onBoard2DRectChangeRef.current?.(null);
      }
      requestRender();
    };

    // وضع تحرير الدفتر: منظور علوي بعدسة ضيقة يملأ الشاشة، والصفحتان صور مسطحة 2D.
    // تصغير واحد (عجلة/قرصة) يرجع الورق ثلاثي الأبعاد ويحافظ على البعد.
    let bookEdit: {
      bookId: string;
      flat: boolean;
      settledDist: number;
      prevFov: number;
      prevFog: THREE.Fog | THREE.FogExp2 | null;
      swaps: { mesh: THREE.Mesh; orig: THREE.Material; basic: THREE.MeshBasicMaterial }[];
    } | null = null;

    const setBookFlat = (on: boolean) => {
      if (!bookEdit) return;
      if (on && bookEdit.swaps.length === 0) {
        const h = studio.getJournalHandle(bookEdit.bookId);
        if (!h) return;
        for (const mesh of [h.rightSpreadMesh, h.leftSpreadMesh]) {
          const orig = mesh.material as THREE.MeshStandardMaterial;
          const basic = new THREE.MeshBasicMaterial({ map: orig.map, toneMapped: false, alphaTest: orig.alphaTest });
          mesh.material = basic;
          bookEdit.swaps.push({ mesh, orig, basic });
        }
      } else if (!on) {
        for (const sw of bookEdit.swaps) {
          sw.mesh.material = sw.orig;
          sw.basic.dispose();
        }
        bookEdit.swaps = [];
      }
      bookEdit.flat = on;
    };

    // الخامة الأصلية تتبدل عند تقليب الورق؛ ننقل صورتها للنسخة المسطحة
    const syncFlatMaps = () => {
      if (!bookEdit) return;
      for (const sw of bookEdit.swaps) {
        const m = (sw.orig as THREE.MeshStandardMaterial).map;
        if (sw.basic.map !== m) {
          sw.basic.map = m;
          sw.basic.needsUpdate = true;
        }
      }
    };

    const exitBookEdit = () => {
      if (!bookEdit) return;
      setBookFlat(false);
      targetFovRef.current = bookEdit.prevFov;
      scene.fog = bookEdit.prevFog;
      bookEdit = null;
      controls.minPolarAngle = 0.05;
      controls.enableRotate = true;
      controls.enablePan = true;
      requestRender();
    };
    exitBookEditRef.current = exitBookEdit;

    const enterBookEdit = (bookId: string) => {
      const h = studio.getJournalHandle(bookId);
      if (!h) return;
      if (bookEdit && bookEdit.bookId !== bookId) exitBookEdit();
      if (!bookEdit) {
        bookEdit = {
          bookId,
          flat: false,
          settledDist: 0,
          prevFov: targetFovRef.current,
          prevFog: scene.fog as THREE.Fog | THREE.FogExp2 | null,
          swaps: [],
        };
      }
      studio.setJournalOpen(bookId, true);
      // الصفحتان مفتوحتان: من -w إلى +w عرضًا ومن -d/2 إلى +d/2 عمقًا
      h.group.updateWorldMatrix(true, false);
      const box = new THREE.Box3();
      const p = new THREE.Vector3();
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          box.expandByPoint(p.set(sx * h.width, 0, sz * h.depth * 0.5).applyMatrix4(h.group.matrixWorld));
        }
      }
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const vw = Math.max(320, viewportW);
      const vh = Math.max(320, viewportH);
      const halfTan = Math.tan(THREE.MathUtils.degToRad(BOARD_2D_FOV * 0.5));
      const fill = 0.96;
      const dist = Math.max(
        (Math.max(0.1, size.z) / fill) / (2 * halfTan),
        (Math.max(0.1, size.x) / fill) / (2 * halfTan * (vw / vh))
      );
      targetFovRef.current = BOARD_2D_FOV;
      scene.fog = null;
      // منظور عمودي تمام على الصفحتين (الحد الأدنى للميل يُرجع عند الخروج)
      controls.minPolarAngle = 0;
      controls.enableRotate = false;
      controls.enablePan = false;
      camVelX = 0;
      camVelPhi = 0;
      bookEdit.settledDist = 0;
      cameraGoalRef.current = {
        active: true,
        pos: [center.x, center.y + dist, center.z + dist * 0.0005],
        target: [center.x, center.y, center.z],
      };
      setBookFlat(true);
      requestRender();
    };

    const requestRender = () => {
      if (!isGlAlive()) return;
      renderNeeded = true;
      if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    triggerRender = requestRender;
    requestRenderRef.current = requestRender;
    requestAnimationFrame(() => requestAnimationFrame(endSceneBuild));

    const handleControlsStart = () => {
      cameraGoalRef.current.active = false;
      requestRender();
    };
    const _panDelta = new THREE.Vector3();
    const handleControlsChange = () => {
      // Keep horizontal/vertical panning comfortably inside the architectural studio frame
      const clampedX = THREE.MathUtils.clamp(controls.target.x, -5.2, 4.6);
      const clampedY = THREE.MathUtils.clamp(controls.target.y, -0.15, 3.6);
      const clampedZ = THREE.MathUtils.clamp(controls.target.z, -2.4, 3.4);
      if (
        clampedX !== controls.target.x ||
        clampedY !== controls.target.y ||
        clampedZ !== controls.target.z
      ) {
        _panDelta.set(
          clampedX - controls.target.x,
          clampedY - controls.target.y,
          clampedZ - controls.target.z
        );
        controls.target.add(_panDelta);
        camera.position.add(_panDelta);
      }
      requestRender();
    };
    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('change', handleControlsChange);

    let downX = 0;
    let downY = 0;
    let lastHoverCheck = 0;
    let lastHoveredKey = '';
    // ضغطة مطوّلة على وسط الدفتر: تحريكه وإظهار سلة الكتب
    let longPressTimer = 0;
    let longPressFired = false;
    const LONG_PRESS_MS = 450;
    const cancelLongPress = () => {
      if (longPressTimer) {
        clearTimeout(longPressTimer);
        longPressTimer = 0;
      }
    };
    let pendingDragTarget: 'binder' | string | null = null;
    let pendingShelfBookId: string | null = null;
    let isDraggingBook = false;
    let dragHoveringBinder = false;
    let pendingEphemeraId: string | null = null;
    let isDraggingEphemera = false;
    let lastEphemeraDragHit: EphemeraSurfaceHit | null = null;
    let lastEphemeraUpdateMs = 0;

    const pickInteractiveHit = (
      clientX: number,
      clientY: number
    ): { meta: InteractiveMeta; point: THREE.Vector3 } | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const hits = _raycaster.intersectObjects(studio.interactables, true);
      for (const hit of hits) {
        const meta = hit.object.userData?.interactive as InteractiveMeta | undefined;
        if (meta) return { meta, point: hit.point };
      }
      return null;
    };

    const projectPointerToDesk = (clientX: number, clientY: number): THREE.Vector3 | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      return _raycaster.ray.intersectPlane(_dragPlane, _dragHit);
    };

    const pickEphemeraSurfaceAtClient = (
      clientX: number,
      clientY: number,
      magneticSnap: boolean,
      ignoreId?: string
    ): EphemeraSurfaceHit | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      return studio.pickEphemeraSurface(_raycaster, magneticSnap, ignoreId);
    };

    if (canvasBridgeRef) {
      canvasBridgeRef.current = {
        projectClientToDesk: (clientX: number, clientY: number) => {
          const hit = projectPointerToDesk(clientX, clientY);
          return hit ? { x: hit.x, z: hit.z } : null;
        },
        isOverWallShelves: (clientX: number, clientY: number) => {
          const rect = renderer.domElement.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return false;
          _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
          _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
          _raycaster.setFromCamera(_ndc, camera);
          return _raycaster.intersectObjects(studio.interactables, true).some((h) => {
            const t = (h.object.userData?.interactive as InteractiveMeta | undefined)?.type;
            return t === 'wall_shelves' || t === 'shelf_book';
          });
        },
        setPendingBookDropPos: (bookId: string, worldX: number, worldZ: number) => {
          studio.setPendingBookDropPos(bookId, worldX, worldZ);
        },
        pickEphemeraDropAtClient: (
          clientX: number,
          clientY: number,
          magneticSnap: boolean
        ) => pickEphemeraSurfaceAtClient(clientX, clientY, magneticSnap),
        setMagneticPreviewAtClient: (
          clientX: number,
          clientY: number,
          magneticSnap: boolean
        ) => {
          const surfHit = pickEphemeraSurfaceAtClient(clientX, clientY, magneticSnap);
          studio.setMagneticPreview(surfHit);
          requestRender();
          return surfHit;
        },
        clearMagneticPreview: () => {
          studio.setMagneticPreview(null);
          requestRender();
        },
        getCurrentBinderSheet: () => studio.getCurrentBinderSheet(),
        getBookCurrentSheet: (bookId: string) => studio.getBookCurrentSheet(bookId),
        zoomBy: (factor: number) => {
          if (isBoard2DRef.current) return;
          const fromPos = cameraGoalRef.current.active
            ? new THREE.Vector3(...cameraGoalRef.current.pos)
            : camera.position.clone();
          const fromTgt = cameraGoalRef.current.active
            ? new THREE.Vector3(...cameraGoalRef.current.target)
            : controls.target.clone();
          const offset = fromPos.sub(fromTgt);
          const curDist = Math.max(0.05, offset.length());
          const nextDist = THREE.MathUtils.clamp(curDist * factor, controls.minDistance, 16.5);
          offset.setLength(nextDist);
          const nextPos = fromTgt.clone().add(offset);
          cameraGoalRef.current = {
            active: true,
            pos: [nextPos.x, nextPos.y, nextPos.z],
            target: [fromTgt.x, fromTgt.y, fromTgt.z],
          };
          requestRender();
        },
        // تحرير بيانات الكاميرا مباشرة من المربعات
        setCameraReadout: (patch: Partial<CameraReadout>) => {
          if (isBoard2DRef.current) return;
          cameraGoalRef.current.active = false;
          camVelX = 0;
          camVelPhi = 0;
          const cur = readCamera();
          const dist = Math.max(controls.minDistance, patch.dist ?? cur.dist);
          const pos = patch.pos ?? cur.pos;
          const rot = patch.rot ?? cur.rot;
          const rad = THREE.MathUtils.degToRad;
          // حدود الميل الرأسي نفسها التي تسمح بها الكاميرا
          const minPitch = -Math.PI / 2 + controls.minPolarAngle;
          const maxPitch = controls.maxPolarAngle - Math.PI / 2;
          const pitch = THREE.MathUtils.clamp(rad(rot[0]), minPitch + 1e-4, maxPitch - 1e-4);
          const yaw = 0;
          const dir = new THREE.Vector3(
            -Math.sin(yaw) * Math.cos(pitch),
            Math.sin(pitch),
            -Math.cos(yaw) * Math.cos(pitch)
          );
          if (patch.dist !== undefined && patch.pos === undefined) {
            // تغيير مدى القرب: الهدف ثابت والكاميرا تقترب أو تبتعد
            camera.position.copy(controls.target).addScaledVector(dir, -dist);
          } else {
            camera.position.set(pos[0], pos[1], pos[2]);
            controls.target.copy(camera.position).addScaledVector(dir, dist);
          }
          cameraRoll = 0;
          camera.lookAt(controls.target);
          requestRender();
        },
        captureStation: () => ({
          pos: [camera.position.x, camera.position.y, camera.position.z] as [number, number, number],
          target: [controls.target.x, controls.target.y, controls.target.z] as [number, number, number],
          roll: cameraRoll,
          fov: camera.fov,
        }),
        goToStation: (st: CameraStation) => {
          exitBookEdit();
          camVelX = 0;
          camVelPhi = 0;
          cameraRoll = 0;
          targetFovRef.current = st.fov;
          cameraGoalRef.current = { active: true, pos: [...st.pos], target: [...st.target] };
          requestRender();
        },
      };
    }

    // الاقتراب من الرف أثناء سحب كتاب: يصغر الكتاب ليدخل الرف، ويعود حجمه إن ابتعد
    let shrinkGroup: THREE.Object3D | null = null;
    let shrinkOrig: THREE.Vector3 | null = null;
    let shrinkK = 1;
    const pointerOverShelves = (clientX: number, clientY: number): boolean => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      return _raycaster.intersectObjects(studio.interactables, true).some((h) => {
        const t = (h.object.userData?.interactive as InteractiveMeta | undefined)?.type;
        return t === 'wall_shelves' || t === 'shelf_book';
      });
    };
    const updateDragShrink = (bookId: string, clientX: number, clientY: number) => {
      const h = studio.getJournalHandle(bookId);
      if (!h) return;
      if (shrinkGroup !== h.group) {
        shrinkGroup = h.group;
        shrinkOrig = h.group.scale.clone();
        shrinkK = 1;
      }
      const goal = pointerOverShelves(clientX, clientY) ? 0.4 : 1;
      shrinkK += (goal - shrinkK) * 0.4;
      h.group.scale.copy(shrinkOrig!).multiplyScalar(shrinkK);
    };
    const restoreDragShrink = () => {
      if (shrinkGroup && shrinkOrig) shrinkGroup.scale.copy(shrinkOrig);
      shrinkGroup = null;
      shrinkOrig = null;
      shrinkK = 1;
    };

    const onWindowDragMove = (e: PointerEvent) => {
      if (isDraggingEphemera && pendingEphemeraId) {
        const surfHit = pickEphemeraSurfaceAtClient(
          e.clientX,
          e.clientY,
          magneticSnapRef.current,
          pendingEphemeraId
        );
        lastEphemeraDragHit = surfHit;
        studio.setMagneticPreview(surfHit);
        onDeskBookDragRef.current?.({
          active: true,
          bookId: null,
          ephemeraId: pendingEphemeraId,
          clientX: e.clientX,
          clientY: e.clientY,
        });
        if (surfHit) {
          const nowMs = performance.now();
          if (nowMs - lastEphemeraUpdateMs > 28) {
            lastEphemeraUpdateMs = nowMs;
            onUpdateEphemeraRef.current?.(pendingEphemeraId, {
              hostType: surfHit.hostType,
              hostBookId: surfHit.hostBookId,
              pageSide: surfHit.pageSide,
              sheetNumber: surfHit.sheetNumber,
              u: surfHit.u,
              v: surfHit.v,
              ...(typeof surfHit.snappedRotation === 'number'
                ? { rotation: surfHit.snappedRotation }
                : {}),
            });
          }
        }
        requestRender();
        return;
      }

      if (!isDraggingBook) return;
      const pt = projectPointerToDesk(e.clientX, e.clientY);
      if (pt) {
        dragHoveringBinder = studio.updateDragPosition(pt.x, pt.z);
        requestRender();
      }
      if (pendingDragTarget && pendingDragTarget !== 'binder') {
        updateDragShrink(pendingDragTarget, e.clientX, e.clientY);
        onDeskBookDragRef.current?.({
          active: true,
          bookId: pendingDragTarget,
          clientX: e.clientX,
          clientY: e.clientY,
        });
      }
    };

    const finishDrag = (clientX?: number, clientY?: number) => {
      window.removeEventListener('pointermove', onWindowCamDragMove);
      window.removeEventListener('pointerup', onWindowCamDragEnd);
      window.removeEventListener('pointercancel', onWindowCamDragEnd);
      window.removeEventListener('pointermove', onWindowDragMove);
      window.removeEventListener('pointerup', onWindowDragUp);
      window.removeEventListener('pointercancel', onWindowDragCancel);

      if (isDraggingEphemera && pendingEphemeraId) {
        const binned =
          typeof clientX === 'number' &&
          typeof clientY === 'number' &&
          !!onEphemeraDropBinRef.current?.(pendingEphemeraId, clientX, clientY);
        onDeskBookDragRef.current?.({ active: false, bookId: null, clientX: 0, clientY: 0 });
        if (lastEphemeraDragHit && !binned) {
          onUpdateEphemeraRef.current?.(pendingEphemeraId, {
            hostType: lastEphemeraDragHit.hostType,
            hostBookId: lastEphemeraDragHit.hostBookId,
            pageSide: lastEphemeraDragHit.pageSide,
            sheetNumber: lastEphemeraDragHit.sheetNumber,
            boardPage: lastEphemeraDragHit.boardPage,
            u: lastEphemeraDragHit.u,
            v: lastEphemeraDragHit.v,
            ...(typeof lastEphemeraDragHit.snappedRotation === 'number'
              ? { rotation: lastEphemeraDragHit.snappedRotation }
              : {}),
          });
        }
        studio.setEphemeraDragLift(pendingEphemeraId, false);
        studio.setMagneticPreview(null);
        isDraggingEphemera = false;
        pendingEphemeraId = null;
        lastEphemeraDragHit = null;
        controls.enabled = true;
        renderer.domElement.style.cursor = 'grab';
        requestRender();
        return true;
      }

      if (!isDraggingBook) {
        pendingDragTarget = null;
        pendingEphemeraId = null;
        return false;
      }

      const draggedId = pendingDragTarget;
      let returnedToLibrary = false;
      if (
        draggedId &&
        draggedId !== 'binder' &&
        typeof clientX === 'number' &&
        typeof clientY === 'number' &&
        onDeskBookDropReturnRef.current
      ) {
        returnedToLibrary = onDeskBookDropReturnRef.current(draggedId, clientX, clientY);
      }

      restoreDragShrink();
      const res = studio.endDragBook(dragHoveringBinder, returnedToLibrary);
      isDraggingBook = false;
      pendingDragTarget = null;
      dragHoveringBinder = false;
      controls.enabled = true;
      renderer.domElement.style.cursor = 'grab';
      onDeskBookDragRef.current?.({ active: false, bookId: null, clientX: 0, clientY: 0 });
      onStationChangeRef.current?.(res.stationBookId);
      requestRender();
      return true;
    };

    const onWindowDragUp = (e: PointerEvent) => {
      finishDrag(e.clientX, e.clientY);
    };

    const onWindowDragCancel = () => {
      finishDrag();
    };

    const finishCameraDrag = () => {
      window.removeEventListener('pointermove', onWindowCamDragMove);
      window.removeEventListener('pointerup', onWindowCamDragEnd);
      window.removeEventListener('pointercancel', onWindowCamDragEnd);
      camDragArmed = false;
      camDragPointerId = null;
      if (isCameraDragging) {
        isCameraDragging = false;
        renderer.domElement.style.cursor = 'grab';
        requestRender();
      }
    };

    const onWindowCamDragMove = (e: PointerEvent) => {
      if (camDragPointerId !== null && e.pointerId !== camDragPointerId) return;
      if (
        isBoard2DRef.current ||
        bookEdit?.flat ||
        !controls.enabled ||
        isDraggingBook ||
        isDraggingEphemera ||
        activePointers.size > 1
      ) {
        camVelX = 0;
        camVelPhi = 0;
        finishCameraDrag();
        return;
      }
      if (!isCameraDragging) {
        const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (longPressTimer && moved > 6) cancelLongPress();
        if (moved <= 4 || longPressTimer) return;
        isCameraDragging = true;
        cameraGoalRef.current.active = false;
        camDragLastX = e.clientX;
        camDragLastY = e.clientY;
        renderer.domElement.style.cursor = 'grabbing';
      }

      const dx = e.clientX - camDragLastX;
      const dy = e.clientY - camDragLastY;
      camDragLastX = e.clientX;
      camDragLastY = e.clientY;

      // محور رأس الإنسان: السحب لليمين يلتفت يمينًا، والسحب للأعلى يرفع النظر للأعلى
      const radPerPx = THREE.MathUtils.degToRad(camera.fov) / Math.max(300, viewportH);
      const deltaYaw = 0; // الالتفات الأفقي مقفل على الصفر
      void dx;
      const deltaPhi = -dy * radPerPx;

      applySplitCameraDelta(deltaYaw, deltaPhi);
      if (!isSoftwareGl) {
        camVelX = deltaYaw * 0.28;
        camVelPhi = deltaPhi * 0.28;
      }
      requestRender();
    };

    const onWindowCamDragEnd = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (camDragPointerId === null || e.pointerId === camDragPointerId) {
        finishCameraDrag();
      }
    };

    const startBookDrag = (target: string, clientX: number, clientY: number) => {
      finishCameraDrag();
      pendingDragTarget = target;
      isDraggingBook = true;
      controls.enabled = false;
      studio.beginDragBook(target);
      renderer.domElement.style.cursor = 'grabbing';
      window.addEventListener('pointermove', onWindowDragMove);
      window.addEventListener('pointerup', onWindowDragUp);
      window.addEventListener('pointercancel', onWindowDragCancel);
      if (target !== 'binder') {
        onDeskBookDragRef.current?.({ active: true, bookId: target, clientX, clientY });
      }
      requestRender();
    };

    // النقرة: العنصر يأتي إلى مركز رؤية المستخدم (النقطة على الطاولة تحت منتصف الشاشة)
    const DOUBLE_TAP_MS = 280;
    let pendingTap: { key: string; t: number; run: () => void; timer: number } | null = null;
    let bringAnim = 0;
    const viewCenterOnDesk = (): THREE.Vector3 | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      const hit = projectPointerToDesk(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return hit ? hit.clone() : null;
    };
    const bringBookToViewCenter = (target: string) => {
      const dest = viewCenterOnDesk();
      if (!dest || isDraggingBook || isDraggingEphemera) return;
      const obj = studio.beginDragBook(target);
      if (!obj) return;
      const fromX = obj.position.x;
      const fromZ = obj.position.z;
      const t0 = performance.now();
      const dur = 420;
      if (bringAnim) cancelAnimationFrame(bringAnim);
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / dur);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        studio.updateDragPosition(fromX + (dest.x - fromX) * e, fromZ + (dest.z - fromZ) * e);
        requestRender();
        if (k < 1) {
          bringAnim = requestAnimationFrame(step);
        } else {
          bringAnim = 0;
          const res = studio.endDragBook(false, false);
          onStationChangeRef.current?.(res.stationBookId);
          requestRender();
        }
      };
      bringAnim = requestAnimationFrame(step);
    };
    const bringEphemeraToViewCenter = (id: string) => {
      const item = ephemeraItemsRef.current.find((it) => it.id === id);
      if (!item || item.locked || item.hostType !== 'desk') return;
      const dest = viewCenterOnDesk();
      if (!dest) return;
      onUpdateEphemeraRef.current?.(id, { u: dest.x, v: dest.z });
    };

    const startEphemeraDrag = (id: string, clientX: number, clientY: number) => {
      finishCameraDrag();
      pendingEphemeraId = id;
      isDraggingEphemera = true;
      controls.enabled = false;
      studio.setEphemeraDragLift(id, true);
      onSelectEphemeraRef.current?.(id);
      renderer.domElement.style.cursor = 'grabbing';
      window.addEventListener('pointermove', onWindowDragMove);
      window.addEventListener('pointerup', onWindowDragUp);
      window.addEventListener('pointercancel', onWindowDragCancel);
      onDeskBookDragRef.current?.({ active: true, bookId: null, ephemeraId: id, clientX, clientY });
      requestRender();
    };

    const onPointerDown = (e: PointerEvent) => {
      activePointers.add(e.pointerId);
      if (activePointers.size > 1) {
        cancelLongPress();
        // Multi-touch pinch zoom: hand off cleanly to OrbitControls TWO-finger gesture
        camVelX = 0;
        camVelPhi = 0;
        finishCameraDrag();
        return;
      }

      downX = e.clientX;
      downY = e.clientY;
      pendingDragTarget = null;
      pendingShelfBookId = null;
      pendingEphemeraId = null;
      isDraggingBook = false;
      isDraggingEphemera = false;
      lastEphemeraDragHit = null;
      dragHoveringBinder = false;
      camVelX = 0;
      camVelPhi = 0;
      cancelLongPress();
      longPressFired = false;

      if (e.button !== 0 && e.pointerType === 'mouse') return;

      // العنصر تحت الإصبع (إن وُجد): الكاميرا لا تتحرك إلا من المساحات الفارغة
      const downHit = pickInteractiveHit(e.clientX, e.clientY);
      if (downHit?.meta.type === 'shelf_book' && downHit.meta.bookId && !isBoard2DRef.current) {
        pendingShelfBookId = downHit.meta.bookId;
      }

      // قانون عام: الضغط المطوّل على أي عنصر يسمح بتحريكه، والكتب والعناصر تُرمى في سلة المشهد
      if (!isEditModeRef.current && !isBoard2DRef.current) {
        const lpHit = downHit;
        let lpAction: (() => void) | null = null;
        const lpX = e.clientX;
        const lpY = e.clientY;
        if (lpHit?.meta.type === 'ephemera' && lpHit.meta.ephemeraId) {
          const lpId = lpHit.meta.ephemeraId;
          const found = ephemeraItemsRef.current.find((it) => it.id === lpId);
          if (!found?.locked) lpAction = () => startEphemeraDrag(lpId, lpX, lpY);
        } else if (
          lpHit?.meta.type === 'book' &&
          lpHit.meta.bookId &&
          studio.classifyClickZone(lpHit.meta, lpHit.point) === 'center'
        ) {
          const lpBook = lpHit.meta.bookId;
          lpAction = () => startBookDrag(lpBook, lpX, lpY);
        } else if (
          lpHit?.meta.type === 'notebook' &&
          studio.classifyClickZone(lpHit.meta, lpHit.point) === 'center'
        ) {
          lpAction = () => startBookDrag('binder', lpX, lpY);
        }
        if (lpAction) {
          const run = lpAction;
          longPressTimer = window.setTimeout(() => {
            longPressTimer = 0;
            if (!isGlAlive() || isCameraDragging || activePointers.size !== 1) return;
            longPressFired = true;
            exitBookEdit();
            run();
          }, LONG_PRESS_MS);
        }
      }

      // 3D book & ephemera rearrangement dragging is unlocked in Edit Quality («دقة التعديل»),
      // while High Quality («دقة عالية») pins the layout to prevent accidental moves during usage.
      if (isEditModeRef.current) {
        const hit = downHit;
        if (hit) {
          if (hit.meta.type === 'ephemera' && hit.meta.ephemeraId) {
            const found = ephemeraItemsRef.current.find((it) => it.id === hit.meta.ephemeraId);
            if (!found?.locked) {
              pendingEphemeraId = hit.meta.ephemeraId;
            }
          } else if (hit.meta.type === 'book' && hit.meta.bookId) {
            pendingDragTarget = hit.meta.bookId;
          } else if (hit.meta.type === 'notebook') {
            pendingDragTarget = 'binder';
          }
        }
      }

      // If not dragging a 3D item and not locked in 2D Board mode, arm split-axis camera drag
      if (!downHit && !pendingEphemeraId && !pendingDragTarget && !isBoard2DRef.current && controls.enabled) {
        camDragArmed = true;
        camDragPointerId = e.pointerId;
        camDragLastX = e.clientX;
        camDragLastY = e.clientY;
        window.addEventListener('pointermove', onWindowCamDragMove);
        window.addEventListener('pointerup', onWindowCamDragEnd);
        window.addEventListener('pointercancel', onWindowCamDragEnd);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      // كتاب على الرف: السحب يبدأ مباشرة ويكمله App حتى الطاولة
      if (pendingShelfBookId && (e.buttons & 1) !== 0) {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) {
          const shelfId = pendingShelfBookId;
          pendingShelfBookId = null;
          onShelfBookDragStartRef.current?.(shelfId, downX, downY);
        }
        return;
      }
      // Active or pending 3D Ephemera drag across corkboard, book covers, open pages & desk!
      if (pendingEphemeraId && (e.buttons & 1) !== 0) {
        const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (!isDraggingEphemera && moved > 6) {
          finishCameraDrag();
          isDraggingEphemera = true;
          controls.enabled = false;
          studio.setEphemeraDragLift(pendingEphemeraId, true);
          onSelectEphemeraRef.current?.(pendingEphemeraId);
          renderer.domElement.style.cursor = 'grabbing';
          window.addEventListener('pointermove', onWindowDragMove);
          window.addEventListener('pointerup', onWindowDragUp);
          window.addEventListener('pointercancel', onWindowDragCancel);
          requestRender();
        }
        if (isDraggingEphemera) return;
      }

      // Active or pending 3D book drag across the open desk (and seamlessly over DOM overlays!)
      if (pendingDragTarget && (e.buttons & 1) !== 0) {
        const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (!isDraggingBook && moved > 8) {
          startBookDrag(pendingDragTarget, e.clientX, e.clientY);
        }
        if (isDraggingBook) {
          return;
        }
      }

      if (camDragArmed || isCameraDragging) return;

      const now = performance.now();
      if (now - lastHoverCheck < 55) return;
      lastHoverCheck = now;
      if (e.buttons !== 0) return;

      const hit = pickInteractiveHit(e.clientX, e.clientY);
      if (hit && hit.meta.type === 'ephemera' && hit.meta.ephemeraId) {
        // Tactile paper-corner physics flutter when brushing across a photo/note edge!
        studio.triggerEphemeraCornerFlutter(hit.meta.ephemeraId, hit.point);
        requestRender();
      }
      const zone = hit ? studio.classifyClickZone(hit.meta, hit.point) : 'center';
      const key = hit
        ? `${hit.meta.type}:${hit.meta.bookId || hit.meta.ephemeraId || ''}:${zone}`
        : '';
      if (key !== lastHoveredKey) {
        lastHoveredKey = key;
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
        if (hit && (hit.meta.type === 'book' || hit.meta.type === 'notebook')) {
          const isJournal = hit.meta.type === 'book';
          const hint = isEditModeRef.current
            ? 'دقة التعديل · اسحب الدفتر لترتيبه على الطاولة أو رميه في سلة الكتب'
            : zone === 'center'
              ? isJournal
                ? 'الوسط: تقريب الكاميرا · اضغط مطوّلًا لتحريك الدفتر'
                : 'الوسط: تقريب الكاميرا للاستخدام والقراءة'
              : zone === 'top_left_corner'
                ? 'الزاوية العلوية اليسرى: وضع التحرير'
                : zone === 'right_edge'
                  ? isJournal
                    ? 'الزاوية السفلية اليمنى: فتح الدفتر / تقليب الورقة التالية'
                    : 'الطرف الأيمن: فتح الدفتر / تقليب الورقة التالية'
                  : 'الطرف الأيسر: الورقة السابقة / إغلاق الدفتر';
          onHoverRef.current({ ...hit.meta, label: hint });
        } else {
          onHoverRef.current(hit ? hit.meta : null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      cancelLongPress();
      if (longPressFired && !isDraggingBook && !isDraggingEphemera) {
        longPressFired = false;
        return;
      }
      if (isCameraDragging) {
        finishCameraDrag();
        return;
      }
      if (camDragArmed) {
        finishCameraDrag();
      }
      if (isDraggingEphemera || isDraggingBook) {
        finishDrag(e.clientX, e.clientY);
        return;
      }
      pendingDragTarget = null;
      pendingShelfBookId = null;
      pendingEphemeraId = null;

      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return;
      const hit = pickInteractiveHit(e.clientX, e.clientY);
      if (!hit) return;

      // نقرتان على نفس العنصر = خيار سلة المشهد؛ نقرة واحدة تُنفَّذ بعد مهلة قصيرة
      const tapKey = `${hit.meta.type}:${hit.meta.bookId || hit.meta.ephemeraId || ''}`;
      const nowMs = performance.now();
      if (pendingTap && pendingTap.key === tapKey && nowMs - pendingTap.t < DOUBLE_TAP_MS) {
        clearTimeout(pendingTap.timer);
        pendingTap = null;
        // نقرتان على عنصر تحت عنصر آخر = يصبح أمامه (دون أي حركة للكاميرا)
        if (hit.meta.type === 'ephemera' && hit.meta.ephemeraId) {
          const list = ephemeraItemsRef.current;
          const last = list.length ? list[list.length - 1].id : null;
          if (last !== hit.meta.ephemeraId) {
            onBringEphemeraToFrontRef.current?.(hit.meta.ephemeraId);
            requestRender();
            return;
          }
        }
        const binKind =
          hit.meta.type === 'book' && hit.meta.bookId
            ? ({ kind: 'book', id: hit.meta.bookId } as const)
            : hit.meta.type === 'ephemera' && hit.meta.ephemeraId
              ? ({ kind: 'ephemera', id: hit.meta.ephemeraId } as const)
              : null;
        if (binKind) onRequestSceneBinRef.current?.({ ...binKind, clientX: e.clientX, clientY: e.clientY });
        return;
      }
      if (pendingTap) {
        clearTimeout(pendingTap.timer);
        pendingTap.run();
      }
      const cx = e.clientX;
      const cy = e.clientY;
      const run = () => runTap(hit, cx, cy);
      pendingTap = {
        key: tapKey,
        t: nowMs,
        run,
        timer: window.setTimeout(() => {
          pendingTap = null;
          run();
        }, DOUBLE_TAP_MS),
      };
    };

    const runTap = (hit: { meta: InteractiveMeta; point: THREE.Vector3 }, clientX: number, clientY: number) => {
      void clientX;
      void clientY;
      // Clicking any 3D wooden board frame button drops down that board page from above!
      if (hit.meta.type === 'board_button' && typeof hit.meta.boardPage === 'number') {
        studio.setBoardPage(hit.meta.boardPage);
        onSelectBoardPageRef.current?.(hit.meta.boardPage);
        requestRender();
        return;
      }

      // Clicking any 3D ephemera piece selects it to open the Photo-Screen / Note Inspector!
      if (hit.meta.type === 'ephemera' && hit.meta.ephemeraId) {
        studio.triggerEphemeraCornerFlutter(hit.meta.ephemeraId, hit.point);
        onSelectEphemeraRef.current?.(hit.meta.ephemeraId);
        bringEphemeraToViewCenter(hit.meta.ephemeraId);
        requestRender();
        return;
      }

      const zone = studio.classifyClickZone(hit.meta, hit.point);

      if (zone === 'top_left_corner' && hit.meta.type === 'book' && hit.meta.bookId) {
        enterBookEdit(hit.meta.bookId);
        onInteractRef.current(hit.meta, zone);
        return;
      }

      // Center click on ANY element -> smooth camera zoom straight onto its live world position!
      if (zone === 'center' && (hit.meta.type === 'book' || hit.meta.type === 'notebook')) {
        exitBookEdit();
        const target = hit.meta.type === 'book' && hit.meta.bookId ? hit.meta.bookId : 'binder';
        bringBookToViewCenter(target);
        onInteractRef.current(hit.meta, 'center');
        return;
      }

      if (zone === 'center') {
        exitBookEdit();
        const focus = studio.getElementCameraFocus(hit.meta);
        if (focus) {
          cameraGoalRef.current = { active: true, pos: focus.pos, target: focus.target };
          requestRender();
        }
        onInteractRef.current(hit.meta, 'center');
        return;
      }

      // Edge click on ANY book (soft-wrap leather journal OR brown binder) -> Open / Flip sequentially until book finishes!
      if (hit.meta.type === 'book' && hit.meta.bookId) {
        if (pageFlipRef.current.active) {
          studio.finishTargetBookPageTurn(pageFlipRef.current.target);
          pageFlipRef.current.active = false;
        }
        if (zone !== 'right_edge' && zone !== 'left_edge') return;
        const res = studio.handleBookEdgeAction(hit.meta.bookId, zone);
        if (res) {
          if (res.action === 'flipped') {
            pageFlipRef.current = {
              active: true,
              progress: 0,
              direction: res.direction,
              target: hit.meta.bookId,
            };
          }
          onSheetStatusRef.current?.({
            target: hit.meta.bookId,
            sheet: res.sheet,
            total: res.total,
            action: res.action,
          });
          requestRender();
        }
        onInteractRef.current(hit.meta, zone);
        return;
      }

      if (hit.meta.type === 'notebook') {
        if (pageFlipRef.current.active) {
          studio.finishTargetBookPageTurn(pageFlipRef.current.target);
          pageFlipRef.current.active = false;
        }
        if (zone !== 'right_edge' && zone !== 'left_edge') return;
        const res = studio.handleBookEdgeAction('binder', zone);
        if (res) {
          if (res.action === 'flipped') {
            pageFlipRef.current = {
              active: true,
              progress: 0,
              direction: res.direction,
              target: 'binder',
            };
          }
          onSheetStatusRef.current?.({
            target: 'binder',
            sheet: res.sheet,
            total: res.total,
            action: res.action,
          });
          requestRender();
        }
        onInteractRef.current(hit.meta, zone);
        return;
      }

      onInteractRef.current(hit.meta, zone);
    };

    const onPointerLeave = () => {
      // Do NOT cancel active 3D drag on pointerleave so user can drag books/ephemera smoothly!
      if (!isDraggingBook && !isDraggingEphemera) {
        pendingDragTarget = null;
        pendingEphemeraId = null;
      }
      if (lastHoveredKey !== '') {
        lastHoveredKey = '';
        renderer.domElement.style.cursor =
          isDraggingBook || isDraggingEphemera ? 'grabbing' : 'grab';
        onHoverRef.current(null);
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    const resizeObserver = new ResizeObserver((entries) => {
      if (!isGlAlive()) return;
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      viewportW = w;
      viewportH = h;
      const nextDpr = computeTargetDpr(currentQualityPreset, closeUpUncappedActive, w);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h);
      composer?.setPixelRatio(nextDpr);
      composer?.setSize(w, h);
      gtaoPass?.setSize(w, h);
      lastTexelCheck = 0;
      if (isBoard2DRef.current) {
        const goal = computeExactBoard2DCamera(w, h);
        camera.fov = BOARD_2D_FOV;
        targetFovRef.current = BOARD_2D_FOV;
        camera.updateProjectionMatrix();
        camera.position.set(...goal.pos);
        controls.target.set(...goal.target);
        controls.update();
        cameraGoalRef.current = { active: false, pos: goal.pos, target: goal.target };
        lastBoard2DRect.left = -1;
        emitBoard2DScreenRect();
      }
      requestRender();
    });
    resizeObserver.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    const onContextRestored = () => {
      if (destroyed) return;
      contextLost = false;
      // Cleanly remount the renderer, FBOs, and procedural textures onto the freshly restored WebGL context!
      setGlEpoch((prev) => prev + 1);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

    requestRender();

    let fontsCancelled = false;
    if (document.fonts && document.fonts.ready) {
      // خط الورق (ديجي شولاك) لا يُحمَّل إلا عند طلبه صراحة، ثم يُعاد رسم الورق به
      const paperFontLoad = document.fonts.load('400 24px "Digi Cholak"').catch(() => []);
      paperFontLoad.then(() => document.fonts.ready).then(() => {
        if (fontsCancelled || !isGlAlive()) return;
        studio.updateCalendar(state, viewYear, viewMonth, selectedDate);
        studio.updateHeroNotebook(activeBook, selectedDate);
        studio.updateBooksStack(latestDeskBooksRef.current, activeBook.id);
        studio.updateWallShelfBooks(state.books, state.deskBookIds || []);
        studio.updateWallBoard(state.wallCards, state.wallThreads, state.wallStrokes || []);
        requestRender();
      });
    }

    return () => {
      endSceneBuild();
      fontsCancelled = true;
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (motionLiteTimer) clearTimeout(motionLiteTimer);
      cancelLongPress();
      if (pendingTap) clearTimeout(pendingTap.timer);
      if (bringAnim) cancelAnimationFrame(bringAnim);
      exitBookEditRef.current = null;
      if (bookEdit) {
        for (const sw of bookEdit.swaps) {
          sw.mesh.material = sw.orig;
          sw.basic.dispose();
        }
        bookEdit = null;
      }
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();

      window.removeEventListener('pointermove', onWindowDragMove);
      window.removeEventListener('pointerup', onWindowDragUp);
      window.removeEventListener('pointercancel', onWindowDragCancel);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      lightStudioRef.current?.dispose();
      lightStudioRef.current = null;
      sceneRef.current = null;
      rendererRef.current = null;
      defaultLightsRef.current = [];
      if (canvasBridgeRef) {
        canvasBridgeRef.current = null;
      }
      gtaoPass?.dispose();
      composer?.dispose();
      composerRT?.dispose();
      studio.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      studioRef.current = null;
      controlsRef.current = null;
      board2DLockApiRef.current = null;
      lightingApiRef.current = null;
      qualityApiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glEpoch]);

  useEffect(() => {
    exitBookEditRef.current?.();
    resetRollRef.current?.();
    if (isFrontBoardEditCamera(cameraPreset, cameraProximity)) {
      board2DLockApiRef.current?.(true);
      return;
    }

    board2DLockApiRef.current?.(false);
    targetFovRef.current = lensFov;

    const isSharpFullscreen = lensFov <= 18;
    const isLevel5EdgeFullscreen = cameraProximity === 5;
    const isZoneHalfDesk = cameraPreset === 'deskRight' || cameraPreset === 'deskLeft';
    const shouldFrameBox =
      (cameraPreset === 'editorial' ||
        isSharpFullscreen ||
        (isLevel5EdgeFullscreen && !isZoneHalfDesk)) &&
      studioRef.current &&
      mountRef.current;

    if (shouldFrameBox) {
      const boxTarget =
        cameraPreset === 'board'
          ? 'board'
          : cameraPreset === 'shelves'
            ? 'shelves'
            : cameraPreset === 'calendar'
              ? 'calendar'
              : cameraPreset === 'notebook'
                ? 'binder'
                : editorialFocusTarget;
      const box = studioRef.current!.getEditorialFocusBox(boxTarget);
      if (box) {
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);

        const vw = Math.max(320, mountRef.current!.clientWidth);
        const vh = Math.max(320, mountRef.current!.clientHeight);
        const aspect = vw / vh;
        const fovRad = THREE.MathUtils.degToRad(lensFov || 38);
        const halfTan = Math.tan(fovRad * 0.5);

        // Level 5 Edge-to-Edge Full-Screen / Sharp Full-Screen: outer edges touch the screen edges (~0.992)!
        // Editorial mode: preserves exact 10px margin from the top & edges.
        const edgeFill = isSharpFullscreen || isLevel5EdgeFullscreen;
        const usableHFrac = edgeFill ? 0.992 : Math.max(0.65, 1 - 20 / vh);
        const usableWFrac = edgeFill ? 0.992 : Math.max(0.65, 1 - 20 / vw);

        // Orientation-aware framing: wall-mounted board & shelves -> pure frontal (+Z); desk items -> pure vertical (+Y)!
        const isFrontalWall = boxTarget === 'board' || boxTarget === 'shelves';

        if (isFrontalWall) {
          const distForY = (Math.max(0.45, size.y) / usableHFrac) / (2 * halfTan);
          const distForX = (Math.max(0.45, size.x) / usableWFrac) / (2 * halfTan * aspect);
          const camDist = Math.max(distForY, distForX);
          const frontZ = box.max.z;
          cameraGoalRef.current = {
            active: true,
            pos: [center.x, center.y, frontZ + camDist],
            target: [center.x, center.y, frontZ],
          };
        } else {
          const distForZ = (Math.max(0.45, size.z) / usableHFrac) / (2 * halfTan);
          const distForX = (Math.max(0.45, size.x) / usableWFrac) / (2 * halfTan * aspect);
          const camDist = Math.max(distForZ, distForX);
          const topY = box.max.y;
          cameraGoalRef.current = {
            active: true,
            pos: [center.x, topY + camDist, center.z + 0.002],
            target: [center.x, topY, center.z],
          };
        }
        requestRenderRef.current();
        return;
      }
    }

    const vw = Math.max(320, mountRef.current?.clientWidth || window.innerWidth || 1280);
    const vh = Math.max(320, mountRef.current?.clientHeight || window.innerHeight || 720);
    const resolved = resolveCameraWithProximity(cameraPreset, cameraProximity, lensFov || 38, vw / vh);
    cameraGoalRef.current = { active: true, pos: resolved.pos, target: resolved.target };
    requestRenderRef.current();
  // لا تُعاد الكاميرا لنقطة ثابتة عند تغيّر هدف التركيز أو العدسة؛ فقط عند طلب صريح من أزرار المحطات
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraPreset, cameraProximity, cameraRequestNonce]);

  useEffect(() => {
    folioTargetAngleRef.current = folioOpen ? -Math.PI * 0.54 : 0;
    requestRenderRef.current();
  }, [folioOpen]);

  useEffect(() => {
    if (isFrontBoardEditCamera(cameraPreset, cameraProximity)) return;
    targetFovRef.current = lensFov;
    requestRenderRef.current();
  }, [lensFov, cameraPreset, cameraProximity]);

  useEffect(() => {
    const targetPage = state.preferences.activeBoardPage ?? 1;
    if (studioRef.current && studioRef.current.getActiveBoardPage() !== targetPage) {
      studioRef.current.setBoardPage(targetPage);
      requestRenderRef.current();
    }
  }, [state.preferences.activeBoardPage]);

  useEffect(() => {
    studioRef.current?.setBinderFoldTarget(binderFolded);
    requestRenderRef.current();
  }, [binderFolded]);

  useEffect(() => {
    if (!studioRef.current) return;
    if (studioRef.current.getStationBookId() !== stationBookId) {
      studioRef.current.placeBookInStation(stationBookId);
      requestRenderRef.current();
    }
  }, [stationBookId]);

  useEffect(() => {
    if (pageFlipRequest.nonce === 0 || !studioRef.current) return;
    if (pageFlipRef.current.active) {
      studioRef.current.finishTargetBookPageTurn(pageFlipRef.current.target);
      pageFlipRef.current.active = false;
    }
    const edge = pageFlipRequest.direction === 1 ? 'right_edge' : 'left_edge';
    const res = studioRef.current.handleBookEdgeAction(pageFlipRequest.target, edge);
    if (res) {
      if (res.action === 'flipped') {
        pageFlipRef.current = {
          active: true,
          progress: 0,
          direction: res.direction,
          target: pageFlipRequest.target,
        };
      }
      onSheetStatusRef.current?.({
        target: pageFlipRequest.target,
        sheet: res.sheet,
        total: res.total,
        action: res.action,
      });
    }
    requestRenderRef.current();
  }, [pageFlipRequest]);

  useEffect(() => {
    lightingApiRef.current?.(state.preferences.lightingPreset, state.preferences.lampOn);
    requestRenderRef.current();
  }, [state.preferences.lightingPreset, state.preferences.lampOn]);

  useEffect(() => {
    qualityApiRef.current?.(state.preferences.renderQuality || 'high');
    requestRenderRef.current();
  }, [state.preferences.renderQuality]);

  useEffect(() => {
    studioRef.current?.updateWoodTone(state.preferences.deskWoodTone);
    requestRenderRef.current();
  }, [state.preferences.deskWoodTone]);

  useEffect(() => {
    studioRef.current?.updateCalendar(state, viewYear, viewMonth, selectedDate);
    requestRenderRef.current();
  }, [state, viewYear, viewMonth, selectedDate]);

  useEffect(() => {
    studioRef.current?.updateHeroNotebook(activeBook, selectedDate);
    requestRenderRef.current();
  }, [activeBook, selectedDate]);

  const activeBookIdRef = useRef(activeBook.id);
  activeBookIdRef.current = activeBook.id;

  useEffect(() => {
    const deskBooks = (state.deskBookIds || [])
      .map((id) => state.books.find((b) => b.id === id))
      .filter((b): b is SahifaBook => Boolean(b))
      .slice(0, MAX_DESK_BOOKS);
    studioRef.current?.updateBooksStack(deskBooks, activeBookIdRef.current);
    studioRef.current?.updateWallShelfBooks(state.books, state.deskBookIds || []);
    requestRenderRef.current();
  }, [state.books, state.deskBookIds]);

  useEffect(() => {
    studioRef.current?.updateWallBoard(
      state.wallCards,
      state.wallThreads,
      state.wallStrokes || []
    );
    requestRenderRef.current();
  }, [state.wallCards, state.wallThreads, state.wallStrokes]);

  useEffect(() => {
    studioRef.current?.updateEphemera(state.ephemeraItems || []);
    requestRenderRef.current();
  }, [state.ephemeraItems]);

  useEffect(() => {
    studioRef.current?.setSelectedEphemeraId(selectedEphemeraId);
    requestRenderRef.current();
  }, [selectedEphemeraId]);

  // Toggleable Lama's Three.js Light Studio Panel («أداة إدارة الإضاءة»)
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!scene || !renderer) return;

    if (lightStudioOpen) {
      defaultLightsRef.current.forEach((l) => {
        l.visible = false;
      });
      if (!lightStudioRef.current) {
        lightStudioRef.current = createLightStudio({
          scene,
          renderer,
          range: 10,
          center: new THREE.Vector3(0, 0.1, 0),
          onChange: () => requestRenderRef.current(),
          onClose: () => onCloseLightStudioRef.current?.(),
        });
      }
      requestRenderRef.current();
    } else if (lightStudioRef.current) {
      lightStudioRef.current.dispose();
      lightStudioRef.current = null;
      defaultLightsRef.current.forEach((l) => {
        l.visible = true;
      });
      renderer.toneMapping = THREE.AgXToneMapping;
      lightingApiRef.current?.(
        lightingPresetRef.current.preset,
        lightingPresetRef.current.lampOn
      );
      requestRenderRef.current();
    }
  }, [lightStudioOpen]);

  return <div ref={mountRef} className="w-full h-full select-none touch-none" />;
};
