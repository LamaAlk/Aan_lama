import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {
  DeskWoodTone,
  RenderQualityPreset,
  SahifaBook,
  SahifaState,
  StudioEphemeraHostType,
  StudioEphemeraItem,
  StudioLightingPreset,
  WallBoardCard,
  WallBoardStroke,
  WallBoardThread,
} from '../types/sahifa';
import { getEphemeraAsset } from '../data/ephemeraCatalog';
import { createEphemera3DRig, type Ephemera3DRig } from './ephemeraEngine';
import { drawBoardStrokeOnCanvas } from './boardBrushRenderer';
import { DESK_WOOD_PALETTE, MAX_DESK_BOOKS } from '../data/sahifaData';
import {
  BINDER_PAD_D,
  BINDER_PAD_W,
  BOARD_PAGE_SPECS,
  bindAtlasLeatherPocketPBR,
  bindBakedLeatherBinderAtlas,
  bindCorkPhotoPBR,
  bindCottonPaperPhotoPBR,
  bindDeskWoodPhotoPBR,
  bindPaperFiberRelief,
  bindRibbedFolioPhotoPBR,
  bindSculptedLeatherJournalPBR,
  bindWalnutPhotoPBR,
  createBlueprintSheetTexture,
  createBoardButtonCapTexture,
  createClippedJournalCardTextures,
  createDropBoardPanelTexture,
  createMaskingTapeTexture,
  createReverseRuledPaperTexture,
  createSoftRectShadowTexture,
  createWallCardTexture,
  drawBinderLeftTurnedPageToCanvas,
  drawBinderPageToCanvas,
  drawCalendarToCanvas,
  preloadCottonPaperLayer,
  type PhotoPBRMaterialBinding,
  type SoftLeatherJournalSkin,
} from './sahifaTextures';
import {
  BOARD_USABLE_H,
  BOARD_USABLE_W,
  boardSurfaceAspectForViewport,
  wallCardDims,
  wallCardHasOwnFastener,
} from './boardPaper';
import {
  buildSoftWrapLeatherJournal,
  createCurvedBookBlockGeometry,
  evalSewnBookProfile,
  shapeRestingSewnSheet,
  type SewnProfileSample,
  type SoftLeatherJournalHandle,
} from './softLeatherJournal';
import { PureTexelCanvasSlot } from './pureTexelPipeline';
import {
  bakeCorkboardAOTexture,
  bakeDeskLightingMaps,
  bakePlasterWallTexture,
  createPageStackEdgeNormalMap,
  createPageStackEdgeTexture,
  createWhitePaintBumpTexture,
  type BakedDeskMaps,
  type DeskOccluderSpec,
} from './sahifaBaker';

export interface InteractiveMeta {
  type:
    | 'calendar'
    | 'notebook'
    | 'board'
    | 'board_button'
    | 'wall_shelves'
    | 'shelf_book'
    | 'book'
    | 'lamp'
    | 'ephemera';
  label: string;
  bookId?: string;
  ephemeraId?: string;
  boardPage?: number;
}

export interface EphemeraSurfaceHit {
  hostType: StudioEphemeraHostType;
  hostBookId?: string;
  pageSide?: 'left' | 'right';
  sheetNumber?: number;
  boardPage?: number;
  u: number;
  v: number;
  worldPos: THREE.Vector3;
  worldNormal: THREE.Vector3;
  snapped: boolean;
  snappedRotation?: number;
}

export type ClickZone = 'center' | 'right_edge' | 'left_edge' | 'top_left_corner';

export interface BookEdgeActionResult {
  action: 'opened' | 'closed' | 'flipped' | 'finished';
  direction: 1 | -1;
  sheet: number;
  total: number;
}

export interface SahifaStudioHandles {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  folioPivot: THREE.Group;
  lampBulbMat: THREE.MeshStandardMaterial;
  lampShadeMat: THREE.MeshStandardMaterial;
  lampLight: THREE.PointLight;
  stationPos: THREE.Vector3;
  stationDropRing: THREE.Mesh;
  updateWoodTone: (tone: DeskWoodTone) => void;
  updateBakedAtmosphere: (preset: StudioLightingPreset, lampOn: boolean) => void;
  updateCalendar: (state: SahifaState, viewYear: number, viewMonth: number, selectedDate: string) => void;
  updateHeroNotebook: (book: SahifaBook, selectedDate: string) => void;
  updateBooksStack: (books: SahifaBook[], activeBookId: string) => void;
  /** deskIds: الكتب التي على الطاولة تغيب عن الرف وتترك مكانها فارغًا حتى تعود */
  updateWallShelfBooks: (books: SahifaBook[], deskIds?: string[]) => void;
  updateWallBoard: (
    cards: WallBoardCard[],
    threads: WallBoardThread[],
    strokes?: WallBoardStroke[]
  ) => void;
  setBoard2DEditMode: (active: boolean) => void;
  getBoard2DSurfaceCorners: () => {
    topLeft: THREE.Vector3;
    bottomRight: THREE.Vector3;
    center: THREE.Vector3;
    width: number;
    height: number;
    frontZ: number;
    boardW: number;
    boardH: number;
  };
  updateEphemera: (items: StudioEphemeraItem[]) => void;
  pickEphemeraSurface: (
    raycaster: THREE.Raycaster,
    magneticSnap: boolean,
    ignoreId?: string
  ) => EphemeraSurfaceHit | null;
  setMagneticPreview: (hit: EphemeraSurfaceHit | null) => void;
  triggerEphemeraCornerFlutter: (id: string, worldHitPt: THREE.Vector3) => void;
  setEphemeraDragLift: (id: string, lifted: boolean) => void;
  setSelectedEphemeraId: (id: string | null) => void;
  getCurrentBinderSheet: () => number;
  getBookCurrentSheet: (bookId: string) => number;
  getJournalHandle: (bookId: string) => SoftLeatherJournalHandle | null;
  setBoardPage: (page: number) => void;
  getActiveBoardPage: () => number;
  getEditorialFocusBox: (
    focusHint?: 'binder' | 'calendar' | 'board' | 'board_2d' | 'shelves' | string
  ) => THREE.Box3 | null;
  setPageTurn: (theta: number, bend: number, visible: boolean) => void;
  setTargetBookPageTurn: (
    target: 'binder' | string,
    theta: number,
    bend: number,
    visible: boolean
  ) => void;
  finishTargetBookPageTurn: (target: 'binder' | string) => void;
  classifyClickZone: (meta: InteractiveMeta, worldHitPoint: THREE.Vector3) => ClickZone;
  getElementCameraFocus: (
    meta: InteractiveMeta
  ) => { pos: [number, number, number]; target: [number, number, number] } | null;
  handleBookEdgeAction: (
    target: 'binder' | string,
    edge: 'right_edge' | 'left_edge'
  ) => BookEdgeActionResult | null;
  setBinderFoldTarget: (folded: boolean) => void;
  getBinderFolded: () => boolean;
  toggleJournalOpen: (bookId: string) => boolean;
  setJournalOpen: (bookId: string, open: boolean) => void;
  advanceStationSheet: (delta: number) => { sheet: number; total: number };
  getStationBookId: () => string | null;
  placeBookInStation: (bookId: string | null) => void;
  beginDragBook: (target: 'binder' | string) => THREE.Object3D | null;
  updateDragPosition: (worldX: number, worldZ: number) => boolean;
  endDragBook: (
    dropOnStation: boolean,
    returnedToLibrary?: boolean
  ) => { stationBookId: string | null; draggedTarget: 'binder' | string | null };
  setPendingBookDropPos: (bookId: string, worldX: number, worldZ: number) => void;
  stepAnimations: (dt: number, isSoftwareGl: boolean) => boolean;
  syncTexelDensity: (
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
    isIPadOrMobile: boolean,
    uncappedQuality?: boolean
  ) => boolean;
  setSceneQualityMode: (mode: RenderQualityPreset) => void;
  updateLODs: (camera: THREE.Camera) => void;
  updateDust: (elapsedSec: number) => void;
  dispose: () => void;
}

const PIN_COLORS: Record<WallBoardCard['pinColor'], number> = {
  brass: 0xc9a356,
  crimson: 0xa63c33,
  emerald: 0x1f5e39,
  obsidian: 0x262522,
};

function tagInteractive(obj: THREE.Object3D, meta: InteractiveMeta) {
  obj.userData.interactive = meta;
  obj.traverse((child) => {
    child.userData.interactive = meta;
  });
}

// Assigns exact top-down planar UV1 coordinates on a geometry so baked AO + Lightmaps align to the millimeter!
function applyPlanarTopUV1(geo: THREE.BufferGeometry, w: number, d: number) {
  const pos = geo.attributes.position;
  const uv1 = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv1[i * 2] = THREE.MathUtils.clamp((x + w / 2) / w, 0, 1);
    uv1[i * 2 + 1] = THREE.MathUtils.clamp(1 - (z + d / 2) / d, 0, 1);
  }
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
}

function copyUV0ToUV1(geo: THREE.BufferGeometry) {
  if (geo.attributes.uv) {
    geo.setAttribute('uv1', geo.attributes.uv.clone());
  }
}

// Sculpted gently curled sticky note geometry (natural lifted bottom-right corner)
function createCurledStickyNoteGeo(size: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(size, size, 32, 32);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const tz = Math.max(0, (z + size * 0.5) / size);
    const tx = Math.max(0, (x + size * 0.5) / size);
    const curl = Math.pow(tz, 2.5) * 0.016 + Math.pow(tz * tx, 2.2) * 0.014;
    pos.setY(i, curl);
  }
  geo.computeVertexNormals();
  return geo;
}

const _turnSample: SewnProfileSample = { bottomY: 0, topY: 0, shingleTopX: 0 };

// Deforms the live 3D turning sheet so it lifts FLUSH off the curved right sewn stack (theta=0),
// arcs gracefully over the waxed-linen center thread with supple paper flex, and lands FLUSH
// onto the curved left sewn stack (theta=PI) with ZERO snap or disappearing jump!
function shapeSewnTurningBinderSheet(
  geo: THREE.BufferGeometry,
  nu: number,
  nv: number,
  w: number,
  d: number,
  baseY: number,
  rightH: number,
  leftH: number,
  totalH: number,
  openArch: number,
  throwUpH: number,
  rightLift: number,
  leftLift: number,
  theta: number,
  bend: number
) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const c = Math.cos(theta);
  const sn = Math.sin(theta);
  const blendLeft = (1 - c) * 0.5; // 0 when on right, 1 when on left
  const activeStackH = THREE.MathUtils.lerp(rightH, leftH, blendLeft);
  const activeLift = THREE.MathUtils.lerp(rightLift, leftLift, blendLeft);
  const hingeShiftX = THREE.MathUtils.lerp(0.0045, -0.0045, blendLeft);

  evalSewnBookProfile(0, activeStackH, totalH, openArch, throwUpH, _turnSample);
  const yGutter = baseY + _turnSample.topY + 0.0012 + activeLift * 0.2 + 0.0028;

  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    evalSewnBookProfile(u, activeStackH, totalH, openArch, throwUpH, _turnSample);
    const s = w * u + _turnSample.shingleTopX * Math.abs(c);
    const archBreath = Math.sin(u * Math.PI) * activeLift * 0.55;
    const outerFan = Math.pow(u, 2.35) * 0.0045;
    const restingY =
      baseY +
      _turnSample.topY +
      0.0012 +
      activeLift * (0.2 + 0.8 * u) +
      archBreath +
      outerFan +
      0.0022;
    const saddleOffset = (restingY - yGutter) * Math.abs(c);
    const lag = bend * w * 0.32 * u * u;

    for (let j = 0; j <= nv; j++) {
      const v = j / nv; // 0 = top edge (-d/2), 1 = bottom edge (+d/2)
      const zNorm = v * 2 - 1;
      const cornerWave = Math.pow(u, 2.4) * Math.pow(Math.abs(zNorm), 2.0) * 0.0018 * Math.abs(c);
      const cornerLead = bend * 0.042 * u * u * v * sn;
      const x = hingeShiftX + s * c + (lag + cornerLead) * sn;
      const y =
        yGutter +
        s * sn +
        saddleOffset +
        cornerWave -
        Math.abs(lag) * c * c * 0.26 +
        Math.abs(cornerLead) * 0.16;
      const z = zNorm * (d * 0.5);
      pos.setXYZ(j * (nu + 1) + i, x, y, z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

function createCurvedPageGridGeometry(nu: number, nv: number): THREE.BufferGeometry {
  const vertCount = (nu + 1) * (nv + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const q = j * (nu + 1) + i;
      uvs[q * 2] = i / nu;
      uvs[q * 2 + 1] = 1 - j / nv;
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const b = a + 1;
      const c = a + nu + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const uvAttr = new THREE.BufferAttribute(uvs, 2);
  geo.setAttribute('uv', uvAttr);
  geo.setAttribute('uv2', uvAttr);
  geo.setIndex(indices);
  return geo;
}

// Continuous, supple, rounded-corner soft-leather sheet for the center brown 6-ring binder!
// Eliminates stiff separated cardboard slabs & stretched stripes — bends organically in 2 stages like real oiled calfskin.
function createSuppleBinderShellGeometry(params: {
  leftWingW: number;
  spineArcLen: number;
  rightWingW: number;
  flapArcLen: number;
  flapTabW: number;
  depth: number;
  shellThick: number;
  cornerRadius: number;
}) {
  const {
    leftWingW,
    spineArcLen,
    rightWingW,
    flapArcLen,
    flapTabW,
    depth,
    shellThick,
    cornerRadius,
  } = params;
  const sMin = -(spineArcLen + leftWingW);
  const sMax = rightWingW + flapArcLen + flapTabW;
  const halfD = depth * 0.5;
  const halfT = shellThick * 0.5;
  const nu = 120;
  const nv = 36;
  const cols = nu + 1;
  const rows = nv + 1;
  const gridVerts = cols * rows;
  const rimQuads = nu * 2 + nv * 2;
  const totalVerts = gridVerts * 2 + rimQuads * 4;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const faceIndices: number[] = [];
  const rimIndices: number[] = [];

  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const q = j * cols + i;
      uvs[q * 2] = u;
      uvs[q * 2 + 1] = 1 - v;
      uvs[(gridVerts + q) * 2] = u;
      uvs[(gridVerts + q) * 2 + 1] = 1 - v;
    }
  }

  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      faceIndices.push(a, c, b, b, c, d);

      const ia = gridVerts + a;
      const ib = gridVerts + b;
      const ic = gridVerts + c;
      const id = gridVerts + d;
      faceIndices.push(ia, ib, ic, ib, id, ic);
    }
  }

  let rimCursor = gridVerts * 2;
  for (let k = 0; k < rimQuads; k++) {
    uvs[rimCursor * 2] = 0;
    uvs[rimCursor * 2 + 1] = 0;
    uvs[(rimCursor + 1) * 2] = 1;
    uvs[(rimCursor + 1) * 2 + 1] = 0;
    uvs[(rimCursor + 2) * 2] = 1;
    uvs[(rimCursor + 2) * 2 + 1] = 1;
    uvs[(rimCursor + 3) * 2] = 0;
    uvs[(rimCursor + 3) * 2 + 1] = 1;
    rimIndices.push(
      rimCursor,
      rimCursor + 1,
      rimCursor + 2,
      rimCursor,
      rimCursor + 2,
      rimCursor + 3
    );
    rimCursor += 4;
  }

  const allIndices = new Uint32Array(faceIndices.length + rimIndices.length);
  allIndices.set(faceIndices, 0);
  allIndices.set(rimIndices, faceIndices.length);

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(allIndices, 1));
  geo.addGroup(0, faceIndices.length, 0);
  geo.addGroup(faceIndices.length, rimIndices.length, 1);

  // Smooth rounded-rectangle corner contour so all 4 outer corners are softly rounded like real cut hide!
  const mapRoundedCorner = (sRaw: number, zRaw: number): { s: number; z: number } => {
    const inSMin = sMin + cornerRadius;
    const inSMax = sMax - cornerRadius;
    const inZMax = halfD - cornerRadius;
    const clampedS = THREE.MathUtils.clamp(sRaw, inSMin, inSMax);
    const clampedZ = THREE.MathUtils.clamp(zRaw, -inZMax, inZMax);
    const ds = sRaw - clampedS;
    const dz = zRaw - clampedZ;
    const dist = Math.hypot(ds, dz);
    if (dist <= cornerRadius || dist < 1e-6) {
      return { s: sRaw, z: zRaw };
    }
    const scale = cornerRadius / dist;
    return { s: clampedS + ds * scale, z: clampedZ + dz * scale };
  };

  // Evaluate 1D cross-section spine + flap bend (returns 2D center-line point & inward-top normal)
  const evalProfile = (
    s: number,
    zNorm: number,
    flapEase: number,
    coverEase: number,
    outP: THREE.Vector3,
    outN: THREE.Vector3
  ) => {
    const absZ = Math.abs(zNorm);
    // Subtle organic soft-leather drape & slight corner relax (never stiff cardboard!)
    const edgeSoftLift = Math.pow(absZ, 2.3) * 0.0055 * (1 - coverEase * 0.65);

    // 1. Right Wing resting softly on the desk: s in [0 .. rightWingW]
    if (s >= 0 && s <= rightWingW) {
      const t = s / rightWingW;
      const wave = Math.sin(t * Math.PI) * 0.0022;
      outP.set(s, halfT + wave + edgeSoftLift * (0.25 + 0.75 * t), 0);
      outN.set(0, 1, 0);
      return;
    }

    // 2. Right Full-Height Soft Leather Flap (Stage 1 bend: curls smoothly UP & INWARD over the 100 sheets!)
    if (s > rightWingW) {
      const sr = s - rightWingW;
      const thetaFlap = flapEase * Math.PI;
      if (sr <= flapArcLen) {
        if (thetaFlap < 0.025) {
          outP.set(rightWingW + sr, halfT + edgeSoftLift, 0);
          outN.set(0, 1, 0);
          return;
        }
        const r = flapArcLen / thetaFlap;
        const a = (sr / flapArcLen) * thetaFlap;
        const x = rightWingW + Math.sin(a) * r;
        const y = halfT + r * (1 - Math.cos(a)) + edgeSoftLift * (1 - flapEase * 0.7);
        outP.set(x, y, 0);
        outN.set(-Math.sin(a), Math.cos(a), 0);
        return;
      }

      const tabD = sr - flapArcLen;
      const tabFrac = THREE.MathUtils.clamp(tabD / Math.max(0.01, flapTabW), 0, 1);
      if (thetaFlap < 0.025) {
        const softTipCurl = Math.pow(tabFrac, 2.1) * 0.0085;
        outP.set(rightWingW + sr, halfT + edgeSoftLift + softTipCurl, 0);
        outN.set(0, 1, 0);
        return;
      }
      const r = flapArcLen / thetaFlap;
      const endX = rightWingW + Math.sin(thetaFlap) * r;
      const endY = halfT + r * (1 - Math.cos(thetaFlap));
      const tx = Math.cos(thetaFlap);
      const ty = Math.sin(thetaFlap);
      const nx = -ty;
      const ny = tx;
      // Supple leather settles softly onto the page stack when folded over
      const drapeSag = -0.012 * Math.pow(tabFrac, 1.7) * flapEase;
      outP.set(endX + tx * tabD + nx * drapeSag, Math.max(halfT, endY + ty * tabD + ny * drapeSag), 0);
      outN.set(nx, ny, 0);
      return;
    }

    // 3. Supple Continuous Spine + Left Cover Wing (Stage 2 bend: rolls softly OVER the folded right flap!)
    const sl = -s; // distance leftward from s = 0
    const thetaSpine = coverEase * Math.PI;
    if (sl <= spineArcLen) {
      if (thetaSpine < 0.025) {
        const spineCradle = Math.sin((sl / spineArcLen) * Math.PI) * 0.0028;
        outP.set(-sl, halfT + spineCradle + edgeSoftLift * 0.4, 0);
        outN.set(0, 1, 0);
        return;
      }
      const r = spineArcLen / thetaSpine;
      const a = (sl / spineArcLen) * thetaSpine;
      const x = -Math.sin(a) * r;
      const y = halfT + r * (1 - Math.cos(a));
      outP.set(x, y, 0);
      outN.set(Math.sin(a), Math.cos(a), 0);
      return;
    }

    const wingD = sl - spineArcLen;
    const wingFrac = THREE.MathUtils.clamp(wingD / Math.max(0.01, leftWingW), 0, 1);
    if (thetaSpine < 0.025) {
      const openCurl = Math.pow(wingFrac, 2.2) * 0.0075;
      const pillow = Math.sin(wingFrac * Math.PI) * 0.0025;
      outP.set(-sl, halfT + pillow + openCurl + edgeSoftLift * (0.3 + 0.7 * wingFrac), 0);
      outN.set(0, 1, 0);
      return;
    }

    const r = spineArcLen / thetaSpine;
    const endX = -Math.sin(thetaSpine) * r;
    const endY = halfT + r * (1 - Math.cos(thetaSpine));
    // Tangent along increasing sl (moving toward left wing edge)
    const tx = -Math.cos(thetaSpine);
    const ty = Math.sin(thetaSpine);
    // Top-interior normal (rotates smoothly from +Y when open to -Y when folded closed!)
    const nx = ty;
    const ny = -tx;
    // Supple leather outer drape: clean taut CONVEX arch when closed (zero concave sag!)
    const closedConvexCrown = -Math.sin(wingFrac * Math.PI) * 0.011 * coverEase;
    const closedEdgeHug = Math.pow(wingFrac, 3.2) * 0.008 * coverEase;
    const nOff = closedConvexCrown + closedEdgeHug;
    outP.set(
      endX + tx * wingD + nx * nOff,
      Math.max(halfT, endY + ty * wingD + ny * nOff),
      0
    );
    outN.set(nx, ny, 0);
  };

  const _p = new THREE.Vector3();
  const _n = new THREE.Vector3();

  const copyVert = (dstIdx: number, srcIdx: number) => {
    positions[dstIdx * 3] = positions[srcIdx * 3];
    positions[dstIdx * 3 + 1] = positions[srcIdx * 3 + 1];
    positions[dstIdx * 3 + 2] = positions[srcIdx * 3 + 2];
  };

  const updateMorph = (flapEase: number, coverEase: number) => {
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const zRaw = (v * 2 - 1) * halfD;
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const sRaw = THREE.MathUtils.lerp(sMin, sMax, u);
        const { s, z } = mapRoundedCorner(sRaw, zRaw);
        const zNorm = z / halfD;
        evalProfile(s, zNorm, flapEase, coverEase, _p, _n);

        // Smooth 2-ring rolled edge chamfer so grazing studio light wraps cleanly around the binder silhouette!
        const distFromEdge = Math.min(i, nu - i, j, nv - j);
        const edgeFactor =
          distFromEdge === 0 ? 0.64 : distFromEdge === 1 ? 0.88 : distFromEdge === 2 ? 0.97 : 1.0;
        const localHalfT = halfT * edgeFactor;

        // Top/interior surface (Group 0) and bottom/outer-suede surface (Group 1)
        const q = j * cols + i;
        positions[q * 3] = _p.x + _n.x * localHalfT;
        positions[q * 3 + 1] = _p.y + _n.y * localHalfT;
        positions[q * 3 + 2] = z;

        const iq = gridVerts + q;
        positions[iq * 3] = _p.x - _n.x * localHalfT;
        positions[iq * 3 + 1] = _p.y - _n.y * localHalfT;
        positions[iq * 3 + 2] = z;
      }
    }

    let cursor = gridVerts * 2;
    const writeRim = (a: number, b: number, c: number, d: number) => {
      copyVert(cursor, a);
      copyVert(cursor + 1, b);
      copyVert(cursor + 2, c);
      copyVert(cursor + 3, d);
      cursor += 4;
    };

    for (let i = 0; i < nu; i++) writeRim(i, i + 1, gridVerts + i + 1, gridVerts + i);
    for (let i = 0; i < nu; i++) {
      const o0 = nv * cols + i;
      writeRim(o0 + 1, o0, gridVerts + o0, gridVerts + o0 + 1);
    }
    for (let j = 0; j < nv; j++) {
      const o0 = j * cols;
      writeRim(o0 + cols, o0, gridVerts + o0, gridVerts + o0 + cols);
    }
    for (let j = 0; j < nv; j++) {
      const o0 = j * cols + nu;
      writeRim(o0, o0 + cols, gridVerts + o0 + cols, gridVerts + o0);
    }

    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeTangents();
    geo.computeBoundingSphere();
  };

  // Exact tangent frames so interior stitched pockets & snap studs ride seamlessly on the curving leather!
  const getLeftWingAnchor = (coverEase: number): { x: number; y: number; rotZ: number } => {
    const theta = coverEase * Math.PI;
    if (theta < 0.025) {
      return { x: -spineArcLen, y: halfT, rotZ: 0 };
    }
    const r = spineArcLen / theta;
    return {
      x: -Math.sin(theta) * r,
      y: halfT + r * (1 - Math.cos(theta)),
      rotZ: -theta,
    };
  };

  const getRightFlapAnchor = (flapEase: number): { x: number; y: number; rotZ: number } => {
    const theta = flapEase * Math.PI;
    if (theta < 0.025) {
      return { x: rightWingW + flapArcLen, y: halfT, rotZ: 0 };
    }
    const r = flapArcLen / theta;
    return {
      x: rightWingW + Math.sin(theta) * r,
      y: halfT + r * (1 - Math.cos(theta)),
      rotZ: theta,
    };
  };

  return { geo, updateMorph, getLeftWingAnchor, getRightFlapAnchor };
}

function disposeObjectSubtree(obj: THREE.Object3D, skipTextures?: Set<THREE.Texture>) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (!m) return;
        const texKeys = ['map', 'normalMap', 'roughnessMap', 'aoMap', 'lightMap', 'bumpMap'] as const;
        texKeys.forEach((k) => {
          const val = (m as unknown as Record<string, unknown>)[k];
          if (val instanceof THREE.Texture && !skipTextures?.has(val)) {
            val.dispose();
          }
        });
        m.dispose();
      });
    }
  });
}

// أماكن الدفاتر (مقاس A4): عمودان × صفّان على يسار الطاولة بلا تداخل
const BOOK_SLOTS: { x: number; z: number; rotY: number; yLift: number }[] = [
  { x: -0.83, z: -0.86, rotY: 0.04, yLift: 0.012 }, // خلفي خارجي
  { x: 0.37, z: -0.86, rotY: -0.05, yLift: 0.012 }, // خلفي داخلي
  { x: -0.83, z: 0.78, rotY: -0.03, yLift: 0.012 }, // أمامي خارجي
  { x: 0.37, z: 0.78, rotY: 0.05, yLift: 0.012 }, // أمامي داخلي
  { x: 0.24, z: 0.56, rotY: -0.11, yLift: 0.168 }, // Artfully stacked chic pair on front-left (Zebra Fur!)
  { x: 5.72, z: 0.94, rotY: -0.14, yLift: 0.012 }, // Sunlit front-right beside calendar & brass lamp (Dalmatian Fur!)
  { x: -0.74, z: -0.52, rotY: -0.08, yLift: 0.168 },
  { x: 0.18, z: -0.52, rotY: 0.07, yLift: 0.168 },
  { x: -0.74, z: 0.6, rotY: 0.09, yLift: 0.168 },
];

export function buildSahifaStudioScene(
  initialState: SahifaState,
  activeBook: SahifaBook,
  viewYear: number,
  viewMonth: number,
  selectedDate: string,
  anisotropy: number,
  isIPadOrMobile: boolean,
  onTextureReady: () => void,
  _isSoftwareGl = false,
  onEphemeraScreensDetected?: (assetId: string, count: number) => void
): SahifaStudioHandles {
  const root = new THREE.Group();
  const interactables: THREE.Object3D[] = [];
  const pbrBindings: PhotoPBRMaterialBinding[] = [];
  const sharedTextures = new Set<THREE.Texture>();
  const lodObjects: THREE.LOD[] = [];

  // Keep latest state references for dynamic 2x PureTexel redraws on camera zoom
  let latestState: SahifaState = initialState;
  let latestActiveBook: SahifaBook = activeBook;
  let latestViewYear = viewYear;
  let latestViewMonth = viewMonth;
  let latestSelectedDate = selectedDate;

  const rectShadowTex = createSoftRectShadowTexture();
  const pageStackTex = createPageStackEdgeTexture(anisotropy);
  const pageStackNormalMap = createPageStackEdgeNormalMap(anisotropy);
  const maskingTapeTex = createMaskingTapeTexture(anisotropy);
  const blueprintTex = createBlueprintSheetTexture(anisotropy);
  const clippedCards = createClippedJournalCardTextures(anisotropy);
  const corkAOTex = bakeCorkboardAOTexture(anisotropy);
  corkAOTex.channel = 1;
  sharedTextures.add(rectShadowTex);
  sharedTextures.add(pageStackTex);
  sharedTextures.add(pageStackNormalMap);
  sharedTextures.add(maskingTapeTex);
  sharedTextures.add(blueprintTex);
  sharedTextures.add(clippedCards.polaroidTex);
  sharedTextures.add(clippedCards.vintageCardTex);
  sharedTextures.add(clippedCards.kraftPaperTex);
  sharedTextures.add(corkAOTex);
  const bookPbrBindings: PhotoPBRMaterialBinding[] = [];

  const pageEdgesMat = new THREE.MeshStandardMaterial({
    map: pageStackTex,
    normalMap: pageStackNormalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.88,
    metalness: 0.0,
  });

  // Track current baking inputs so any state/lighting change rebakes cleanly
  let currentPreset: StudioLightingPreset = initialState.preferences.lightingPreset;
  let currentLampOn: boolean = initialState.preferences.lampOn;
  let currentBookCount = Math.min(MAX_DESK_BOOKS, initialState.deskBookIds?.length ?? initialState.books.length);

  // =========================================================================
  // 1. PHOTOREALISTIC KNOTTY PINE SOLID WOOD DESK WITH BAKED AO & GI LIGHTMAP
  // =========================================================================
  const deskGroup = new THREE.Group();
  root.add(deskGroup);

  const deskW = 8.4;
  const deskD = 3.35;
  const deskH = 0.16;
  const deskCenterZ = 0.12;

  const computeDeskOccluders = (bookCount: number): DeskOccluderSpec[] => {
    const list: DeskOccluderSpec[] = [
      // Left linen strip
      { x: -2.52, z: 0.08, w: 2.18, d: 0.88, elevation: 0.02 },
      // Open full-grain leather ring binder + right closure strap
      { x: -0.62, z: 0.24, w: 2.02, d: 1.5, rotY: 0.045, elevation: 0.1 },
      { x: 0.5, z: 0.22, w: 0.36, d: 0.25, rotY: 0.045, elevation: 0.04 },
      // Large matte charcoal ribbed calendar portfolio
      { x: 1.49, z: 0.08, w: 1.66, d: 1.68, elevation: 0.13 },
      // Blush-pink & butter-yellow sticky notes
      { x: -1.82, z: 0.6, w: 0.42, d: 0.42, rotY: -0.15, elevation: 0.025 },
      { x: 0.62, z: 0.72, w: 0.42, d: 0.42, rotY: 0.22, elevation: 0.025 },
      // Far-right spun-brass dome lamp base & overhanging dome soft shadow
      { x: 3.5, z: -0.05, w: 0.76, d: 0.76, shape: 'circle', elevation: 0.12 },
      { x: 2.95, z: 0.09, w: 0.95, d: 0.95, shape: 'circle', elevation: 0.18 },
    ];
    // Add footprints for active ground-layer books on the left
    const groundBooks = Math.min(3, bookCount);
    for (let i = 0; i < groundBooks; i++) {
      const s = BOOK_SLOTS[i];
      list.push({
        x: -2.72 + s.x,
        z: 0.04 + s.z,
        w: 0.82,
        d: 1.1,
        rotY: s.rotY,
        elevation: 0.12,
      });
    }
    return list;
  };

  let bakedDeskMaps: BakedDeskMaps = bakeDeskLightingMaps(
    deskW,
    deskD,
    deskCenterZ,
    currentPreset,
    currentLampOn,
    computeDeskOccluders(currentBookCount),
    anisotropy
  );

  const deskTopMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.02,
    ior: 1.5,
    specularIntensity: 0.72,
    normalScale: new THREE.Vector2(0.55, 0.55),
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.18,
    aoMap: bakedDeskMaps.aoMap,
    aoMapIntensity: 1.28,
    lightMap: bakedDeskMaps.lightMap,
    lightMapIntensity: 0.96,
  });
  let deskWoodBinding = bindDeskWoodPhotoPBR(
    deskTopMat,
    initialState.preferences.deskWoodTone,
    anisotropy,
    onTextureReady
  );

  const rebakeDeskMaps = () => {
    const nextMaps = bakeDeskLightingMaps(
      deskW,
      deskD,
      deskCenterZ,
      currentPreset,
      currentLampOn,
      computeDeskOccluders(currentBookCount),
      anisotropy
    );
    deskTopMat.aoMap = nextMaps.aoMap;
    deskTopMat.lightMap = nextMaps.lightMap;
    deskTopMat.needsUpdate = true;
    bakedDeskMaps.dispose();
    bakedDeskMaps = nextMaps;
  };

  const deskTopGeo = new RoundedBoxGeometry(deskW, deskH, deskD, 3, 0.018);
  applyPlanarTopUV1(deskTopGeo, deskW, deskD);
  const deskTop = new THREE.Mesh(deskTopGeo, deskTopMat);
  deskTop.position.set(0, -deskH / 2, deskCenterZ);
  deskTop.receiveShadow = true;
  deskTop.castShadow = true;
  deskGroup.add(deskTop);

  // Subtle architectural alignment grid displayed ONLY in Edit Quality («دقة التعديل») for arranging books
  const deskEditGridCanvas = document.createElement('canvas');
  deskEditGridCanvas.width = 1024;
  deskEditGridCanvas.height = 512;
  const egCtx = deskEditGridCanvas.getContext('2d');
  if (egCtx) {
    egCtx.clearRect(0, 0, 1024, 512);
    // Fine alignment grid
    egCtx.strokeStyle = 'rgba(218, 178, 102, 0.16)';
    egCtx.lineWidth = 1;
    for (let x = 32; x < 1024; x += 32) {
      egCtx.beginPath();
      egCtx.moveTo(x + 0.5, 16);
      egCtx.lineTo(x + 0.5, 496);
      egCtx.stroke();
    }
    for (let y = 32; y < 512; y += 32) {
      egCtx.beginPath();
      egCtx.moveTo(16, y + 0.5);
      egCtx.lineTo(1008, y + 0.5);
      egCtx.stroke();
    }
    // Outer desk arrangement margin frame & subtle center divider
    egCtx.strokeStyle = 'rgba(229, 178, 92, 0.34)';
    egCtx.lineWidth = 1.5;
    egCtx.strokeRect(18, 18, 988, 476);
    egCtx.setLineDash([8, 6]);
    egCtx.beginPath();
    egCtx.moveTo(512, 18);
    egCtx.lineTo(512, 494);
    egCtx.stroke();
    egCtx.setLineDash([]);
  }
  const deskEditGridTex = new THREE.CanvasTexture(deskEditGridCanvas);
  deskEditGridTex.colorSpace = THREE.SRGBColorSpace;
  deskEditGridTex.anisotropy = Math.min(8, anisotropy);
  const deskEditGridMat = new THREE.MeshBasicMaterial({
    map: deskEditGridTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const deskEditGrid = new THREE.Mesh(
    new THREE.PlaneGeometry(deskW - 0.16, deskD - 0.16),
    deskEditGridMat
  );
  deskEditGrid.rotation.x = -Math.PI / 2;
  deskEditGrid.position.set(0, 0.0025, deskCenterZ);
  deskEditGrid.visible = false;
  deskEditGrid.renderOrder = 1;
  deskGroup.add(deskEditGrid);

  // Dark espresso under-desk front apron band
  const underApron = new THREE.Mesh(
    new THREE.BoxGeometry(deskW + 1.4, 0.45, deskD + 0.7),
    new THREE.MeshStandardMaterial({ color: 0x1e1915, roughness: 0.88, metalness: 0.02 })
  );
  underApron.position.set(0, -deskH - 0.24, 0.28);
  deskGroup.add(underApron);

  const floorMat = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.92 });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(28, 22), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, -2.2, 0);
  deskGroup.add(floorMesh);

  // جدار بيج مطفي (لا أبيض منير): لون بيج يضرب خامة الجص، وتوهج ذاتي خفيف بنفس اللون
  let wallTex = bakePlasterWallTexture(currentPreset, anisotropy);
  const whitePaintBumpTex = createWhitePaintBumpTexture(anisotropy);
  const getWallEmissiveIntensity = (preset: StudioLightingPreset) =>
    preset === 'noir' ? 0.3 : preset === 'evening' ? 0.22 : preset === 'golden' ? 0.1 : 0.06;
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xd8c6a8,
    map: wallTex,
    bumpMap: whitePaintBumpTex,
    bumpScale: 0.0,
    roughness: 0.92,
    metalness: 0.0,
    emissive: new THREE.Color(0xc9b493),
    emissiveIntensity: getWallEmissiveIntensity(currentPreset),
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 18), wallMat);
  backWall.position.set(0, 2.2, -1.58);
  backWall.receiveShadow = true;
  deskGroup.add(backWall);

  // =========================================================================
  // 2. SOLID WOOD-FRAMED MULTI-PAGE WALL BOARD WITH BUILT-IN PAGE BUTTONS
  //    & OVERHEAD PULL-DOWN CHART PANELS («اطار خشب + ازرار + لوحة تنزل من فوق»)
  // =========================================================================
  const wallBoardGroup = new THREE.Group();
  wallBoardGroup.position.set(-0.04, 1.62, -1.52);
  root.add(wallBoardGroup);

  // نسبة اللوحة = نسبة الشاشة: في وضع 2D يملأ سطحها الشاشة ويبقى هامش ٢٠ بكسل يظهر فيه الإطار
  const boardH = 2.30;
  const boardSurfaceAspect = boardSurfaceAspectForViewport();
  const boardW = boardSurfaceAspect * (boardH - 0.04) + 0.06;

  const walnutLedgeMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.02,
    normalScale: new THREE.Vector2(0.58, 0.58),
    clearcoat: 0.26,
    clearcoatRoughness: 0.32,
  });
  pbrBindings.push(bindWalnutPhotoPBR(walnutLedgeMat, anisotropy, onTextureReady));

  const woodFrameAccentMat = new THREE.MeshStandardMaterial({
    color: 0x3b2718,
    roughness: 0.52,
    metalness: 0.04,
  });
  const brassHardwareMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    metalness: 1,
    roughness: 0.15,
    envMapIntensity: 1.5,
  });

  const corkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
    normalScale: new THREE.Vector2(0.36, 0.36),
    aoMap: corkAOTex,
    aoMapIntensity: 0.78,
  });
  pbrBindings.push(bindCorkPhotoPBR(corkMat, anisotropy, onTextureReady));

  // الصف السفلي بلا إطار: خلفية اللوحة تنسدل نحو الأسفل وتذوب بالتدرج في الجدار
  {
    const fadeCanvas = document.createElement('canvas');
    fadeCanvas.width = 4;
    fadeCanvas.height = 256;
    const fctx = fadeCanvas.getContext('2d')!;
    const fg = fctx.createLinearGradient(0, 0, 0, 256);
    fg.addColorStop(0, '#ffffff');
    fg.addColorStop(0.62, '#ffffff');
    fg.addColorStop(1, '#000000');
    fctx.fillStyle = fg;
    fctx.fillRect(0, 0, 4, 256);
    const fadeTex = new THREE.CanvasTexture(fadeCanvas);
    sharedTextures.add(fadeTex);
    corkMat.alphaMap = fadeTex;
    corkMat.transparent = true;
  }

  const corkGeo = new THREE.BoxGeometry(boardW, boardH, 0.045);
  copyUV0ToUV1(corkGeo);
  const corkSurface = new THREE.Mesh(corkGeo, corkMat);
  corkSurface.position.z = 0.022;
  corkSurface.receiveShadow = true;
  corkSurface.castShadow = true;
  wallBoardGroup.add(corkSurface);

  // Solid Beveled Wood Frame (Left/Right/Bottom rails + Top Wooden Roller-Housing Cornice!)
  const ft = 0.092;
  const fd = 0.156;
  // الإطار العلوي بعرض ٢٠ بكسل على الشاشة في وضع 2D (سطح اللوحة يملأ الارتفاع ناقص هامش ٢٠ من كل جهة)
  const viewportHpx = typeof window !== 'undefined' ? Math.max(320, window.innerHeight) : 800;
  const topHousingH = (boardH * 20) / Math.max(200, viewportHpx - 40);
  const boardBtnH = topHousingH * 0.62;
  const topHousingD = 0.196;

  const topWoodHousing = new THREE.Mesh(
    new RoundedBoxGeometry(boardW + ft * 2 + 0.05, topHousingH, topHousingD, 3, 0.018),
    walnutLedgeMat
  );
  topWoodHousing.position.set(0, boardH / 2 + topHousingH / 2 - 0.008, topHousingD / 2);
  topWoodHousing.castShadow = true;
  topWoodHousing.receiveShadow = true;
  wallBoardGroup.add(topWoodHousing);

  // Carved Crown Molding Accent Strip along the top edge of the wooden roller box
  const topCrownTrim = new THREE.Mesh(
    new RoundedBoxGeometry(boardW + ft * 2 + 0.1, Math.min(0.032, topHousingH * 0.3), topHousingD + 0.024, 2, 0.004),
    walnutLedgeMat
  );
  topCrownTrim.position.set(0, boardH / 2 + topHousingH + 0.006, topHousingD / 2 + 0.008);
  topCrownTrim.castShadow = true;
  wallBoardGroup.add(topCrownTrim);

  // Recessed Dark Roller-Exit Slot underneath the top wooden cornice (where drop-down boards emerge!)
  const rollerSlotMesh = new THREE.Mesh(
    new THREE.BoxGeometry(boardW - 0.02, 0.018, 0.044),
    new THREE.MeshStandardMaterial({ color: 0x16100b, roughness: 0.92 })
  );
  rollerSlotMesh.position.set(0, boardH / 2 - 0.006, 0.155);
  wallBoardGroup.add(rollerSlotMesh);

  // Solid Wood Side Rails with routed inner shadow lip
  const leftTrim = new THREE.Mesh(
    new RoundedBoxGeometry(ft, boardH + 0.02, fd, 3, 0.014),
    walnutLedgeMat
  );
  leftTrim.position.set(-boardW / 2 - ft / 2, 0, fd / 2);
  leftTrim.castShadow = true;
  leftTrim.receiveShadow = true;
  wallBoardGroup.add(leftTrim);

  const rightTrim = new THREE.Mesh(
    new RoundedBoxGeometry(ft, boardH + 0.02, fd, 3, 0.014),
    walnutLedgeMat
  );
  rightTrim.position.set(boardW / 2 + ft / 2, 0, fd / 2);
  rightTrim.castShadow = true;
  rightTrim.receiveShadow = true;
  wallBoardGroup.add(rightTrim);

  // Decorative Satin-Brass Corner Miter Splines on the Wooden Frame
  const brassSplineCoords: [number, number, number][] = [
    [-boardW / 2 - ft * 0.5, boardH / 2 + 0.01, -0.78],
    [boardW / 2 + ft * 0.5, boardH / 2 + 0.01, 0.78],
  ];
  for (const [bx, by, rot] of brassSplineCoords) {
    const spline = new THREE.Mesh(
      new RoundedBoxGeometry(0.088, 0.018, 0.018, 2, 0.004),
      brassHardwareMat
    );
    spline.position.set(bx, by, fd + 0.002);
    spline.rotation.z = rot;
    wallBoardGroup.add(spline);
  }

  // Unified Bottom Wooden Sill & Beveled American Walnut Shelf Ledge
  const walnutLedge = new THREE.Mesh(
    new RoundedBoxGeometry(boardW + ft * 2 + 0.04, 0.112, 0.34, 3, 0.016),
    walnutLedgeMat
  );
  walnutLedge.position.set(0, -boardH / 2 - 0.056, 0.165);
  walnutLedge.castShadow = true;
  walnutLedge.receiveShadow = true;
  // الرف السفلي محذوف: المجسم يبقى مرجعًا داخليًا فقط ولا يُضاف إلى المشهد
  walnutLedge.visible = false;

  // أزرار الصفحات الخمس على الإطار العلوي: كل زر عيّنة من خامة صفحته
  const boardButtonsGroup = new THREE.Group();
  wallBoardGroup.add(boardButtonsGroup);

  interface BoardButtonRig {
    page: number;
    group: THREE.Group;
    capMesh: THREE.Mesh;
    capFrontMat: THREE.MeshBasicMaterial;
    activeTex: THREE.CanvasTexture;
    idleTex: THREE.CanvasTexture;
    pressCur: number;
    pressTarget: number;
    baseZ: number;
  }

  const boardButtonRigs: BoardButtonRig[] = [];
  const btnSpacing = 0.28;
  const btnStartX = ((BOARD_PAGE_SPECS.length - 1) * btnSpacing) * 0.5;
  const btnRowY = boardH / 2 + topHousingH * 0.5 - 0.008;
  const btnFaceZ = topHousingD;

  const initialBoardPage = THREE.MathUtils.clamp(
    Math.round(initialState.preferences.activeBoardPage ?? 1),
    1,
    BOARD_PAGE_SPECS.length
  );

  BOARD_PAGE_SPECS.forEach((spec, idx) => {
    const btnGroup = new THREE.Group();
    const bx = btnStartX - idx * btnSpacing; // RTL order: 1 on the right -> 5 on the left
    btnGroup.position.set(bx, btnRowY, btnFaceZ);

    const activeTex = createBoardButtonCapTexture(spec, true, anisotropy, onTextureReady);
    const idleTex = createBoardButtonCapTexture(spec, false, anisotropy, onTextureReady);
    const isInitActive = spec.page === initialBoardPage;

    const capFrontMat = new THREE.MeshBasicMaterial({
      map: isInitActive ? activeTex : idleTex,
      transparent: true,
      depthWrite: false,
    });

    const capMesh = new THREE.Mesh(new THREE.PlaneGeometry(boardBtnH * 3, boardBtnH), capFrontMat);
    const baseZ = 0.004;
    capMesh.position.z = isInitActive ? baseZ + 0.002 : baseZ;
    btnGroup.add(capMesh);

    boardButtonsGroup.add(btnGroup);
    boardButtonRigs.push({
      page: spec.page,
      group: btnGroup,
      capMesh,
      capFrontMat,
      activeTex,
      idleTex,
      pressCur: isInitActive ? 1 : 0,
      pressTarget: isInitActive ? 1 : 0,
      baseZ,
    });
  });

  const retagBoardButtons = () => {
    for (const rig of boardButtonRigs) {
      const spec = BOARD_PAGE_SPECS.find((s) => s.page === rig.page)!;
      tagInteractive(rig.group, {
        type: 'board_button',
        boardPage: rig.page,
        label: spec.subtitle,
      });
    }
  };
  retagBoardButtons();

  // Overhead Pull-Down Chart Panel Rig («كانها لوحة تنزل من فوق») — same aspect as the screen
  const dropPanelW = boardW - 0.06;
  const dropPanelMaxH = boardH - 0.04;
  const dropPanelTopY = boardH / 2 - 0.014;
  const dropPanelZ = 0.152;

  const dropPanelTextures = new Map<number, THREE.CanvasTexture>();
  for (let p = 2; p <= BOARD_PAGE_SPECS.length; p++) {
    dropPanelTextures.set(p, createDropBoardPanelTexture(p, boardSurfaceAspect, anisotropy, onTextureReady));
  }

  const dropBoardRigGroup = new THREE.Group();
  dropBoardRigGroup.position.set(0, dropPanelTopY, dropPanelZ);
  wallBoardGroup.add(dropBoardRigGroup);

  // Unit-height hanging sheet anchored at top edge y = 0, extending downward to y = -1
  const dropPanelGeo = new THREE.PlaneGeometry(dropPanelW, 1, 24, 32);
  dropPanelGeo.translate(0, -0.5, 0);
  const dropPanelMat = new THREE.MeshStandardMaterial({
    map: dropPanelTextures.get(Math.max(2, initialBoardPage))!,
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  pbrBindings.push(bindPaperFiberRelief(dropPanelMat, anisotropy, onTextureReady));

  const dropPanelMesh = new THREE.Mesh(dropPanelGeo, dropPanelMat);
  dropPanelMesh.receiveShadow = true;
  dropPanelMesh.castShadow = true;
  dropBoardRigGroup.add(dropPanelMesh);

  // Soft depth shadow cast by the descending panel onto the corkboard behind it
  const dropShadowGeo = new THREE.PlaneGeometry(dropPanelW + 0.14, 1);
  dropShadowGeo.translate(0, -0.5, 0);
  const dropShadowMat = new THREE.MeshBasicMaterial({
    map: rectShadowTex,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const dropShadowMesh = new THREE.Mesh(dropShadowGeo, dropShadowMat);
  dropShadowMesh.position.set(0, -0.02, -0.01);
  dropBoardRigGroup.add(dropShadowMesh);

  // Weighted Wooden Bottom Dowel Rod + Brass End-Caps + Center Pull Ring (rides the bottom of the chart!)
  const bottomDowelGroup = new THREE.Group();
  const dowelRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0105, 0.0105, dropPanelW + 0.02, 20),
    walnutLedgeMat
  );
  dowelRod.rotation.z = Math.PI / 2;
  dowelRod.castShadow = true;
  bottomDowelGroup.add(dowelRod);

  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0125, 0.0125, 0.026, 20),
      brassHardwareMat
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.x = sx * (dropPanelW * 0.5 + 0.018);
    bottomDowelGroup.add(cap);
  }

  const pullRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.02, 0.0035, 8, 28),
    brassHardwareMat
  );
  pullRing.position.set(0, -0.026, 0.006);
  bottomDowelGroup.add(pullRing);
  dropBoardRigGroup.add(bottomDowelGroup);

  // Content container for cards/threads/ephemera pinned onto pull-down pages (2..5)
  const dropBoardContentGroup = new THREE.Group();
  dropBoardContentGroup.position.set(0, 0, dropPanelZ + 0.012);
  wallBoardGroup.add(dropBoardContentGroup);

  const dropBoardCardsGroup = new THREE.Group();
  dropBoardContentGroup.add(dropBoardCardsGroup);

  // Freehand ink stroke canvas layers (board aspect at 1200px height) so all 6 pen brushes persist directly on the 3D wall board
  const createBoardStrokeLayer = (w: number, h: number, zOffset: number, parent: THREE.Group) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(1200 * boardSurfaceAspect);
    canvas.height = 1200;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(anisotropy, 4);
    sharedTextures.add(tex);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    mesh.position.set(0, 0, zOffset);
    parent.add(mesh);
    const redraw = (strokes: WallBoardStroke[]) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of strokes) {
        drawBoardStrokeOnCanvas(ctx, s, canvas.width, canvas.height, 1.35);
      }
      tex.needsUpdate = true;
    };
    return { mesh, redraw };
  };

  const baseStrokeLayer = createBoardStrokeLayer(dropPanelW, dropPanelMaxH, 0.056, wallBoardGroup);
  const dropStrokeLayer = createBoardStrokeLayer(
    dropPanelW,
    dropPanelMaxH,
    0.004,
    dropBoardContentGroup
  );

  let activeBoardPage = initialBoardPage;
  let displayedDropPage: number | null = initialBoardPage > 1 ? initialBoardPage : null;
  let pendingDropPage: number | null = null;
  let dropProgress = initialBoardPage > 1 ? 1 : 0;
  let dropTarget = initialBoardPage > 1 ? 1 : 0;
  let dropVelocity = 0;
  let board2DEditActive = false;

  let cachedWallCards: WallBoardCard[] = initialState.wallCards;
  let cachedWallThreads: WallBoardThread[] = initialState.wallThreads;
  let cachedWallStrokes: WallBoardStroke[] = initialState.wallStrokes || [];

  const applyDropBoardVisuals = () => {
    const clamped = THREE.MathUtils.clamp(dropProgress, 0, 1.035);
    const visFrac = Math.min(1, Math.max(0, clamped));
    const isVisible = displayedDropPage !== null && visFrac > 0.01;
    dropBoardRigGroup.visible = isVisible;
    dropBoardContentGroup.visible = isVisible;

    if (isVisible && displayedDropPage !== null) {
      const curH = Math.max(0.02, clamped * dropPanelMaxH);
      dropPanelMesh.scale.set(1, curH, 1);
      dropShadowMesh.scale.set(1, curH + 0.05, 1);
      dropShadowMat.opacity = Math.min(0.42, visFrac * 0.44);
      bottomDowelGroup.position.set(0, -curH, 0.014);

      const tex = dropPanelTextures.get(displayedDropPage);
      if (tex) {
        if (dropPanelMat.map !== tex) {
          dropPanelMat.map = tex;
          if (scanLookSaved.has(dropPanelMesh as unknown as THREE.Mesh)) {
            const flat = (dropPanelMesh as unknown as THREE.Mesh).material as THREE.MeshBasicMaterial;
            flat.map = tex;
            flat.needsUpdate = true;
          }
          // Distinct surface finish per blank board material (smooth whiteboard enamel vs matte paper sheet)
          if (displayedDropPage === 2) {
            dropPanelMat.roughness = 0.34;
            dropPanelMat.normalScale.set(0.03, 0.03);
          } else if (displayedDropPage === 3 || displayedDropPage === 4) {
            dropPanelMat.roughness = 0.48;
            dropPanelMat.normalScale.set(0.07, 0.07);
          } else {
            dropPanelMat.roughness = 0.9;
            dropPanelMat.normalScale.set(0.32, 0.32);
          }
          dropPanelMat.needsUpdate = true;
        }
        // Unrolls physically from bottom edge emerging out of the top wooden slot!
        tex.repeat.set(1, Math.max(0.02, visFrac));
        tex.offset.set(0, 0);
      }

      // Slide pinned cards & ephemera downward together with the descending chart!
      const slideOffsetY = (1 - clamped) * dropPanelMaxH;
      dropBoardContentGroup.position.y = slideOffsetY;
      // Hide items that are still rolled up inside the top wooden header
      dropBoardCardsGroup.children.forEach((child) => {
        const effY = child.position.y + slideOffsetY;
        child.visible = effY <= dropPanelTopY - 0.08;
      });
    }
  };
  applyDropBoardVisuals();

  // Architectural Prussian Blueprint Sheet taped to the center-left of the corkboard
  const tapeMat = new THREE.MeshStandardMaterial({
    map: maskingTapeTex,
    transparent: true,
    opacity: 0.94,
    roughness: 0.82,
    depthWrite: false,
  });
  const blueprintGroup = new THREE.Group();
  blueprintGroup.position.set(-0.56, 0.14, 0.05);
  blueprintGroup.rotation.z = 0.018;
  wallBoardGroup.add(blueprintGroup);

  const bpShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.28, 0.96),
    new THREE.MeshBasicMaterial({ map: rectShadowTex, transparent: true, opacity: 0.4, depthWrite: false })
  );
  bpShadow.position.set(-0.02, -0.02, -0.003);
  blueprintGroup.add(bpShadow);

  const bpSheet = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.86),
    new THREE.MeshStandardMaterial({ map: blueprintTex, roughness: 0.88 })
  );
  bpSheet.receiveShadow = true;
  blueprintGroup.add(bpSheet);

  for (const [tx, ty, trot] of [
    [-0.49, 0.41, 0.42],
    [0.49, 0.41, -0.36],
  ]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.072), tapeMat);
    strip.position.set(tx, ty, 0.006);
    strip.rotation.z = trot;
    blueprintGroup.add(strip);
  }

  const boardItemsGroup = new THREE.Group();
  wallBoardGroup.add(boardItemsGroup);

  const buildBoardCardSet = (
    targetGroup: THREE.Group,
    cards: WallBoardCard[],
    threads: WallBoardThread[],
    baseZ: number
  ) => {
    while (targetGroup.children.length > 0) {
      const child = targetGroup.children[0];
      targetGroup.remove(child);
      disposeObjectSubtree(child, sharedTextures);
    }

    const pinWorldPos = new Map<string, THREE.Vector3>();
    const usableW = boardW * BOARD_USABLE_W;
    const usableH = boardH * BOARD_USABLE_H;

    cards.forEach((card, idx) => {
      const isSticker = card.kind === 'sticker';
      const [cardW, cardH] = wallCardDims(card.kind);
      const cx = THREE.MathUtils.clamp(card.x, -1, 1) * (usableW / 2);
      const cy = THREE.MathUtils.clamp(card.y, -1, 1) * (usableH / 2);
      const cz = baseZ + idx * 0.005;

      const cardGroup = new THREE.Group();
      cardGroup.position.set(cx, cy, cz);
      cardGroup.rotation.z = card.rotation;

      if (!isSticker) {
        const dropShadow = new THREE.Mesh(
          new THREE.PlaneGeometry(cardW + 0.14, cardH + 0.14),
          new THREE.MeshBasicMaterial({
            map: rectShadowTex,
            transparent: true,
            opacity: 0.44,
            depthWrite: false,
          })
        );
        dropShadow.position.set(-0.022, -0.02, -0.006);
        cardGroup.add(dropShadow);
      }

      // Subtle forward curl on bottom corners of each pinned note/paper card
      const cardTex = createWallCardTexture(card, anisotropy);
      const cardGeo = new THREE.PlaneGeometry(cardW, cardH, isSticker ? 1 : 24, isSticker ? 1 : 18);
      if (!isSticker) {
        const cPos = cardGeo.attributes.position as THREE.BufferAttribute;
        for (let vi = 0; vi < cPos.count; vi++) {
          const vx = cPos.getX(vi);
          const vy = cPos.getY(vi);
          const bottomFactor = Math.max(0, (cardH * 0.5 - vy) / cardH);
          const edgeFactor = Math.abs(vx) / (cardW * 0.5);
          cPos.setZ(vi, Math.pow(bottomFactor, 2.2) * (0.01 + edgeFactor * 0.012));
        }
        cardGeo.computeVertexNormals();
      }

      const cardMesh = new THREE.Mesh(
        cardGeo,
        new THREE.MeshStandardMaterial({
          map: cardTex,
          roughness: card.kind === 'leather' ? 0.68 : isSticker ? 0.48 : 0.86,
          transparent: isSticker,
          alphaTest: isSticker ? 0.08 : 0.5,
          side: THREE.DoubleSide,
        })
      );
      cardMesh.castShadow = !isSticker;
      cardGroup.add(cardMesh);

      const ownFastener = wallCardHasOwnFastener(card.kind);
      if (!ownFastener) {
        const cornerTape = new THREE.Mesh(
          new THREE.PlaneGeometry(0.18, 0.056),
          new THREE.MeshStandardMaterial({
            map: maskingTapeTex,
            transparent: true,
            opacity: 0.92,
            roughness: 0.82,
            depthWrite: false,
          })
        );
        const tapeSide = idx % 2 === 0 ? 1 : -1;
        cornerTape.position.set(tapeSide * (cardW * 0.38), cardH * 0.46, 0.007);
        cornerTape.rotation.z = -tapeSide * 0.48;
        cardGroup.add(cornerTape);
      }

      const pinHex = PIN_COLORS[card.pinColor] || PIN_COLORS.brass;
      const pinMat = new THREE.MeshStandardMaterial({
        color: pinHex,
        metalness: card.pinColor === 'brass' ? 0.88 : 0.2,
        roughness: card.pinColor === 'brass' ? 0.22 : 0.34,
      });
      const pinGroup = new THREE.Group();
      pinGroup.position.set(0, cardH / 2 - 0.045, 0.012);
      if (ownFastener) {
        pinGroup.visible = false;
      }

      const needle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.006, 0.032, 12),
        new THREE.MeshStandardMaterial({ color: 0xd0d0d0, metalness: 0.92, roughness: 0.18 })
      );
      needle.rotation.x = Math.PI / 2;
      pinGroup.add(needle);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.02, 0.028, 16), pinMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.z = 0.022;
      pinGroup.add(collar);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 14), pinMat);
      head.position.z = 0.04;
      head.scale.set(1, 1, 0.65);
      pinGroup.add(head);

      cardGroup.add(pinGroup);
      targetGroup.add(cardGroup);

      const pinLocal = new THREE.Vector3(0, cardH / 2 - 0.055, 0.036);
      pinLocal.applyAxisAngle(new THREE.Vector3(0, 0, 1), card.rotation);
      pinLocal.add(new THREE.Vector3(cx, cy, cz));
      pinWorldPos.set(card.id, pinLocal);
    });

    threads.forEach((thr) => {
      const p1 = pinWorldPos.get(thr.fromCardId);
      const p2 = pinWorldPos.get(thr.toCardId);
      if (!p1 || !p2) return;
      const dist = p1.distanceTo(p2);
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      mid.y -= Math.min(0.22, dist * 0.14);
      mid.z += 0.03;

      const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
      const threadMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 40, 0.0075, 8, false),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(thr.color || '#9F3A32'),
          roughness: 0.7,
        })
      );
      targetGroup.add(threadMesh);
    });
  };

  const tagBoardBodyParts = () => {
    const meta: InteractiveMeta = {
      type: 'board',
      label: 'اللوح الجداري الخشبي · اختر من الأزرار العلوية لإنزال لوحة جديدة أو انقر للتقريب',
    };
    tagInteractive(corkSurface, meta);
    tagInteractive(topWoodHousing, meta);
    tagInteractive(topCrownTrim, meta);
    tagInteractive(leftTrim, meta);
    tagInteractive(rightTrim, meta);
    tagInteractive(walnutLedge, meta);
    tagInteractive(blueprintGroup, meta);
    tagInteractive(boardItemsGroup, meta);
    tagInteractive(dropBoardRigGroup, meta);
    tagInteractive(dropBoardCardsGroup, meta);
    retagBoardButtons();
  };

  // وضع 2D كأنه مسح ضوئي: سطح اللوحة وإطارها بخامات مسطحة غير مضاءة تُظهر الصورة كما هي
  const scanLookMeshes = [
    corkSurface,
    dropPanelMesh,
    topWoodHousing,
    topCrownTrim,
    leftTrim,
    rightTrim,
    walnutLedge,
  ] as unknown as THREE.Mesh[];
  const scanLookSaved = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const toScanMaterial = (m: THREE.Material): THREE.MeshBasicMaterial => {
    const src = m as THREE.MeshStandardMaterial;
    return new THREE.MeshBasicMaterial({
      map: src.map ?? null,
      color: src.map ? 0xffffff : src.color?.clone() ?? 0xffffff,
      side: src.side,
      toneMapped: false,
    });
  };
  const setScanLook = (on: boolean) => {
    if (on) {
      for (const mesh of scanLookMeshes) {
        if (scanLookSaved.has(mesh)) continue;
        scanLookSaved.set(mesh, mesh.material);
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map(toScanMaterial)
          : toScanMaterial(mesh.material);
      }
    } else {
      for (const [mesh, original] of scanLookSaved) {
        const flat = mesh.material;
        (Array.isArray(flat) ? flat : [flat]).forEach((m) => m.dispose());
        mesh.material = original;
      }
      scanLookSaved.clear();
    }
  };

  const applyBoard2DVisibility = () => {
    const show3DItems = !board2DEditActive;
    boardItemsGroup.visible = show3DItems;
    dropBoardCardsGroup.visible = show3DItems;
    baseStrokeLayer.mesh.visible = show3DItems;
    dropStrokeLayer.mesh.visible = show3DItems;
    blueprintGroup.visible = show3DItems;
    setScanLook(board2DEditActive);
  };

  const rebuildWallBoard = (
    cards: WallBoardCard[],
    threads: WallBoardThread[],
    strokes?: WallBoardStroke[]
  ) => {
    cachedWallCards = cards;
    cachedWallThreads = threads;
    if (strokes !== undefined) {
      cachedWallStrokes = strokes;
    }
    const baseCards = cards.filter((c) => (c.boardPage ?? 1) === 1);
    buildBoardCardSet(boardItemsGroup, baseCards, threads, 0.062);
    baseStrokeLayer.redraw(cachedWallStrokes.filter((s) => (s.boardPage ?? 1) === 1));

    const dropPage = displayedDropPage ?? (activeBoardPage > 1 ? activeBoardPage : null);
    if (dropPage !== null) {
      const pageCards = cards.filter((c) => (c.boardPage ?? 1) === dropPage);
      buildBoardCardSet(dropBoardCardsGroup, pageCards, threads, 0.006);
      dropStrokeLayer.redraw(cachedWallStrokes.filter((s) => (s.boardPage ?? 1) === dropPage));
    } else {
      buildBoardCardSet(dropBoardCardsGroup, [], [], 0.006);
      dropStrokeLayer.redraw([]);
    }
    tagBoardBodyParts();
    applyDropBoardVisuals();
    applyBoard2DVisibility();
  };

  const activateBoardPage = (nextPageRaw: number) => {
    const nextPage = THREE.MathUtils.clamp(Math.round(nextPageRaw), 1, BOARD_PAGE_SPECS.length);
    activeBoardPage = nextPage;

    for (const rig of boardButtonRigs) {
      const isActive = rig.page === activeBoardPage;
      rig.pressTarget = isActive ? 1 : 0;
      rig.capFrontMat.map = isActive ? rig.activeTex : rig.idleTex;
      rig.capFrontMat.needsUpdate = true;
    }

    if (nextPage === 1) {
      pendingDropPage = null;
      dropTarget = 0;
    } else if (displayedDropPage === null || dropProgress < 0.08) {
      displayedDropPage = nextPage;
      pendingDropPage = null;
      dropTarget = 1;
      dropVelocity = Math.max(dropVelocity, 0.45);
      rebuildWallBoard(cachedWallCards, cachedWallThreads, cachedWallStrokes);
    } else if (displayedDropPage === nextPage) {
      pendingDropPage = null;
      dropTarget = 1;
    } else {
      // Smoothly zip the current chart up into the wooden cornice, then drop the newly requested chart!
      pendingDropPage = nextPage;
      dropTarget = 0;
    }
  };

  rebuildWallBoard(initialState.wallCards, initialState.wallThreads, initialState.wallStrokes || []);
  // Register buttons BEFORE wallBoardGroup so raycast prioritizes frame buttons immediately
  interactables.push(boardButtonsGroup);
  interactables.push(wallBoardGroup);

  // =========================================================================
  // 2B. TWO FLOATING SOLID-WOOD WALL BOOKSHELVES («رفين للكتب»)
  //     Clean minimalist floating oak/honey-walnut planks with dark beveled
  //     front edge, diffused underside wall shadow & curated hardcover books!
  // =========================================================================
  const wallShelvesGroup = new THREE.Group();
  wallShelvesGroup.position.set(-3.48, 0.0, -1.58);
  root.add(wallShelvesGroup);

  const shelfTopWoodMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7e7cf,
    roughness: 0.44,
    metalness: 0.02,
    normalScale: new THREE.Vector2(0.46, 0.46),
    clearcoat: 0.28,
    clearcoatRoughness: 0.3,
  });
  pbrBindings.push(bindDeskWoodPhotoPBR(shelfTopWoodMat, 'oak', anisotropy, onTextureReady));

  const shelfFrontEdgeMat = new THREE.MeshPhysicalMaterial({
    color: 0x6c4223,
    roughness: 0.38,
    metalness: 0.03,
    normalScale: new THREE.Vector2(0.52, 0.52),
    clearcoat: 0.34,
    clearcoatRoughness: 0.28,
  });
  pbrBindings.push(bindWalnutPhotoPBR(shelfFrontEdgeMat, anisotropy, onTextureReady));

  const shelfUnderLipMat = new THREE.MeshStandardMaterial({
    color: 0x24160c,
    roughness: 0.86,
    metalness: 0.02,
  });

  // Soft diffused wall cast-shadow texture directly underneath each floating plank
  const shelfShadowCanvas = document.createElement('canvas');
  shelfShadowCanvas.width = 256;
  shelfShadowCanvas.height = 128;
  const shCtx = shelfShadowCanvas.getContext('2d')!;
  const shVert = shCtx.createLinearGradient(0, 0, 0, 128);
  shVert.addColorStop(0.0, 'rgba(18, 12, 8, 0.56)');
  shVert.addColorStop(0.24, 'rgba(18, 12, 8, 0.32)');
  shVert.addColorStop(0.62, 'rgba(18, 12, 8, 0.11)');
  shVert.addColorStop(1.0, 'rgba(18, 12, 8, 0.0)');
  shCtx.fillStyle = shVert;
  shCtx.fillRect(14, 0, 228, 128);
  // Feather left & right shadow corners smoothly
  shCtx.globalCompositeOperation = 'destination-in';
  const shHoriz = shCtx.createLinearGradient(0, 0, 256, 0);
  shHoriz.addColorStop(0.0, 'rgba(0,0,0,0)');
  shHoriz.addColorStop(0.08, 'rgba(0,0,0,1)');
  shHoriz.addColorStop(0.92, 'rgba(0,0,0,1)');
  shHoriz.addColorStop(1.0, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shHoriz;
  shCtx.fillRect(0, 0, 256, 128);
  shCtx.globalCompositeOperation = 'source-over';
  const shelfWallShadowTex = new THREE.CanvasTexture(shelfShadowCanvas);
  shelfWallShadowTex.colorSpace = THREE.SRGBColorSpace;
  shelfWallShadowTex.needsUpdate = true;
  sharedTextures.add(shelfWallShadowTex);

  const shelfWallShadowMat = new THREE.MeshBasicMaterial({
    map: shelfWallShadowTex,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  const shelfW = 1.56;
  const shelfD = 0.4;
  const shelfH = 0.064;
  const shelfYs = [0.96, 1.88] as const;

  const shelfBookPagesMat = new THREE.MeshStandardMaterial({
    color: 0xf1eadb,
    roughness: 0.9,
    metalness: 0.0,
  });
  const shelfBookFoilMat = new THREE.MeshStandardMaterial({
    color: 0xd4ae5c,
    roughness: 0.28,
    metalness: 0.84,
  });

  const buildFloatingShelf = (shelfY: number) => {
    const g = new THREE.Group();
    g.position.set(0, shelfY, 0);

    // Main sunlit solid-wood floating plank
    const plank = new THREE.Mesh(
      new RoundedBoxGeometry(shelfW, shelfH, shelfD, 2, 0.008),
      shelfTopWoodMat
    );
    plank.position.set(0, -shelfH * 0.5, shelfD * 0.5);
    plank.castShadow = true;
    plank.receiveShadow = true;
    g.add(plank);

    // Rich oiled walnut beveled front-face lip (signature warm top / deep front contrast)
    const frontLip = new THREE.Mesh(
      new RoundedBoxGeometry(shelfW + 0.004, shelfH * 0.9, 0.015, 2, 0.004),
      shelfFrontEdgeMat
    );
    frontLip.position.set(0, -shelfH * 0.5 - 0.002, shelfD - 0.004);
    frontLip.castShadow = true;
    frontLip.receiveShadow = true;
    g.add(frontLip);

    // Recessed dark underside mounting shadow plinth
    const underLip = new THREE.Mesh(
      new THREE.BoxGeometry(shelfW - 0.036, 0.012, shelfD - 0.05),
      shelfUnderLipMat
    );
    underLip.position.set(0, -shelfH - 0.005, shelfD * 0.47);
    g.add(underLip);

    // Diffused floating drop-shadow cast softly down the painted wall underneath
    const wallSh = new THREE.Mesh(new THREE.PlaneGeometry(shelfW + 0.18, 0.34), shelfWallShadowMat);
    wallSh.position.set(0, -shelfH - 0.165, 0.005);
    g.add(wallSh);

    wallShelvesGroup.add(g);
    return g;
  };

  // Build Lower Shelf (y = 0.96) + Upper Shelf (y = 1.88)
  const lowerShelfGroup = buildFloatingShelf(shelfYs[0]);
  const upperShelfGroup = buildFloatingShelf(shelfYs[1]);

  const createBrassBookend = () => {
    const be = new THREE.Group();
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.008, 0.15, 2, 0.002), brassHardwareMat);
    base.position.set(0.055, 0.004, 0);
    base.castShadow = true;
    be.add(base);
    const upright = new THREE.Mesh(new RoundedBoxGeometry(0.01, 0.21, 0.15, 2, 0.003), brassHardwareMat);
    upright.position.set(0.005, 0.105, 0);
    upright.castShadow = true;
    be.add(upright);
    return be;
  };

  const lowerBookend = createBrassBookend();
  lowerBookend.position.set(-0.68, 0, 0.21);
  lowerShelfGroup.add(lowerBookend);

  const upperBookend = createBrassBookend();
  upperBookend.position.set(-0.68, 0, 0.21);
  upperShelfGroup.add(upperBookend);

  // Dynamic holders populated EXCLUSIVELY with the user's crafted books (state.books)!
  const lowerShelfBooksHolder = new THREE.Group();
  lowerShelfGroup.add(lowerShelfBooksHolder);
  const upperShelfBooksHolder = new THREE.Group();
  upperShelfGroup.add(upperShelfBooksHolder);

  const wallShelfPbrBindings: PhotoPBRMaterialBinding[] = [];
  const wallShelfTitleTextures: THREE.Texture[] = [];

  const shelfSkinFallbackHex: Record<SoftLeatherJournalSkin, number> = {
    croc_oxblood: 0x5e1b24,
    espresso_supple: 0x482d21,
    hornback_cognac: 0x7d4524,
    croc_forest: 0x214a35,
    obsidian_wrinkled: 0x312e2b,
    pony_cowhide: 0xede6d9,
    pony_zebra: 0xeae3d5,
    pony_dalmatian: 0xf0eae0,
    croc_cowhide_split: 0x56392c,
    espresso_ribbon_charms: 0x261a16,
    croc_burgundy_pearls: 0x6a1224,
    traveler_distressed_pen: 0x462b1f,
    wrap_flap_laced_pen: 0x5d3f2e,
    deckle_grimoire_strap: 0x543929,
    crisscross_buffalo_wrap: 0x6e4328,
  };
  const shelfCordHex: Record<SoftLeatherJournalSkin, number> = {
    croc_oxblood: 0x5c111b,
    espresso_supple: 0xd4b26a,
    hornback_cognac: 0x3c1e0e,
    croc_forest: 0xb99a54,
    obsidian_wrinkled: 0xc9aa66,
    pony_cowhide: 0x2d211b,
    pony_zebra: 0x22201e,
    pony_dalmatian: 0x242220,
    croc_cowhide_split: 0x2b1913,
    espresso_ribbon_charms: 0xd5b3bd,
    croc_burgundy_pearls: 0x7c0e23,
    traveler_distressed_pen: 0x3c251a,
    wrap_flap_laced_pen: 0x4b2f20,
    deckle_grimoire_strap: 0x462c1e,
    crisscross_buffalo_wrap: 0x5a341e,
  };

  const resolveCraftedBookSkin = (book: SahifaBook, idx: number): SoftLeatherJournalSkin => {
    if (book.leatherSkin) return book.leatherSkin;
    if (idx === 0) return 'croc_oxblood';
    if (idx === 1) return 'espresso_supple';
    if (idx === 2) return 'hornback_cognac';
    switch (book.coverMaterial) {
      case 'damask':
        return 'croc_forest';
      case 'obsidian':
        return 'obsidian_wrinkled';
      case 'rose':
        return 'croc_oxblood';
      case 'linen':
      case 'fawn':
        return 'espresso_supple';
      case 'leather':
      default:
        return 'hornback_cognac';
    }
  };

  const createShelfBookSpineLabelTex = (title: string, isLightFur: boolean) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 1024;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.fillStyle = isLightFur ? 'rgba(32, 22, 16, 0.92)' : 'rgba(22, 14, 10, 0.86)';
    ctx.beginPath();
    ctx.roundRect(26, 36, 460, 952, 42);
    ctx.fill();

    // Crisp outer + inner gold foil double-rule border
    ctx.strokeStyle = 'rgba(226, 194, 130, 0.72)';
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(48, 58, 416, 908, 28);
    ctx.strokeStyle = 'rgba(226, 194, 130, 0.34)';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.save();
    ctx.translate(256, 512);
    ctx.rotate(-Math.PI / 2);
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F6E9CE';
    ctx.font = '400 82px "Digi Cholak", Tajawal, sans-serif';
    ctx.fillText((title || 'دفتر').slice(0, 18), 0, 0);
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.max(1, anisotropy);
    tex.needsUpdate = true;
    wallShelfTitleTextures.push(tex);
    return tex;
  };

  // Builds a high-polygon sculpted shelf edition of one of the user's crafted leather/fur journals (pivoted at bottom-center y=0)
  const createCraftedShelfBook = (book: SahifaBook, idx: number) => {
    const skin = resolveCraftedBookSkin(book, idx);
    const sizeCode = book.journalSize || 'A6';
    const dims =
      sizeCode === 'A5'
        ? { w: 0.082, h: 0.46, d: 0.295 }
        : sizeCode === 'A7'
          ? { w: 0.068, h: 0.35, d: 0.245 }
          : sizeCode === 'M5'
            ? { w: 0.062, h: 0.31, d: 0.225 }
            : { w: 0.074, h: 0.415, d: 0.272 };

    const bGroup = new THREE.Group();
    const coverMat = new THREE.MeshPhysicalMaterial({
      color: shelfSkinFallbackHex[skin],
      roughness: 0.52,
      metalness: 0.02,
      ior: 1.46,
      specularIntensity: 0.56,
      clearcoat: 0.16,
      clearcoatRoughness: 0.42,
      envMapIntensity: 1.28,
    });
    const binding = bindSculptedLeatherJournalPBR(coverMat, {
      skin,
      anisotropy,
      resolution: 1024,
      onReady: () => {
        coverMat.color.setHex(0xffffff);
        onTextureReady();
      },
    });
    wallShelfPbrBindings.push(binding);

    const boardT = 0.0076;
    const overhang = 0.0086;
    const spineR = dims.w * 0.502;
    const spineZScale = 0.52;
    const spineProtrude = spineR * spineZScale;
    const spineCenterZ = dims.d * 0.5 - spineProtrude;

    // 1. Recessed beveled 100-sheet cotton page block nestled inside the leather wrap
    const pageW = Math.max(0.024, dims.w - boardT * 2);
    const pageH = dims.h - overhang * 2;
    const pageD = dims.d - overhang * 1.4 - spineProtrude * 0.45;
    const pagesMesh = new THREE.Mesh(
      new RoundedBoxGeometry(pageW, pageH, pageD, 2, 0.003),
      [
        shelfBookPagesMat,
        shelfBookPagesMat,
        pageEdgesMat,
        pageEdgesMat,
        pageEdgesMat,
        shelfBookPagesMat,
      ]
    );
    pagesMesh.position.set(0, dims.h * 0.5, -overhang * 0.35 - spineProtrude * 0.18);
    pagesMesh.castShadow = true;
    pagesMesh.receiveShadow = true;
    bGroup.add(pagesMesh);

    // 2. Woven silk headband & tailband tucked neatly inside top & bottom spine throat
    const headbandMat = new THREE.MeshPhysicalMaterial({
      color: skin === 'croc_forest' ? 0x244f38 : 0x7e222a,
      roughness: 0.72,
      sheen: 0.65,
      sheenColor: new THREE.Color(0xf0dbb2),
      sheenRoughness: 0.52,
    });
    const headbandGeo = new THREE.CylinderGeometry(
      0.0068,
      0.0068,
      Math.max(0.02, pageW * 0.94),
      16
    );
    headbandGeo.rotateZ(Math.PI / 2);
    for (const hy of [overhang - 0.001, dims.h - overhang + 0.001]) {
      const hb = new THREE.Mesh(headbandGeo, headbandMat);
      hb.position.set(0, hy, spineCenterZ - 0.003);
      bGroup.add(hb);
    }

    // 3. Smoothly beveled left & right soft-wrap leather boards meeting the curved spine cleanly
    const boardD = dims.d - spineProtrude + 0.004;
    const boardCenterZ = (-dims.d * 0.5 + spineCenterZ + 0.004) * 0.5;
    for (const sx of [-1, 1]) {
      const board = new THREE.Mesh(
        new RoundedBoxGeometry(boardT, dims.h, boardD, 2, 0.0038),
        coverMat
      );
      board.position.set(sx * (dims.w * 0.5 - boardT * 0.5), dims.h * 0.5, boardCenterZ);
      board.castShadow = true;
      board.receiveShadow = true;
      bGroup.add(board);
    }

    // 4. True semicircular curved elliptical leather spine
    const spineGeo = new THREE.CylinderGeometry(
      spineR,
      spineR,
      dims.h,
      24,
      1,
      false,
      -Math.PI * 0.5,
      Math.PI
    );
    const spine = new THREE.Mesh(spineGeo, coverMat);
    spine.position.set(0, dims.h * 0.5, spineCenterZ);
    spine.scale.set(1, 1, spineZScale);
    spine.castShadow = true;
    spine.receiveShadow = true;
    bGroup.add(spine);

    // 5. True cylindrical double-wrap tied leather/cotton cords hugging the smooth spine cleanly (zero bumps/protrusions!)
    const bandMat = new THREE.MeshPhysicalMaterial({
      color: shelfCordHex[skin],
      roughness: 0.76,
      metalness: 0.02,
      sheen: 0.32,
      sheenColor: new THREE.Color(shelfCordHex[skin]).offsetHSL(0, -0.06, 0.18),
      sheenRoughness: 0.68,
    });
    const cordR = 0.0032;
    const halfWOut = dims.w * 0.5 + cordR * 0.72;
    const backZOut = -dims.d * 0.5 - cordR * 0.65;
    for (let wrapIdx = 0; wrapIdx < 2; wrapIdx++) {
      const dy = wrapIdx === 0 ? -0.0054 : 0.0054;
      const tilt = wrapIdx === 0 ? 0.0018 : -0.0018;
      const pts: THREE.Vector3[] = [];
      // Smooth curved arc across the elliptical spine (+Z)
      const arcSteps = 24;
      for (let k = 0; k <= arcSteps; k++) {
        const th = -Math.PI * 0.5 + (k / arcSteps) * Math.PI;
        const sx = Math.sin(th) * (spineR + cordR * 0.65);
        const sz = spineCenterZ + Math.cos(th) * (spineProtrude + cordR * 0.65);
        const sy = dims.h * 0.5 + dy + Math.sin(th) * tilt;
        pts.push(new THREE.Vector3(sx, sy, sz));
      }
      // Right cover edge -> back fore-edge -> left cover edge
      pts.push(
        new THREE.Vector3(halfWOut, dims.h * 0.5 + dy + tilt * 0.6, 0),
        new THREE.Vector3(halfWOut, dims.h * 0.5 + dy, backZOut + 0.006),
        new THREE.Vector3(0, dims.h * 0.5 + dy, backZOut),
        new THREE.Vector3(-halfWOut, dims.h * 0.5 + dy, backZOut + 0.006),
        new THREE.Vector3(-halfWOut, dims.h * 0.5 + dy - tilt * 0.6, 0)
      );
      const cordCurve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
      const cordMesh = new THREE.Mesh(
        new THREE.TubeGeometry(cordCurve, 72, cordR, 8, true),
        bandMat
      );
      cordMesh.castShadow = true;
      bGroup.add(cordMesh);
    }

    // 6. Curved cylindrical 512x1024 Arabic title label hugging the smooth rounded spine organically!
    const isLightFur =
      skin === 'pony_cowhide' || skin === 'pony_zebra' || skin === 'pony_dalmatian';
    const labelTex = createShelfBookSpineLabelTex(book.name, isLightFur);
    const labelGeo = new THREE.CylinderGeometry(
      spineR + 0.0014,
      spineR + 0.0014,
      dims.h * 0.33,
      24,
      1,
      true,
      -Math.PI * 0.31,
      Math.PI * 0.62
    );
    const labelMesh = new THREE.Mesh(
      labelGeo,
      new THREE.MeshStandardMaterial({
        map: labelTex,
        transparent: true,
        roughness: 0.62,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    labelMesh.position.set(0, dims.h * 0.69, spineCenterZ);
    labelMesh.scale.set(1, 1, spineZScale);
    bGroup.add(labelMesh);

    return { group: bGroup, dims };
  };

  const rebuildWallShelfBooks = (allBooks: SahifaBook[], deskIds: string[] = []) => {
    const onDeskSet = new Set(deskIds);
    const shelfTagList: { bk: THREE.Group; book: SahifaBook }[] = [];
    const addShelfBook = (holder: THREE.Group, bk: THREE.Group, book: SahifaBook) => {
      if (onDeskSet.has(book.id)) return;
      holder.add(bk);
      shelfTagList.push({ bk, book });
    };
    while (wallShelfPbrBindings.length > 0) {
      wallShelfPbrBindings.pop()?.dispose();
    }
    while (wallShelfTitleTextures.length > 0) {
      wallShelfTitleTextures.pop()?.dispose();
    }
    while (lowerShelfBooksHolder.children.length > 0) {
      const ch = lowerShelfBooksHolder.children[0];
      lowerShelfBooksHolder.remove(ch);
      disposeObjectSubtree(ch, sharedTextures);
    }
    while (upperShelfBooksHolder.children.length > 0) {
      const ch = upperShelfBooksHolder.children[0];
      upperShelfBooksHolder.remove(ch);
      disposeObjectSubtree(ch, sharedTextures);
    }

    const crafted = allBooks.length > 0 ? allBooks : initialState.books;
    if (crafted.length === 0) return;

    // Distribute ALL user-crafted books evenly across both shelves (upright rows + right-side flat showcase stacks!)
    const splitIdx = Math.ceil(crafted.length * 0.5);
    const lowerUpright = crafted.slice(0, splitIdx);
    const upperUpright = crafted.slice(splitIdx);

    // Lower shelf upright row (left side against brass bookend)
    let curX = -0.662;
    lowerUpright.forEach((book, i) => {
      const { group: bk, dims } = createCraftedShelfBook(book, i);
      if (curX + dims.w <= 0.14) {
        bk.position.set(curX + dims.w * 0.5, 0, 0.21 + ((i % 3) - 1) * 0.008);
        addShelfBook(lowerShelfBooksHolder, bk, book);
        curX += dims.w + 0.008;
      }
    });

    // Lower shelf right horizontal showcase stack (using crafted books from upper half so every crafted skin shines!)
    const lowerFlatList = (upperUpright.length > 0 ? upperUpright : lowerUpright).slice(0, 3);
    let flatY = 0;
    lowerFlatList.forEach((book, i) => {
      const { group: bk, dims } = createCraftedShelfBook(book, splitIdx + i);
      bk.rotation.z = -Math.PI * 0.5;
      bk.rotation.y = i === 0 ? 0.04 : i === 1 ? -0.06 : 0.08;
      bk.position.set(0.38 - dims.h * 0.5, flatY + dims.w * 0.5, 0.22);
      addShelfBook(lowerShelfBooksHolder, bk, book);
      flatY += dims.w + 0.002;
    });

    // Upper shelf upright row (remaining crafted books + subtle leaning final volume)
    let upX = -0.662;
    const upperRow = upperUpright.length > 0 ? upperUpright : crafted;
    upperRow.forEach((book, i) => {
      const { group: bk, dims } = createCraftedShelfBook(book, splitIdx + i);
      if (upX + dims.w <= 0.14) {
        if (i === upperRow.length - 1 && upperRow.length >= 2) {
          bk.rotation.z = 0.2;
          bk.position.set(upX + dims.w * 0.5 + 0.062, 0.006, 0.21);
        } else {
          bk.position.set(upX + dims.w * 0.5, 0, 0.21 + (((i + 1) % 3) - 1) * 0.008);
        }
        addShelfBook(upperShelfBooksHolder, bk, book);
        upX += dims.w + 0.008;
      }
    });

    // Upper shelf right horizontal showcase stack (using crafted books from lower half!)
    const upperFlatList = lowerUpright.slice(0, 2);
    let upFlatY = 0;
    upperFlatList.forEach((book, i) => {
      const { group: bk, dims } = createCraftedShelfBook(book, i);
      bk.rotation.z = -Math.PI * 0.5;
      bk.rotation.y = i === 0 ? -0.04 : 0.05;
      bk.position.set(0.39 - dims.h * 0.5, upFlatY + dims.w * 0.5, 0.22);
      addShelfBook(upperShelfBooksHolder, bk, book);
      upFlatY += dims.w + 0.002;
    });

    tagInteractive(wallShelvesGroup, {
      type: 'wall_shelves',
      label: `رفّا الكتب (${crafted.length} دفاتر مصنوعة) · انقر للتقريب`,
    });
    // كل كتاب على الرف يُسحب إلى الطاولة
    shelfTagList.forEach(({ bk, book }) => {
      tagInteractive(bk, {
        type: 'shelf_book',
        label: `${book.name} · اسحبه إلى الطاولة`,
        bookId: book.id,
      });
    });
  };

  rebuildWallShelfBooks(initialState.books);
  interactables.push(wallShelvesGroup);

  // =========================================================================
  // 3. CENTER-LEFT BOOK STATION + FOLDABLE FULL-GRAIN LEATHER RING BINDER
  //    (Double-hinge spine + FULL-HEIGHT fold-in small leather flap -> THEN cover folds over!)
  // =========================================================================
  const STATION_POS = new THREE.Vector3(-0.62, 0.0, 0.24);
  const STATION_ROT_Y = 0.045;

  // Subtle glowing warm gold station drop-zone indicator (visible ONLY while dragging a leather book!)
  const stationDropRingMat = new THREE.MeshBasicMaterial({
    color: 0xe3b868,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const stationDropRing = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.01, 48),
    stationDropRingMat
  );
  stationDropRing.rotation.x = -Math.PI / 2;
  stationDropRing.position.set(STATION_POS.x, 0.012, STATION_POS.z);
  stationDropRing.visible = false;
  root.add(stationDropRing);

  const binderGroup = new THREE.Group();
  binderGroup.position.copy(STATION_POS);
  binderGroup.rotation.y = STATION_ROT_Y;
  root.add(binderGroup);

  // Inner shift container so the binder stays visually centered when folded shut vs open flat
  const binderRigCenter = new THREE.Group();
  binderGroup.add(binderRigCenter);

  // Supple Oiled Full-Grain Calfskin Leather Material (continuous seamless sheet, zero stretched bands!)
  const leatherAtlasMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.02,
    ior: 1.46,
    specularIntensity: 0.54,
    normalScale: new THREE.Vector2(0.4, 0.4),
    clearcoat: 0.15,
    clearcoatRoughness: 0.5,
    sheen: 0.46,
    sheenColor: new THREE.Color(0xa6744f),
    sheenRoughness: 0.58,
  });
  // Interior leather: exact same hide grain as exterior, slightly lighter & desaturated!
  const leatherSuedeUndersideMat = new THREE.MeshPhysicalMaterial({
    color: 0x6b5649,
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.48,
    sheenColor: new THREE.Color(0xc8bfb5),
    sheenRoughness: 0.82,
  });
  pbrBindings.push(
    bindBakedLeatherBinderAtlas(leatherAtlasMat, anisotropy, onTextureReady, leatherSuedeUndersideMat)
  );

  const leatherUpperPocketMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.6,
    metalness: 0.02,
    ior: 1.46,
    specularIntensity: 0.52,
    normalScale: new THREE.Vector2(0.46, 0.46),
    clearcoat: 0.14,
    clearcoatRoughness: 0.52,
    sheen: 0.42,
    sheenColor: new THREE.Color(0x966644),
    sheenRoughness: 0.58,
  });
  pbrBindings.push(
    bindAtlasLeatherPocketPBR(leatherUpperPocketMat, {
      variant: 'upperPocket',
      anisotropy,
      onReady: onTextureReady,
    })
  );

  const leatherLowerPocketMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.02,
    ior: 1.46,
    specularIntensity: 0.52,
    normalScale: new THREE.Vector2(0.46, 0.46),
    clearcoat: 0.14,
    clearcoatRoughness: 0.52,
    sheen: 0.42,
    sheenColor: new THREE.Color(0x9a6a47),
    sheenRoughness: 0.58,
  });
  pbrBindings.push(
    bindAtlasLeatherPocketPBR(leatherLowerPocketMat, {
      variant: 'lowerPocket',
      anisotropy,
      onReady: onTextureReady,
    })
  );

  const binderWingW = 0.94;
  const binderD = 1.48;
  const binderThick = 0.02; // Thin, supple genuine leather thickness (not thick rigid cardboard!)
  const spineArcLen = 0.295; // Continuous curving leather spine clearing full 6-ring steel mechanism + folded flap
  const flapArcLen = 0.205; // Continuous curving right edge clearing 100-sheet cotton pad
  const smallFlapW = 0.34; // Full-height rounded supple fold-in flap

  // 3A. SINGLE CONTINUOUS MORPHABLE SUPPLE LEATHER SHEET (Gently rounded corners + organic drape!)
  const suppleBinderShell = createSuppleBinderShellGeometry({
    leftWingW: binderWingW,
    spineArcLen,
    rightWingW: binderWingW,
    flapArcLen,
    flapTabW: smallFlapW,
    depth: binderD,
    shellThick: binderThick,
    cornerRadius: 0.088,
  });
  const suppleBinderMesh = new THREE.Mesh(suppleBinderShell.geo, [
    leatherAtlasMat,
    leatherSuedeUndersideMat,
  ]);
  suppleBinderMesh.castShadow = true;
  suppleBinderMesh.receiveShadow = true;
  suppleBinderMesh.frustumCulled = false;
  binderRigCenter.add(suppleBinderMesh);

  // 3B. RIGHT FULL-HEIGHT SOFT FLAP HARDWARE ANCHOR (tracks continuous leather bend frame)
  const strapFlapPivot = new THREE.Group();
  binderRigCenter.add(strapFlapPivot);

  // Dual Satin Antique-Gunmetal Snap Studs along the Soft Rounded Flap
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x2e2823,
    metalness: 0.84,
    roughness: 0.28,
  });
  for (const sz of [-0.46, 0.46]) {
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.01, 16), gunmetalMat);
    stud.position.set(smallFlapW * 0.66, binderThick * 0.5 + 0.005, sz);
    strapFlapPivot.add(stud);
  }

  // 3C. LEFT SOFT INTERIOR POCKET ANCHOR (tracks continuous spine roll — ZERO pencils!)
  const binderLeftPivot = new THREE.Group();
  binderRigCenter.add(binderLeftPivot);

  // Sleek slim stitched calfskin interior pockets (low profile so turned left pages ALWAYS rest cleanly on top!)
  const upperPocket = new THREE.Mesh(
    new RoundedBoxGeometry(0.54, 0.0046, 0.54, 3, 0.0022),
    leatherUpperPocketMat
  );
  upperPocket.position.set(-0.49, binderThick * 0.5 + 0.0023, -0.35);
  upperPocket.castShadow = true;
  upperPocket.receiveShadow = true;
  binderLeftPivot.add(upperPocket);

  const cardPeek = new THREE.Mesh(
    new RoundedBoxGeometry(0.18, 0.0022, 0.24, 2, 0.001),
    new THREE.MeshStandardMaterial({ color: 0xf4efe5, roughness: 0.86 })
  );
  cardPeek.position.set(-0.29, binderThick * 0.5 + 0.0056, -0.35);
  binderLeftPivot.add(cardPeek);

  const lowerPocket = new THREE.Mesh(
    new RoundedBoxGeometry(0.6, 0.0052, 0.68, 3, 0.0025),
    leatherLowerPocketMat
  );
  lowerPocket.position.set(-0.48, binderThick * 0.5 + 0.0026, 0.31);
  lowerPocket.castShadow = true;
  lowerPocket.receiveShadow = true;
  binderLeftPivot.add(lowerPocket);

  // 3D. ARTISAN HAND-SEWN WAXED-LINEN THREAD BINDING («تجليد يدوي بالخيط» — ZERO METAL RINGS!)
  //     Twisted waxed-linen center cord, pamphlet signature stitches, delicate center knot + loose thread tails,
  //     and woven silk top/bottom headbands seated tightly inside the open paper gutter.
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2c8d0,
    metalness: 0.98,
    roughness: 0.14,
    anisotropy: 0.35,
    clearcoat: 0.0,
    envMapIntensity: 1.1,
  });

  const buildTwistedCordBumpTex = (): THREE.DataTexture => {
    const w = 64;
    const h = 128;
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // Diagonal 3-ply twisted linen cord plies
        const phase = (x / w) * Math.PI * 6 + (y / h) * Math.PI * 22;
        const twist = 0.5 + 0.38 * Math.sin(phase) + 0.12 * Math.sin(phase * 2.0 + 0.8);
        const v = Math.max(0, Math.min(255, Math.round(twist * 255)));
        const idx = (y * w + x) * 4;
        data[idx] = v;
        data[idx + 1] = v;
        data[idx + 2] = v;
        data[idx + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 16);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.min(8, anisotropy);
    tex.needsUpdate = true;
    sharedTextures.add(tex);
    return tex;
  };
  const twistedCordBumpTex = buildTwistedCordBumpTex();

  // Warm archival waxed-linen binding thread (classic natural ecru-hemp cord with tactile ply twist)
  const waxedThreadMat = new THREE.MeshStandardMaterial({
    color: 0xd9c7a6,
    roughness: 0.76,
    metalness: 0.0,
    bumpMap: twistedCordBumpTex,
    bumpScale: 0.0042,
  });
  // Subtle dark saddle-leather elastic center cord anchored under the sewn signatures (Traveler's journal spine cord)
  const spineCenterCordMat = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    roughness: 0.82,
    metalness: 0.0,
    bumpMap: twistedCordBumpTex,
    bumpScale: 0.0035,
  });
  // Woven silk headband & needle-hole shadow material
  const headbandSilkMat = new THREE.MeshStandardMaterial({
    color: 0x6b201e,
    roughness: 0.72,
    metalness: 0.04,
  });
  const needleHoleMat = new THREE.MeshStandardMaterial({
    color: 0x1c140e,
    roughness: 0.94,
    metalness: 0.0,
  });

  // Tight sewn-book gutter coordinates (pages meet closely at the center fold crease!)
  const padW = BINDER_PAD_W;
  const padD = BINDER_PAD_D;
  const padH = 0.062; // ~100 sheets thick
  const pageHingeX = 0.0045;
  const leftPadHingeX = -0.0045;

  // Center spine leather-cord anchor & silk headbands (stationary inside the leather cover trough)
  const spineBaseGroup = new THREE.Group();
  binderRigCenter.add(spineBaseGroup);

  const outerSpineCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, binderThick + 0.006, -binderD * 0.48),
    new THREE.Vector3(0, binderThick + 0.01, 0),
    new THREE.Vector3(0, binderThick + 0.006, binderD * 0.48),
  ]);
  const outerSpineCord = new THREE.Mesh(
    new THREE.TubeGeometry(outerSpineCordCurve, 40, 0.0052, 8, false),
    spineCenterCordMat
  );
  outerSpineCord.castShadow = true;
  outerSpineCord.receiveShadow = true;
  spineBaseGroup.add(outerSpineCord);

  // Subtle hand-woven silk headbands peeking cleanly at top & bottom ends of the sewn signature block
  const headbandGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.024, 16, 1, false, 0, Math.PI);
  headbandGeo.rotateZ(Math.PI / 2);
  for (const signZ of [-1, 1]) {
    const band = new THREE.Mesh(headbandGeo, headbandSilkMat);
    band.position.set(0, binderThick + 0.012, signZ * (padD * 0.5 + 0.002));
    band.scale.set(1.35, 0.85, 1.0);
    spineBaseGroup.add(band);
  }

  // Live Gutter-Following Hand-Sewn Waxed-Linen Thread Group (hugs the active center crease across all 100 sheets!)
  const sewnThreadGroup = new THREE.Group();
  binderRigCenter.add(sewnThreadGroup);

  // 3 long crisp pamphlet-stitch thread runs along the center fold crease (top, middle, bottom passes)
  const stitchSpans: [number, number][] = [
    [-0.47, -0.25],
    [-0.25, -0.03],
    [0.03, 0.25],
    [0.25, 0.47],
  ];
  for (const [zA, zB] of stitchSpans) {
    const midZ = (zA + zB) * 0.5;
    const segCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.0022, zA),
      new THREE.Vector3(0.0004, 0.0034, zA + (zB - zA) * 0.2),
      new THREE.Vector3(0, 0.0044, midZ),
      new THREE.Vector3(-0.0004, 0.0034, zB - (zB - zA) * 0.2),
      new THREE.Vector3(0, -0.0022, zB),
    ]);
    const stitchMesh = new THREE.Mesh(
      new THREE.TubeGeometry(segCurve, 48, 0.0032, 8, false),
      waxedThreadMat
    );
    stitchMesh.castShadow = true;
    stitchMesh.receiveShadow = true;
    sewnThreadGroup.add(stitchMesh);
  }

  // Subtle recessed needle-eye stations along the center crease where the linen thread dives into the signature
  const stitchStationZs = [-0.47, -0.25, -0.03, 0.03, 0.25, 0.47];
  const needleHoleGeo = new THREE.CylinderGeometry(0.0034, 0.0034, 0.002, 12);
  const needleHoleInst = new THREE.InstancedMesh(needleHoleGeo, needleHoleMat, stitchStationZs.length);
  needleHoleInst.frustumCulled = false;
  const _instDummy = new THREE.Object3D();
  stitchStationZs.forEach((sz, idx) => {
    _instDummy.position.set(0, 0.0002, sz);
    _instDummy.rotation.set(0, 0, 0);
    _instDummy.scale.set(1, 1, 1);
    _instDummy.updateMatrix();
    needleHoleInst.setMatrixAt(idx, _instDummy.matrix);
  });
  needleHoleInst.instanceMatrix.needsUpdate = true;
  needleHoleInst.computeBoundingSphere();
  sewnThreadGroup.add(needleHoleInst);

  // Hand-tied waxed-linen center square knot + two delicate resting thread tails right at z = 0
  const centerKnot = new THREE.Mesh(new THREE.TorusGeometry(0.0052, 0.0029, 8, 28), waxedThreadMat);
  centerKnot.rotation.x = Math.PI * 0.46;
  centerKnot.rotation.y = 0.22;
  centerKnot.position.set(0, 0.0052, 0);
  centerKnot.castShadow = true;
  sewnThreadGroup.add(centerKnot);

  const tailACurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0052, 0.001),
    new THREE.Vector3(0.009, 0.0044, 0.022),
    new THREE.Vector3(0.005, 0.0034, 0.056),
    new THREE.Vector3(0.014, 0.003, 0.088),
  ]);
  const tailBCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0052, -0.001),
    new THREE.Vector3(-0.008, 0.0043, -0.024),
    new THREE.Vector3(-0.003, 0.0034, -0.052),
    new THREE.Vector3(-0.011, 0.003, -0.078),
  ]);
  for (const tailCurve of [tailACurve, tailBCurve]) {
    const tailMesh = new THREE.Mesh(
      new THREE.TubeGeometry(tailCurve, 40, 0.0021, 8, false),
      waxedThreadMat
    );
    tailMesh.castShadow = true;
    sewnThreadGroup.add(tailMesh);
  }

  // ~100-Sheet Sculpted Curved Hand-Sewn Cotton Paper Pad (zero metal rings, natural book-fold arch!)
  const binderSpineLinerMat = new THREE.MeshStandardMaterial({ color: 0xe9e1d2, roughness: 0.92 });
  const padBlockCtrl = createCurvedBookBlockGeometry(padW, padD, 1, 64, 8);
  const padBlock = new THREE.Mesh(padBlockCtrl.geo, [
    pageEdgesMat,
    binderSpineLinerMat,
    new THREE.MeshStandardMaterial({ color: 0xfaf9f8, roughness: 0.84 }),
    new THREE.MeshStandardMaterial({ color: 0xeee8da, roughness: 0.88 }),
  ]);
  const binderPadBaseY = binderThick + 0.01;
  padBlock.position.set(pageHingeX, binderPadBaseY, 0);
  padBlock.castShadow = true;
  padBlock.receiveShadow = true;
  padBlock.frustumCulled = false;
  binderRigCenter.add(padBlock);

  const binderDrapeMatLight = new THREE.MeshStandardMaterial({
    color: 0xf6f0e5,
    roughness: 0.87,
    side: THREE.DoubleSide,
  });
  const binderDrapeMatShade = new THREE.MeshStandardMaterial({
    color: 0xe7ddcc,
    roughness: 0.91,
    side: THREE.DoubleSide,
  });
  pbrBindings.push(bindPaperFiberRelief(binderDrapeMatLight, anisotropy, onTextureReady));
  pbrBindings.push(bindPaperFiberRelief(binderDrapeMatShade, anisotropy, onTextureReady));

  // Count-accurate fanned upper paper sheets on the RIGHT stack (thins down cleanly as you approach sheet 100!)
  const MAX_BINDER_RIGHT_LAYERS = 5;
  const BINDER_LAYER_NU = 48;
  const BINDER_LAYER_NV = 12;
  const binderRightLayers: { geo: THREE.BufferGeometry; mesh: THREE.Mesh }[] = [];
  for (let k = 0; k < MAX_BINDER_RIGHT_LAYERS; k++) {
    const geo = createCurvedPageGridGeometry(BINDER_LAYER_NU, BINDER_LAYER_NV);
    const mesh = new THREE.Mesh(geo, k % 2 === 0 ? binderDrapeMatShade : binderDrapeMatLight);
    mesh.position.set(pageHingeX, 0, 0);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    binderRigCenter.add(mesh);
    binderRightLayers.push({ geo, mesh });
  }

  let binderFoldCur = 0;
  let binderFoldTarget = 0;
  let binderCurrentSheet = 1;
  let binderDisplayRightSheet = 1;
  let binderCurRightBlockH = padH;
  let binderCurLeftBlockH = 0.0028;
  let binderCurRightLift = 0.01;
  let binderCurLeftLift = 0.0024;
  let currentBinderRightTopY = binderPadBaseY + padH + 0.01;
  let currentBinderLeftTopY = binderPadBaseY + 0.012;

  // High-resolution 2x Texel-Density Hand-Sewn Page Slot
  const binderTexelSlot = new PureTexelCanvasSlot({
    initialWidth: isIPadOrMobile ? 1024 : 1536,
    aspect: padW / padD,
    minWidth: 1024,
    maxWidthDesktop: 2048,
    maxWidthMobile: 1400,
    anisotropy,
    draw: (canvas) =>
      drawBinderPageToCanvas(
        canvas,
        latestActiveBook,
        latestSelectedDate,
        binderDisplayRightSheet,
        100
      ),
  });

  // Dedicated canvas texture for the actively turning front page (so outgoing sheet stays visible while lifting!)
  const turningFrontCanvas = document.createElement('canvas');
  turningFrontCanvas.width = isIPadOrMobile ? 1024 : 1536;
  turningFrontCanvas.height = Math.round(turningFrontCanvas.width / (padW / padD));
  drawBinderPageToCanvas(turningFrontCanvas, latestActiveBook, latestSelectedDate, 1, 100);
  const turningFrontTex = new THREE.CanvasTexture(turningFrontCanvas);
  turningFrontTex.colorSpace = THREE.SRGBColorSpace;
  turningFrontTex.anisotropy = Math.min(16, anisotropy);
  turningFrontTex.needsUpdate = true;

  // High-resolution Dynamic Left Turned-Page Canvas Texture (clean hand-sewn gutter + live turned sheet count!)
  const leftBinderCanvas = document.createElement('canvas');
  leftBinderCanvas.width = isIPadOrMobile ? 1024 : 1536;
  leftBinderCanvas.height = Math.round(leftBinderCanvas.width / (padW / padD));
  drawBinderLeftTurnedPageToCanvas(leftBinderCanvas, latestActiveBook, 1, 100);
  const leftBinderDynamicTex = new THREE.CanvasTexture(leftBinderCanvas);
  leftBinderDynamicTex.colorSpace = THREE.SRGBColorSpace;
  leftBinderDynamicTex.anisotropy = Math.min(16, anisotropy);
  leftBinderDynamicTex.needsUpdate = true;

  const pageNu = 64;
  const pageNv = 24;
  const binderArch = 0.56;
  const binderThrowUp = 0.006;

  const restingPageGeo = createCurvedPageGridGeometry(pageNu, pageNv);
  const binderPageMat = new THREE.MeshStandardMaterial({
    map: binderTexelSlot.texture,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  pbrBindings.push(bindPaperFiberRelief(binderPageMat, anisotropy, onTextureReady));

  const binderTurningFrontMat = new THREE.MeshStandardMaterial({
    map: turningFrontTex,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
  pbrBindings.push(bindPaperFiberRelief(binderTurningFrontMat, anisotropy, onTextureReady));

  // Clean unpunched reverse ruled paper texture for hand-sewn turning pages
  const binderBackTex = createReverseRuledPaperTexture(anisotropy, false);
  sharedTextures.add(binderBackTex);
  const binderBackMat = new THREE.MeshStandardMaterial({
    map: binderBackTex,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.BackSide,
  });
  const binderLeftSurfaceMat = new THREE.MeshStandardMaterial({
    map: leftBinderDynamicTex,
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  pbrBindings.push(bindPaperFiberRelief(binderLeftSurfaceMat, anisotropy, onTextureReady));

  const binderPageMesh = new THREE.Mesh(restingPageGeo, binderPageMat);
  binderPageMesh.position.set(pageHingeX, 0, 0);
  binderPageMesh.receiveShadow = true;
  binderPageMesh.castShadow = false;
  binderPageMesh.frustumCulled = false;
  binderRigCenter.add(binderPageMesh);

  // Persistent Count-Accurate Left Turned-Pages Stack Group (tight against the sewn center thread crease!)
  const leftTurnedGroup = new THREE.Group();
  leftTurnedGroup.position.set(leftPadHingeX, 0, 0);
  leftTurnedGroup.visible = false;
  binderRigCenter.add(leftTurnedGroup);

  const leftPadBlockCtrl = createCurvedBookBlockGeometry(padW, padD, -1, 64, 8);
  const leftPadBlockMesh = new THREE.Mesh(leftPadBlockCtrl.geo, [
    pageEdgesMat,
    binderSpineLinerMat,
    new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.86 }),
    new THREE.MeshStandardMaterial({ color: 0xeee8da, roughness: 0.88 }),
  ]);
  leftPadBlockMesh.position.set(0, binderPadBaseY, 0);
  leftPadBlockMesh.castShadow = true;
  leftPadBlockMesh.receiveShadow = true;
  leftPadBlockMesh.frustumCulled = false;
  leftPadBlockMesh.visible = false;
  leftTurnedGroup.add(leftPadBlockMesh);

  // 12 individual physically-stacked turned paper sheet layers so every flip visibly adds a countable sheet!
  const MAX_BINDER_LEFT_LAYERS = 12;
  const binderLeftLayers: { geo: THREE.BufferGeometry; mesh: THREE.Mesh }[] = [];
  for (let k = 0; k < MAX_BINDER_LEFT_LAYERS; k++) {
    const geo = createCurvedPageGridGeometry(BINDER_LAYER_NU, BINDER_LAYER_NV);
    const mesh = new THREE.Mesh(geo, k % 2 === 0 ? binderDrapeMatShade : binderDrapeMatLight);
    mesh.position.set(0, 0, 0);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    mesh.visible = false;
    leftTurnedGroup.add(mesh);
    binderLeftLayers.push({ geo, mesh });
  }

  const leftBinderPageGeo = createCurvedPageGridGeometry(pageNu, pageNv);
  const leftBinderPageMesh = new THREE.Mesh(leftBinderPageGeo, binderLeftSurfaceMat);
  leftBinderPageMesh.position.set(0, 0, 0);
  leftBinderPageMesh.receiveShadow = true;
  leftBinderPageMesh.castShadow = false;
  leftBinderPageMesh.frustumCulled = false;
  leftBinderPageMesh.visible = false;
  leftTurnedGroup.add(leftBinderPageMesh);

  const redrawBinderSheetCanvases = (
    rightSheetNum: number,
    leftTurnedCount = Math.max(0, rightSheetNum - 1)
  ) => {
    binderDisplayRightSheet = rightSheetNum;
    binderTexelSlot.redrawContent();
    if (leftTurnedCount > 0) {
      drawBinderLeftTurnedPageToCanvas(leftBinderCanvas, latestActiveBook, leftTurnedCount, 100);
      leftBinderDynamicTex.needsUpdate = true;
    }
  };

  const _gutterProbeSample: SewnProfileSample = { bottomY: 0, topY: 0, shingleTopX: 0 };

  const syncBinderPadBlock = (rightSheetNum: number, leftTurnedOverride?: number) => {
    const turnedCount =
      typeof leftTurnedOverride === 'number'
        ? Math.max(0, leftTurnedOverride)
        : Math.max(0, rightSheetNum - 1);
    const remainingCount = Math.max(0, 100 - rightSheetNum);
    const remFrac = Math.max(0.02, remainingCount / 99);
    const turnedFrac = THREE.MathUtils.clamp(turnedCount / 99, 0, 0.92);
    const curPadH = Math.max(0.0028, padH * remFrac);
    const padBaseY = binderPadBaseY;

    // Right side: curved remaining stack + visible thinning fanned upper sheets
    padBlock.visible = remainingCount >= 1;
    padBlock.position.y = padBaseY;
    padBlockCtrl.updateBlock(curPadH, padH, binderArch, binderThrowUp);

    const visibleRightLayers = Math.min(MAX_BINDER_RIGHT_LAYERS, remainingCount);
    const rightStepLift = 0.0024;
    for (let k = 0; k < MAX_BINDER_RIGHT_LAYERS; k++) {
      const layer = binderRightLayers[k];
      layer.mesh.visible = k < visibleRightLayers;
      if (layer.mesh.visible) {
        const frac = (k + 1) / (visibleRightLayers + 1);
        const stagger = (visibleRightLayers - k) * 0.0018;
        shapeRestingSewnSheet(
          layer.geo,
          BINDER_LAYER_NU,
          BINDER_LAYER_NV,
          padW + stagger,
          padD,
          1,
          padBaseY,
          curPadH,
          padH,
          binderArch,
          binderThrowUp,
          rightStepLift * (k + 1),
          0.002 + frac * 0.0056
        );
      }
    }

    const rightTopLift = 0.0036 + visibleRightLayers * rightStepLift;
    shapeRestingSewnSheet(
      restingPageGeo,
      pageNu,
      pageNv,
      padW,
      padD,
      1,
      padBaseY,
      curPadH,
      padH,
      binderArch,
      binderThrowUp,
      rightTopLift,
      0.0036 + Math.min(1, remainingCount / 10) * 0.0052
    );
    binderCurRightBlockH = curPadH;
    binderCurRightLift = rightTopLift;
    currentBinderRightTopY = padBaseY + curPadH + rightTopLift + 0.004;

    evalSewnBookProfile(0, curPadH, padH, binderArch, binderThrowUp, _gutterProbeSample);
    const rightGutterCreaseY = padBaseY + _gutterProbeSample.topY + 0.0012 + rightTopLift * 0.2;
    let leftGutterCreaseY = rightGutterCreaseY;

    // Left side: COUNT-ACCURATE stacked turned sheets seated cleanly ABOVE the slim interior leather pockets!
    const coverStageNow = THREE.MathUtils.clamp((binderFoldCur - 0.44) / 0.56, 0, 1);
    const showLeftTurned = turnedCount > 0 && coverStageNow < 0.86;
    leftTurnedGroup.visible = showLeftTurned;
    leftBinderPageMesh.visible = showLeftTurned;

    if (showLeftTurned) {
      const showSolidLeftBlock = turnedCount >= 4;
      leftPadBlockMesh.visible = showSolidLeftBlock;
      leftPadBlockMesh.position.y = padBaseY;
      const leftBlockH = showSolidLeftBlock
        ? Math.max(0.004, padH * Math.max(0.065, turnedFrac))
        : 0.0028;
      if (showSolidLeftBlock) {
        leftPadBlockCtrl.updateBlock(leftBlockH, padH, binderArch, binderThrowUp);
      }

      const visibleLeftLayers = Math.min(MAX_BINDER_LEFT_LAYERS, Math.max(0, turnedCount - 1));
      const leftStepLift = 0.0024;
      for (let k = 0; k < MAX_BINDER_LEFT_LAYERS; k++) {
        const layer = binderLeftLayers[k];
        layer.mesh.visible = k < visibleLeftLayers;
        if (layer.mesh.visible) {
          const frac = (k + 1) / (visibleLeftLayers + 1);
          const stagger =
            (visibleLeftLayers - k) * 0.0028 + Math.sin(k * 2.35) * 0.0014;
          shapeRestingSewnSheet(
            layer.geo,
            BINDER_LAYER_NU,
            BINDER_LAYER_NV,
            padW + stagger,
            padD,
            -1,
            padBaseY,
            leftBlockH,
            padH,
            binderArch,
            binderThrowUp,
            leftStepLift * (k + 1),
            0.0022 + frac * 0.0072
          );
        }
      }

      const leftTopLift = 0.0036 + visibleLeftLayers * leftStepLift;
      shapeRestingSewnSheet(
        leftBinderPageGeo,
        pageNu,
        pageNv,
        padW,
        padD,
        -1,
        padBaseY,
        leftBlockH,
        padH,
        binderArch,
        binderThrowUp,
        leftTopLift,
        0.0034 + Math.min(1, turnedCount / 12) * 0.0072
      );
      binderCurLeftBlockH = leftBlockH;
      binderCurLeftLift = leftTopLift;
      currentBinderLeftTopY = padBaseY + leftBlockH + leftTopLift + 0.004;
      evalSewnBookProfile(0, leftBlockH, padH, binderArch, binderThrowUp, _gutterProbeSample);
      leftGutterCreaseY = padBaseY + _gutterProbeSample.topY + 0.0012 + leftTopLift * 0.2;
    } else {
      leftPadBlockMesh.visible = false;
      for (let k = 0; k < MAX_BINDER_LEFT_LAYERS; k++) {
        binderLeftLayers[k].mesh.visible = false;
      }
      binderCurLeftBlockH = 0.0028;
      binderCurLeftLift = 0.0026;
      currentBinderLeftTopY = padBaseY + 0.006;
    }

    // Seat the hand-sewn waxed-linen thread snugly right inside the live center gutter valley!
    const activeCreaseY = showLeftTurned
      ? Math.max(rightGutterCreaseY, leftGutterCreaseY) - 0.001
      : rightGutterCreaseY - 0.001;
    sewnThreadGroup.position.set(0, activeCreaseY, 0);
    sewnThreadGroup.visible = coverStageNow < 0.72;

    redrawBinderSheetCanvases(rightSheetNum, turnedCount);
  };
  syncBinderPadBlock(1);

  const turningPageGeo = createCurvedPageGridGeometry(pageNu, pageNv);
  shapeSewnTurningBinderSheet(
    turningPageGeo,
    pageNu,
    pageNv,
    padW,
    padD,
    binderPadBaseY,
    binderCurRightBlockH,
    binderCurLeftBlockH,
    padH,
    binderArch,
    binderThrowUp,
    binderCurRightLift,
    binderCurLeftLift,
    0,
    0
  );
  // Two-sided turning page (FrontSide outgoing sheet + BackSide clean unpunched reverse ruled page -> ZERO mirrored Arabic!)
  const turningPageMesh = new THREE.Group();
  const turningPageFront = new THREE.Mesh(turningPageGeo, binderTurningFrontMat);
  turningPageFront.castShadow = true;
  turningPageFront.receiveShadow = true;
  turningPageFront.frustumCulled = false;
  const turningPageBack = new THREE.Mesh(turningPageGeo, binderBackMat);
  turningPageBack.receiveShadow = true;
  turningPageBack.frustumCulled = false;
  turningPageMesh.add(turningPageFront, turningPageBack);
  turningPageMesh.position.set(0, 0, 0);
  turningPageMesh.visible = false;
  binderRigCenter.add(turningPageMesh);

  // Stitched Right Leather Pen Loop + Metallic Brushed Pen
  const penLoop = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.028, 0.14, 3, 0.006), leatherLowerPocketMat);
  penLoop.position.set(binderWingW - 0.01, binderThick + 0.016, -0.44);
  binderRigCenter.add(penLoop);

  const sidePen = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 16), chromeMat);
  sidePen.rotation.x = Math.PI / 2;
  sidePen.position.set(binderWingW - 0.02, binderThick + 0.028, -0.42);
  binderRigCenter.add(sidePen);

  // Continuous Supple 2-Stage Soft Leather Folding Kinematics:
  // Stage 1 (0.00 -> 0.48): Right full-height soft leather flap curls smoothly up & inward over the 100 sheets!
  // Stage 2 (0.44 -> 1.00): Continuous leather spine rolls softly & drapes the left cover over the folded flap!
  const applyBinderFold = (f: number) => {
    const fold = THREE.MathUtils.clamp(f, 0, 1);
    binderFoldCur = fold;

    const flapStage = THREE.MathUtils.clamp(fold / 0.48, 0, 1);
    const flapEase = flapStage < 0.5 ? 2 * flapStage * flapStage : 1 - Math.pow(-2 * flapStage + 2, 2) / 2;

    const coverStage = THREE.MathUtils.clamp((fold - 0.44) / 0.56, 0, 1);
    const coverEase =
      coverStage < 0.5 ? 2 * coverStage * coverStage : 1 - Math.pow(-2 * coverStage + 2, 2) / 2;

    suppleBinderShell.updateMorph(flapEase, coverEase);

    const flapPose = suppleBinderShell.getRightFlapAnchor(flapEase);
    strapFlapPivot.position.set(flapPose.x, flapPose.y, 0);
    strapFlapPivot.rotation.z = flapPose.rotZ;

    const leftPose = suppleBinderShell.getLeftWingAnchor(coverEase);
    binderLeftPivot.position.set(leftPose.x, leftPose.y, 0);
    binderLeftPivot.rotation.z = leftPose.rotZ;

    // Left turned sheets fold smoothly WITH the left leather cover (zero sudden pop-out!)
    const showLeftNow = binderCurrentSheet > 1 && coverStage < 0.86;
    if (leftTurnedGroup.visible !== showLeftNow) {
      syncBinderPadBlock(binderCurrentSheet);
    }
    sewnThreadGroup.visible = coverStage < 0.72;
    if (leftTurnedGroup.visible) {
      leftTurnedGroup.rotation.z = -coverEase * Math.PI * 0.92;
      leftTurnedGroup.position.y = coverEase * 0.024;
    }

    // Keep binder centered visually between open flat spread and folded closed soft leather cover
    binderRigCenter.position.x = -0.02 - 0.44 * coverEase;
  };
  applyBinderFold(0);

  tagInteractive(binderGroup, {
    type: 'notebook',
    bookId: activeBook.id,
    label: `دفتر المكتب البني (١٠٠ ورقة) · اسحبه أو انقر لتقليب الصفحة أو طي الغلاف`,
  });
  interactables.push(binderGroup);

  // =========================================================================
  // 4. CENTER-RIGHT HERO: PHOTOGRAPHIC MATTE-CHARCOAL RIBBED CALENDAR FOLIO
  // =========================================================================
  const folioGroup = new THREE.Group();
  folioGroup.position.set(0.68, 0.0, 0.08);
  root.add(folioGroup);

  const folioW = 1.62;
  const folioD = 1.66;
  const folioThick = 0.028;
  const calStackH = 0.044;

  const ribbedFolioMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.06,
    normalScale: new THREE.Vector2(0.85, 0.85),
    clearcoat: 0.1,
    clearcoatRoughness: 0.48,
  });
  pbrBindings.push(bindRibbedFolioPhotoPBR(ribbedFolioMat, anisotropy, onTextureReady));

  const folioBack = new THREE.Mesh(
    new RoundedBoxGeometry(folioW, folioThick, folioD, 3, 0.009),
    ribbedFolioMat
  );
  folioBack.position.set(folioW / 2, folioThick / 2, 0);
  folioBack.castShadow = true;
  folioBack.receiveShadow = true;
  folioGroup.add(folioBack);

  // Micro-striated stacked paper block inside portfolio
  const calBlock = new THREE.Mesh(new THREE.BoxGeometry(folioW - 0.08, calStackH, folioD - 0.08), [
    pageEdgesMat,
    pageEdgesMat,
    new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0xeee8da, roughness: 0.9 }),
    pageEdgesMat,
    pageEdgesMat,
  ]);
  calBlock.position.set(folioW / 2 + 0.01, folioThick + calStackH / 2, 0);
  calBlock.castShadow = true;
  calBlock.receiveShadow = true;
  folioGroup.add(calBlock);

  // 3-Layer Pure 2x Texel-Density Calendar Sheet Slot
  const calTexelSlot = new PureTexelCanvasSlot({
    initialWidth: isIPadOrMobile ? 768 : 1024,
    aspect: (folioW - 0.095) / (folioD - 0.095),
    minWidth: 640,
    maxWidthDesktop: 2048,
    maxWidthMobile: 1400,
    anisotropy,
    draw: (canvas) =>
      drawCalendarToCanvas(canvas, latestState, latestViewYear, latestViewMonth, latestSelectedDate),
  });

  const calSheetMat = new THREE.MeshStandardMaterial({
    map: calTexelSlot.texture,
    roughness: 0.86,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  pbrBindings.push(bindPaperFiberRelief(calSheetMat, anisotropy, onTextureReady));

  const calSheet = new THREE.Mesh(
    new THREE.PlaneGeometry(folioW - 0.095, folioD - 0.095),
    calSheetMat
  );
  calSheet.rotation.x = -Math.PI / 2;
  calSheet.position.set(folioW / 2 + 0.01, folioThick + calStackH + 0.0018, 0);
  calSheet.receiveShadow = true;
  folioGroup.add(calSheet);

  // Redraw both 3-layer paper slots cleanly once Layer 1 photographic cotton paper finishes loading
  preloadCottonPaperLayer(() => {
    binderTexelSlot.redrawContent();
    calTexelSlot.redrawContent();
    onTextureReady();
  });

  const folioSpine = new THREE.Mesh(
    new RoundedBoxGeometry(0.055, folioThick * 2 + calStackH + 0.01, folioD + 0.004, 3, 0.01),
    ribbedFolioMat
  );
  folioSpine.position.set(0.01, (folioThick * 2 + calStackH) / 2, 0);
  folioSpine.castShadow = true;
  folioGroup.add(folioSpine);

  const folioPivot = new THREE.Group();
  folioPivot.position.set(folioW / 2, folioThick + calStackH + 0.014, -folioD / 2);
  folioGroup.add(folioPivot);

  const folioFrontCover = new THREE.Mesh(
    new RoundedBoxGeometry(folioW, folioThick, folioD, 3, 0.009),
    ribbedFolioMat
  );
  folioFrontCover.position.set(0, folioThick / 2, folioD / 2);
  folioFrontCover.castShadow = true;
  folioFrontCover.receiveShadow = true;
  folioPivot.add(folioFrontCover);

  const folioInsideLining = new THREE.Mesh(
    new THREE.PlaneGeometry(folioW - 0.08, folioD - 0.08),
    new THREE.MeshStandardMaterial({
      color: 0x2c2824,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  folioInsideLining.rotation.x = Math.PI / 2;
  folioInsideLining.position.set(0, -0.0015, folioD / 2);
  folioPivot.add(folioInsideLining);

  tagInteractive(folioGroup, {
    type: 'calendar',
    label: 'ملف التقويم الشهري · انقر لفتحه أو تحرير الخطط والستيكرات',
  });
  interactables.push(folioGroup);

  // =========================================================================
  // 5. LEFT DESK: COTTON RUNNER + SCULPTED BOOKS WITH CURVED "الخطط" RIBBONS
  // =========================================================================
  const BOOKS_AREA_X = -2.72;
  const BOOKS_AREA_Z = 0.04;
  const booksAreaGroup = new THREE.Group();
  booksAreaGroup.position.set(BOOKS_AREA_X, 0.0, BOOKS_AREA_Z);
  root.add(booksAreaGroup);

  const linenMat = new THREE.MeshStandardMaterial({
    color: 0xf4f2ed,
    roughness: 0.92,
    metalness: 0.0,
    normalScale: new THREE.Vector2(0.32, 0.32),
  });
  pbrBindings.push(bindCottonPaperPhotoPBR(linenMat, anisotropy, onTextureReady));

  const linenStrip = new THREE.Mesh(new RoundedBoxGeometry(2.18, 0.012, 0.88, 3, 0.004), linenMat);
  linenStrip.position.set(0.2, 0.006, 0.04);
  linenStrip.receiveShadow = true;
  booksAreaGroup.add(linenStrip);

  // Mount dynamic leather journals directly on root so shelf slots & Book Station share one exact world coordinate space!
  const dynamicBooksContainer = new THREE.Group();
  root.add(dynamicBooksContainer);

  interface JournalRigEntry {
    handle: SoftLeatherJournalHandle;
    homePos: THREE.Vector3;
    homeRotY: number;
    customPos: THREE.Vector3 | null;
    targetPos: THREE.Vector3;
    targetRotY: number;
    targetScale: number;
    slotIdx: number;
  }

  const journalRigs = new Map<string, JournalRigEntry>();
  const pendingDropPositions = new Map<string, THREE.Vector3>();
  let stationBookId: string | null = null;
  let userRequestedBinderFold = false;
  let binderCustomPos: THREE.Vector3 | null = null;

  const binderTargetPos = STATION_POS.clone();
  let binderTargetRotY = STATION_ROT_Y;
  let binderTargetScale = 1.0;

  let activeDragTarget: 'binder' | string | null = null;
  let dragLastX = 0;
  let dragLastZ = 0;
  let dragHoveringStation = false;
  let dropRingOpacityTarget = 0;
  const _localClickPt = new THREE.Vector3();
  const _worldFocusPt = new THREE.Vector3();

  // كل الدفاتر بمقاس A4 (٢١ × ٢٩٫٧ سم) بمقياس المشهد (الوحدة ≈ ١٩ سم: الطاولة ١٦٠ × ٦٤ سم، القلم ١٧٫٥ سم)
  const JOURNAL_A4_DIMS = { width: 1.1, depth: 1.56, height: 0.16 };

  const syncStationTargets = () => {
    const activeEntry = stationBookId ? journalRigs.get(stationBookId) : undefined;
    if (stationBookId && !activeEntry) {
      stationBookId = null;
    }

    if (activeEntry) {
      // Park folded brown binder neatly in the vacated left shelf slot if not freely placed elsewhere
      if (!binderCustomPos) {
        binderFoldTarget = 1;
        binderTargetPos.set(activeEntry.homePos.x + 0.12, 0.012, activeEntry.homePos.z);
        binderTargetRotY = activeEntry.homeRotY;
        binderTargetScale = 0.78;
      }
    } else {
      binderFoldTarget = userRequestedBinderFold ? 1 : 0;
      binderTargetPos.copy(binderCustomPos ?? STATION_POS);
      binderTargetRotY = STATION_ROT_Y;
      binderTargetScale = 1.0;
    }

    journalRigs.forEach((entry, id) => {
      if (id === stationBookId && !entry.customPos) {
        entry.targetPos.set(STATION_POS.x + 0.04, 0.008, STATION_POS.z);
        entry.targetRotY = STATION_ROT_Y;
        entry.targetScale = 1.18;
      } else if (entry.customPos) {
        entry.targetPos.copy(entry.customPos);
        entry.targetRotY = 0.03;
        entry.targetScale = 1.12;
      } else {
        entry.targetPos.copy(entry.homePos);
        entry.targetRotY = entry.homeRotY;
        entry.targetScale = 1.0;
      }
    });
  };

  // Safe lifecycle hooks populated once Section 8B initializes the 3D ephemera registry
  let detachBookEphemeraBeforeRebuild: () => void = () => {};
  let reattachEphemeraAfterRebuild: () => void = () => {};

  const rebuildBooksStack = (books: SahifaBook[], activeId: string) => {
    // Snapshot open state, custom desk position & current sheet before rebuilding so adding a book preserves everything
    const prevStates = new Map<
      string,
      { open: number; targetOpen: number; sheet: number; customPos: THREE.Vector3 | null }
    >();
    journalRigs.forEach((entry, id) => {
      prevStates.set(id, {
        open: entry.handle.openAmount,
        targetOpen: entry.handle.targetOpen,
        sheet: entry.handle.currentSheet,
        customPos: entry.customPos ? entry.customPos.clone() : null,
      });
    });

    // Safely detach any spatially-anchored ephemera items from journal books BEFORE disposing book meshes!
    detachBookEphemeraBeforeRebuild();

    for (let i = interactables.length - 1; i >= 0; i--) {
      if (interactables[i].userData.isStackBook) {
        interactables.splice(i, 1);
      }
    }
    while (bookPbrBindings.length > 0) {
      bookPbrBindings.pop()?.dispose();
    }
    while (dynamicBooksContainer.children.length > 0) {
      const child = dynamicBooksContainer.children[0];
      dynamicBooksContainer.remove(child);
      disposeObjectSubtree(child, sharedTextures);
    }
    journalRigs.clear();

    const displayBooks = books.slice(0, MAX_DESK_BOOKS);
    if (displayBooks.length !== currentBookCount) {
      currentBookCount = displayBooks.length;
      rebakeDeskMaps();
    }

    const coverToSkin = (book: SahifaBook, idx: number): SoftLeatherJournalSkin => {
      if (book.leatherSkin) return book.leatherSkin;
      if (idx === 0) return 'croc_oxblood';
      if (idx === 1) return 'espresso_supple';
      if (idx === 2) return 'hornback_cognac';
      switch (book.coverMaterial) {
        case 'damask':
          return 'croc_forest';
        case 'obsidian':
          return 'obsidian_wrinkled';
        case 'rose':
          return 'croc_oxblood';
        case 'linen':
        case 'fawn':
          return 'espresso_supple';
        case 'leather':
        default:
          return 'hornback_cognac';
      }
    };

    const resolveLayout = (book: SahifaBook, idx: number) => {
      if (book.journalLayout) return book.journalLayout;
      if (idx === 0) return 'band_wrap' as const;
      if (idx === 1) return 'trifold_wrap' as const;
      if (idx === 2) return 'tab_buckle' as const;
      return 'band_wrap' as const;
    };

    displayBooks.forEach((book, idx) => {
      const slot = BOOK_SLOTS[idx] || BOOK_SLOTS[0];
      const skin = coverToSkin(book, idx);
      const layout = resolveLayout(book, idx);
      const dims = JOURNAL_A4_DIMS;
      const monogram = book.name?.trim().charAt(0) || 'ر';
      const totalSheets = book.sheetCount ?? 100;

      // Sculpted Articulated Soft-Wrap Leather Journal (~100 sheets, openable 0°->180°, 3 die-cut divisions)
      const handle = buildSoftWrapLeatherJournal({
        bookId: book.id,
        bookTitle: book.name,
        skin,
        layout,
        width: dims.width,
        depth: dims.depth,
        height: dims.height,
        totalSheets,
        monogram,
        charmType: skin === 'espresso_supple' ? 'shell' : 'star',
        hasBinderClipPhoto: skin === 'espresso_supple' && layout === 'band_wrap',
        hasTwistedBookmark: skin === 'espresso_supple' || idx === 2,
        pageStackTex,
        pageStackNormalMap,
        contactShadowTex: rectShadowTex,
        polaroidTex: clippedCards.polaroidTex,
        vintageCardTex: clippedCards.vintageCardTex,
        kraftPaperTex: clippedCards.kraftPaperTex,
        anisotropy,
        onTextureReady,
      });
      bookPbrBindings.push(handle.pbrBinding);

      const prev = prevStates.get(book.id);
      if (prev) {
        handle.targetOpen = prev.targetOpen;
        handle.setOpenAmount(prev.open);
        handle.setCurrentSheet(prev.sheet);
      }

      const isSelected = book.id === activeId;
      const homePos = new THREE.Vector3(
        BOOKS_AREA_X + slot.x,
        slot.yLift + (isSelected ? 0.004 : 0),
        BOOKS_AREA_Z + slot.z
      );

      const bGroup = handle.group;
      const inStation = stationBookId === book.id;
      const droppedPos = pendingDropPositions.get(book.id);
      if (droppedPos) {
        pendingDropPositions.delete(book.id);
      }
      const customPos = droppedPos ?? prev?.customPos ?? null;
      if (customPos) {
        bGroup.position.copy(customPos);
        bGroup.rotation.y = 0.03;
        bGroup.scale.setScalar(1.12);
      } else if (inStation) {
        bGroup.position.set(STATION_POS.x + 0.04, 0.008, STATION_POS.z);
        bGroup.rotation.y = STATION_ROT_Y;
        bGroup.scale.setScalar(1.18);
      } else {
        bGroup.position.copy(homePos);
        bGroup.rotation.y = slot.rotY;
        bGroup.scale.setScalar(1.0);
      }
      bGroup.userData.isStackBook = true;

      const sizeTag = book.journalSize || 'A6';
      tagInteractive(bGroup, {
        type: 'book',
        bookId: book.id,
        label: `دفتر «${book.name}» (${sizeTag} · ${totalSheets} ورقة) · الوسط للتقريب · الطرف للفتح والتقليب · اسحب لأي مكان`,
      });
      dynamicBooksContainer.add(bGroup);
      interactables.push(bGroup);

      journalRigs.set(book.id, {
        handle,
        homePos,
        homeRotY: slot.rotY,
        customPos,
        targetPos: customPos
          ? customPos.clone()
          : inStation
            ? new THREE.Vector3(STATION_POS.x + 0.04, 0.008, STATION_POS.z)
            : homePos.clone(),
        targetRotY: customPos ? 0.03 : inStation ? STATION_ROT_Y : slot.rotY,
        targetScale: customPos ? 1.12 : inStation ? 1.18 : 1.0,
        slotIdx: idx,
      });
    });

    syncStationTargets();
    reattachEphemeraAfterRebuild();
  };
  const initialDeskBooks = (initialState.deskBookIds || [])
    .map((id) => initialState.books.find((b) => b.id === id))
    .filter((b): b is SahifaBook => Boolean(b))
    .slice(0, MAX_DESK_BOOKS);
  rebuildBooksStack(
    initialDeskBooks.length > 0 ? initialDeskBooks : initialState.books.slice(0, MAX_DESK_BOOKS),
    activeBook.id
  );

  // =========================================================================
  // 6. TACTILE CURLED BLUSH-PINK & BUTTER-YELLOW STICKY NOTES
  // =========================================================================
  const stickyGeo = createCurledStickyNoteGeo(0.42);

  const pinkNote = new THREE.Mesh(
    stickyGeo,
    new THREE.MeshStandardMaterial({ color: 0xe6a9b2, roughness: 0.88, side: THREE.DoubleSide })
  );
  pinkNote.position.set(-1.82, 0.004, 0.6);
  pinkNote.rotation.y = -0.15;
  pinkNote.castShadow = true;
  pinkNote.receiveShadow = true;
  root.add(pinkNote);

  const yellowNote = new THREE.Mesh(
    stickyGeo,
    new THREE.MeshStandardMaterial({ color: 0xeee08c, roughness: 0.88, side: THREE.DoubleSide })
  );
  yellowNote.position.set(0.62, 0.004, 0.72);
  yellowNote.rotation.y = 0.22;
  yellowNote.castShadow = true;
  yellowNote.receiveShadow = true;
  root.add(yellowNote);

  // =========================================================================
  // 7. ARCHITECTURAL MULTI-PART SPUN SATIN-GOLD DOME DESK LAMP
  // =========================================================================
  const lampGroup = new THREE.Group();
  lampGroup.position.set(3.26, 0.0, 0.05);
  root.add(lampGroup);

  const spunBrassMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    metalness: 1,
    roughness: 0.15,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide,
  });

  // مصباح مكتب مصرفي: قاعدة نيكل مصقول، عمود مخدّد، ظلة زجاج أبيض مصنفر، وسلسلة سحب
  const nickelMat = new THREE.MeshStandardMaterial({
    color: 0xc4c7c9,
    metalness: 1,
    roughness: 0.34,
    envMapIntensity: 1.3,
    side: THREE.DoubleSide,
  });
  const BX = 0.24;
  const BZ = -0.1;
  const lampBody = new THREE.Group();
  lampBody.position.set(BX, 0, BZ);
  lampGroup.add(lampBody);

  // القاعدة (مخروط مستدير بحافة حلقية)
  const basePts = [
    [0.01, 0.0], [0.38, 0.0], [0.4, 0.015], [0.4, 0.05], [0.36, 0.075], [0.3, 0.09],
    [0.2, 0.125], [0.12, 0.17], [0.075, 0.22], [0.01, 0.22],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const lampBase = new THREE.Mesh(new THREE.LatheGeometry(basePts, 72), nickelMat);
  lampBase.castShadow = true;
  lampBase.receiveShadow = true;
  lampBody.add(lampBase);

  // العمود المخدّد
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.5, 20), nickelMat);
  column.position.y = 0.46;
  column.castShadow = true;
  lampBody.add(column);
  for (const y of [0.2, 0.72]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.016, 10, 32), nickelMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    lampBody.add(ring);
  }
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.098, 32, 20), nickelMat);
  knob.scale.set(1, 0.85, 1);
  knob.position.y = 0.8;
  knob.castShadow = true;
  lampBody.add(knob);

  // ظلة نصف أسطوانية من الزجاج الأبيض المصنفر (محورها أفقي، وفتحتها للأسفل والأمام)
  const SHADE_R = 0.25;
  const SHADE_L = 0.86;
  const shadeGlassMat = new THREE.MeshStandardMaterial({
    color: 0xf7f1e4,
    emissive: new THREE.Color(0xffe2ad),
    emissiveIntensity: currentLampOn ? 0.55 : 0.05,
    roughness: 0.32,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  const domeGroup = new THREE.Group();
  domeGroup.position.set(0, 1.12, 0.05);
  domeGroup.rotation.x = 0.3;
  lampBody.add(domeGroup);

  const shadeBody = new THREE.Mesh(
    new THREE.CylinderGeometry(SHADE_R, SHADE_R, SHADE_L, 48, 1, true, 0, Math.PI),
    shadeGlassMat
  );
  shadeBody.rotation.z = Math.PI / 2;
  shadeBody.castShadow = true;
  domeGroup.add(shadeBody);
  for (const sx of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(SHADE_R, 40, 0, Math.PI), shadeGlassMat);
    cap.rotation.y = sx * Math.PI / 2;
    cap.position.x = sx * (SHADE_L / 2);
    domeGroup.add(cap);
    // مسمار تثبيت نيكل عند كل طرف
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 20), nickelMat);
    pin.rotation.z = Math.PI / 2;
    pin.position.set(sx * (SHADE_L / 2 + 0.03), SHADE_R * 0.45, 0);
    domeGroup.add(pin);
  }

  // ذراعان على شكل حرف U من الكرة إلى طرفي الظلة
  const armMat = nickelMat;
  for (const sx of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.82, 0),
      new THREE.Vector3(sx * 0.03, 0.96, -0.03),
      new THREE.Vector3(sx * 0.2, 1.06, -0.04),
      new THREE.Vector3(sx * (SHADE_L / 2 + 0.05), 1.16, -0.02),
    ]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 40, 0.017, 10, false), armMat);
    arm.castShadow = true;
    lampBody.add(arm);
  }

  // سلسلة السحب بخرزة في آخرها
  const chainTop = new THREE.Vector3(-0.28, 1.03, 0.24);
  const chain = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.44, 8),
    nickelMat
  );
  chain.position.set(chainTop.x, chainTop.y - 0.22, chainTop.z);
  lampBody.add(chain);
  const chainBead = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), nickelMat);
  chainBead.position.set(chainTop.x, chainTop.y - 0.45, chainTop.z);
  lampBody.add(chainBead);

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff9ea,
    emissive: new THREE.Color(0xffd48c),
    emissiveIntensity: currentLampOn ? 3.2 : 0.7,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 16), lampBulbMat);
  bulb.position.set(-0.1, -0.06, 0.02);
  domeGroup.add(bulb);

  const lampLight = new THREE.PointLight(
    0xffd99c,
    currentLampOn ? 5.8 : 2.0,
    8.2,
    1.5
  );
  lampLight.position.set(BX - 0.1, 1.05, BZ + 0.2);
  lampGroup.add(lampLight);

  tagInteractive(lampGroup, {
    type: 'lamp',
    label: 'المصباح المصرفي · انقر لتشغيله أو إطفائه',
  });
  interactables.push(lampGroup);

  // =========================================================================
  // 7B. AAA CINEMATIC TACTILE STUDIO PROPS (Framed along perimeter — zero drag interference!)
  // =========================================================================
  const propsGroup = new THREE.Group();
  root.add(propsGroup);

  const ebonyWoodMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c1714,
    roughness: 0.32,
    metalness: 0.04,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
  });
  // 1) Sculpted Hexagonal Graphite Drafting Pencil with Brushed-Brass Ferrule (front-center margin)
  const pencilGroup = new THREE.Group();
  pencilGroup.position.set(0.36, 0.017, 1.18);
  pencilGroup.rotation.y = -0.68;
  propsGroup.add(pencilGroup);

  const pencilBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.62, 6), ebonyWoodMat);
  pencilBarrel.rotation.z = Math.PI / 2;
  pencilBarrel.castShadow = true;
  pencilGroup.add(pencilBarrel);

  const pencilCedarCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.016, 0.075, 48),
    new THREE.MeshStandardMaterial({ color: 0xc9a173, roughness: 0.78 })
  );
  pencilCedarCone.rotation.z = Math.PI / 2;
  pencilCedarCone.position.x = -0.347;
  pencilGroup.add(pencilCedarCone);

  const pencilGraphite = new THREE.Mesh(
    new THREE.ConeGeometry(0.0052, 0.028, 32),
    new THREE.MeshStandardMaterial({ color: 0x222326, roughness: 0.32, metalness: 0.45 })
  );
  pencilGraphite.rotation.z = Math.PI / 2;
  pencilGraphite.position.x = -0.39;
  pencilGroup.add(pencilGraphite);

  const pencilCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0168, 0.0168, 0.085, 16), spunBrassMat);
  pencilCap.rotation.z = Math.PI / 2;
  pencilCap.position.x = 0.348;
  pencilCap.castShadow = true;
  pencilGroup.add(pencilCap);

  // 4) Aged Patina Stone-Bronze Pen Cup with Drafting Tools (far rear-left anchor below walnut ledge)
  const cupGroup = new THREE.Group();
  cupGroup.position.set(-3.68, 0.0, -0.96);
  propsGroup.add(cupGroup);

  const cupMat = new THREE.MeshPhysicalMaterial({
    color: 0x5c5347,
    roughness: 0.68,
    metalness: 0.24,
    clearcoat: 0.12,
    clearcoatRoughness: 0.52,
  });
  const cupOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.172, 0.44, 64), cupMat);
  cupOuter.position.y = 0.22;
  cupOuter.castShadow = true;
  cupOuter.receiveShadow = true;
  cupGroup.add(cupOuter);

  const cupRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.009, 8, 48), spunBrassMat);
  cupRim.rotation.x = Math.PI / 2;
  cupRim.position.y = 0.44;
  cupGroup.add(cupRim);

  const cupInterior = new THREE.Mesh(
    new THREE.CircleGeometry(0.172, 64),
    new THREE.MeshStandardMaterial({ color: 0x120f0d, roughness: 0.95 })
  );
  cupInterior.rotation.x = -Math.PI / 2;
  cupInterior.position.y = 0.438;
  cupGroup.add(cupInterior);

  const cupToolSpecs = [
    { x: -0.05, z: 0.02, rx: 0.14, rz: 0.18, h: 0.64, mat: ebonyWoodMat },
    { x: 0.04, z: -0.03, rx: -0.16, rz: -0.12, h: 0.68, mat: ebonyWoodMat },
    { x: 0.01, z: 0.05, rx: 0.18, rz: -0.08, h: 0.61, mat: spunBrassMat },
  ];
  for (const t of cupToolSpecs) {
    const tool = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, t.h, 12), t.mat);
    tool.position.set(t.x, t.h * 0.5 + 0.04, t.z);
    tool.rotation.set(t.rx, 0, t.rz);
    tool.castShadow = true;
    cupGroup.add(tool);
  }
  const brassRuler = new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.62, 0.012, 3, 0.003), spunBrassMat);
  brassRuler.position.set(-0.04, 0.35, -0.04);
  brassRuler.rotation.set(-0.12, 0.35, 0.14);
  brassRuler.castShadow = true;
  cupGroup.add(brassRuler);

  // =========================================================================
  // 8. CLEAN AIR ATMOSPHERE (Floating blurry dust/bokeh dots removed for crystal clarity)
  // =========================================================================

  // =========================================================================
  // 8B. SPATIALLY-ANCHORED 3D EPHEMERA (POLAROIDS, NOTES, PAPER, WAX SEALS, LABELS)
  //     Rides glued to corkboard, morphing book covers, curved open pages, and desk!
  // =========================================================================
  const ephemeraRigs = new Map<string, Ephemera3DRig>();
  let ephemeraOrder: string[] = [];
  let selectedEphemeraId: string | null = null;
  let elapsedPhysicsSec = 0;

  const _ephPos = new THREE.Vector3();
  const _ephQuat = new THREE.Quaternion();
  const _ephRotZ = new THREE.Quaternion();
  const _zUnit = new THREE.Vector3(0, 0, 1);
  const _ephSample: SewnProfileSample = { bottomY: 0, topY: 0, shingleTopX: 0 };
  const _ephLocalHit = new THREE.Vector3();
  const _surfNormMat = new THREE.Matrix3();
  const _surfWorldNormal = new THREE.Vector3();
  const _ringQuat = new THREE.Quaternion();

  // Golden 3D Magnetic Snap Indicator Ring + Crosshair (appears live while dragging!)
  const magneticPreviewGroup = new THREE.Group();
  const magOuterRing = new THREE.Mesh(
    new THREE.RingGeometry(0.11, 0.145, 36),
    new THREE.MeshBasicMaterial({
      color: 0xe6bf6e,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const magInnerDot = new THREE.Mesh(
    new THREE.CircleGeometry(0.026, 20),
    new THREE.MeshBasicMaterial({
      color: 0xfff3d4,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  magneticPreviewGroup.add(magOuterRing, magInnerDot);
  magneticPreviewGroup.visible = false;
  magneticPreviewGroup.renderOrder = 15;
  root.add(magneticPreviewGroup);

  // Crisp Golden Selection Highlight Frame around the currently selected ephemera piece
  const selFrameGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1));
  const selFrameMat = new THREE.LineBasicMaterial({
    color: 0xe8c474,
    transparent: true,
    opacity: 0.92,
  });
  const selFrameLines = new THREE.LineSegments(selFrameGeo, selFrameMat);
  selFrameLines.visible = false;
  selFrameLines.renderOrder = 12;

  detachBookEphemeraBeforeRebuild = () => {
    ephemeraRigs.forEach((rig) => {
      if (rig.item.hostType === 'book_cover' || rig.item.hostType === 'book_page') {
        if (rig.group.parent) rig.group.parent.remove(rig.group);
      }
    });
  };

  reattachEphemeraAfterRebuild = () => {
    syncAllEphemeraAnchors(0.016, true);
  };

  const syncEphemeraInteractables = () => {
    for (let i = interactables.length - 1; i >= 0; i--) {
      if (interactables[i].userData.isEphemeraRig) {
        interactables.splice(i, 1);
      }
    }
    // Prepend ephemera meshes so clicking/dragging a sticker on a book or board always takes priority!
    const epMeshes: THREE.Object3D[] = [];
    for (const id of ephemeraOrder) {
      const rig = ephemeraRigs.get(id);
      if (rig) {
        rig.paperMesh.userData.isEphemeraRig = true;
        epMeshes.push(rig.paperMesh);
      }
    }
    if (epMeshes.length > 0) {
      interactables.unshift(...epMeshes);
    }
  };

  const attachRigToParent = (rig: Ephemera3DRig, parent: THREE.Object3D) => {
    if (rig.group.parent !== parent) {
      if (rig.group.parent) rig.group.parent.remove(rig.group);
      parent.add(rig.group);
    }
  };

  const syncSingleEphemeraTransform = (rig: Ephemera3DRig, stackIdx: number) => {
    const it = rig.item;
    rig.setPinVisible(it.hostType === 'board', it.pinStyle);

    if (it.hostType === 'board') {
      const itemBoardPage = it.boardPage ?? 1;
      const bx = THREE.MathUtils.clamp(it.u, -0.94, 0.94) * (boardW * 0.44);
      const by = THREE.MathUtils.clamp(it.v, -0.92, 0.92) * (boardH * 0.41);
      if (itemBoardPage === 1) {
        attachRigToParent(rig, wallBoardGroup);
        rig.group.position.set(bx, by, 0.068 + stackIdx * 0.0045);
        rig.group.rotation.set(0, 0, it.rotation);
        rig.group.scale.setScalar(it.scale);
        rig.group.visible = true;
      } else {
        attachRigToParent(rig, dropBoardContentGroup);
        rig.group.position.set(bx, by, 0.008 + stackIdx * 0.0045);
        rig.group.rotation.set(0, 0, it.rotation);
        rig.group.scale.setScalar(it.scale);
        const effY = by + dropBoardContentGroup.position.y;
        rig.group.visible =
          displayedDropPage === itemBoardPage &&
          dropProgress > 0.04 &&
          effY <= dropPanelTopY - 0.06;
      }
      return;
    }

    if (it.hostType === 'desk') {
      attachRigToParent(rig, root);
      const dx = THREE.MathUtils.clamp(it.u, -3.7, 3.1);
      const dz = THREE.MathUtils.clamp(it.v, -1.25, 1.38);
      rig.group.position.set(dx, 0.0085 + stackIdx * 0.0024, dz);
      rig.group.rotation.set(-Math.PI / 2, 0, it.rotation);
      rig.group.scale.setScalar(it.scale * 0.92);
      rig.group.visible = true;
      return;
    }

    if (it.hostType === 'binder_cover') {
      attachRigToParent(rig, binderLeftPivot);
      const lx = -0.49 + THREE.MathUtils.clamp(it.u, -0.85, 0.85) * 0.34;
      const lz = THREE.MathUtils.clamp(it.v, -0.85, 0.85) * 0.56;
      rig.group.position.set(lx, binderThick * 0.5 + 0.022 + stackIdx * 0.0028, lz);
      rig.group.rotation.set(-Math.PI / 2, 0, it.rotation);
      rig.group.scale.setScalar(it.scale * 0.72);
      rig.group.visible = binderFoldCur < 0.72;
      return;
    }

    if (it.hostType === 'binder_page') {
      attachRigToParent(rig, binderRigCenter);
      const uRadial = THREE.MathUtils.clamp((it.u + 1) * 0.5, 0.08, 0.92);
      const remFrac = Math.max(0.12, (101 - binderCurrentSheet) / 100);
      const curPadH = padH * remFrac;
      evalSewnBookProfile(uRadial, curPadH, padH, 0.42, 0.0045, _ephSample);
      const archBreath = Math.sin(uRadial * Math.PI) * 0.0062 * 0.55;
      const outerFan = Math.pow(uRadial, 2.35) * 0.0086;
      const y =
        binderThick +
        0.004 +
        _ephSample.topY +
        0.0012 +
        0.0062 * (0.2 + 0.8 * uRadial) +
        archBreath +
        outerFan +
        0.0085 +
        stackIdx * 0.0024;
      const x = pageHingeX + uRadial * padW + _ephSample.shingleTopX;
      const z = THREE.MathUtils.clamp(it.v, -0.84, 0.84) * (padD * 0.44);
      rig.group.position.set(x, y, z);
      rig.group.rotation.set(-Math.PI / 2, 0, it.rotation);
      rig.group.scale.setScalar(it.scale * 0.72);
      rig.group.visible =
        binderFoldCur < 0.28 && (!it.sheetNumber || it.sheetNumber === binderCurrentSheet);
      return;
    }

    if (it.hostType === 'book_cover' || it.hostType === 'book_page') {
      const entry =
        (it.hostBookId ? journalRigs.get(it.hostBookId) : undefined) ||
        journalRigs.values().next().value;
      if (!entry) {
        rig.group.visible = false;
        return;
      }
      attachRigToParent(rig, entry.handle.rigRoot);
      const vis =
        it.hostType === 'book_cover'
          ? entry.handle.evalCoverAnchor(it.u, it.v, _ephPos, _ephQuat)
          : entry.handle.evalPageAnchor(it.pageSide || 'right', it.u, it.v, _ephPos, _ephQuat);

      _ephRotZ.setFromAxisAngle(_zUnit, it.rotation);
      _ephQuat.multiply(_ephRotZ);
      rig.group.position.copy(_ephPos);
      rig.group.quaternion.copy(_ephQuat);
      rig.group.translateZ(stackIdx * 0.0024);
      rig.group.scale.setScalar(it.scale * (it.hostType === 'book_cover' ? 0.72 : 0.66));
      rig.group.visible =
        vis &&
        (it.hostType === 'book_cover' ||
          !it.sheetNumber ||
          it.sheetNumber === entry.handle.currentSheet);
    }
  };

  function syncAllEphemeraAnchors(dt: number, isSwGl: boolean): boolean {
    let anyMoving = false;
    let idx = 0;
    for (const id of ephemeraOrder) {
      const rig = ephemeraRigs.get(id);
      if (!rig) continue;
      syncSingleEphemeraTransform(rig, idx++);
      if (rig.group.visible) {
        const physActive = rig.applyPaperPhysics(dt, elapsedPhysicsSec, isSwGl);
        if (physActive) anyMoving = true;
      }
    }

    // Keep golden selection outline attached to selected ephemera rig
    const selRig = selectedEphemeraId ? ephemeraRigs.get(selectedEphemeraId) : undefined;
    if (selRig && selRig.group.visible) {
      if (selFrameLines.parent !== selRig.group) {
        selRig.group.add(selFrameLines);
      }
      selFrameLines.visible = true;
      selFrameLines.scale.set(selRig.width * 1.04, selRig.height * 1.04, 1);
      selFrameLines.position.set(0, 0, selRig.dragLift + 0.012);
    } else {
      selFrameLines.visible = false;
    }
    return anyMoving;
  }

  const syncEphemeraList = (items: StudioEphemeraItem[]) => {
    const incomingIds = new Set(items.map((it) => it.id));
    ephemeraOrder = items.map((it) => it.id);

    // Dispose removed items cleanly
    ephemeraRigs.forEach((rig, id) => {
      if (!incomingIds.has(id)) {
        if (selFrameLines.parent === rig.group) {
          rig.group.remove(selFrameLines);
          selFrameLines.visible = false;
        }
        if (rig.group.parent) rig.group.parent.remove(rig.group);
        rig.dispose();
        ephemeraRigs.delete(id);
      }
    });

    // Create or update existing items
    for (const it of items) {
      const existing = ephemeraRigs.get(it.id);
      if (existing && existing.asset.id === it.assetId) {
        existing.item = it;
        const meta: InteractiveMeta = {
          type: 'ephemera',
          ephemeraId: it.id,
          label: `${it.label} · انقر للصور والخصائص · اسحب لنقله على السبورة أو الدفتر أو الورق`,
        };
        tagInteractive(existing.paperMesh, meta);
      } else {
        if (existing) {
          if (existing.group.parent) existing.group.parent.remove(existing.group);
          existing.dispose();
          ephemeraRigs.delete(it.id);
        }
        const asset = getEphemeraAsset(it.assetId);
        if (!asset) continue;
        const rig = createEphemera3DRig(
          it,
          asset,
          rectShadowTex,
          anisotropy,
          onTextureReady,
          onEphemeraScreensDetected
        );
        const meta: InteractiveMeta = {
          type: 'ephemera',
          ephemeraId: it.id,
          label: `${it.label} · انقر للصور والخصائص · اسحب لنقله على السبورة أو الدفتر أو الورق`,
        };
        tagInteractive(rig.paperMesh, meta);
        ephemeraRigs.set(it.id, rig);
      }
    }

    syncEphemeraInteractables();
    syncAllEphemeraAnchors(0.016, true);
  };

  syncEphemeraList(initialState.ephemeraItems || []);

  // Magnetic snapping helper: snaps cleanly to surface centerlines, editorial grid guides & neighboring items!
  const applyMagneticSnapUV = (
    hostType: StudioEphemeraHostType,
    hostBookId: string | undefined,
    pageSide: 'left' | 'right' | undefined,
    rawU: number,
    rawV: number,
    ignoreId?: string
  ): { u: number; v: number; snapped: boolean; snappedRotation?: number } => {
    let u = rawU;
    let v = rawV;
    let snapped = false;
    let snappedRotation: number | undefined;

    if (hostType === 'desk') {
      const gridStep = 0.24;
      const gx = Math.round(u / gridStep) * gridStep;
      const gz = Math.round(v / gridStep) * gridStep;
      if (Math.abs(u - gx) < 0.065) {
        u = gx;
        snapped = true;
      }
      if (Math.abs(v - gz) < 0.065) {
        v = gz;
        snapped = true;
      }
      if (snapped) snappedRotation = 0;
      return { u, v, snapped, snappedRotation };
    }

    const uGuides = hostType === 'board' ? [-0.72, -0.36, 0, 0.36, 0.72] : [-0.42, 0, 0.42];
    const vGuides = hostType === 'board' ? [-0.54, 0, 0.54] : [-0.46, 0, 0.46];
    const thresh = 0.085;

    for (const g of uGuides) {
      if (Math.abs(u - g) < thresh) {
        u = g;
        snapped = true;
        break;
      }
    }
    for (const g of vGuides) {
      if (Math.abs(v - g) < thresh) {
        v = g;
        snapped = true;
        break;
      }
    }

    // Align magnetically with neighboring items on the same host surface
    ephemeraRigs.forEach((rig) => {
      if (rig.id === ignoreId) return;
      const it = rig.item;
      if (it.hostType !== hostType) return;
      if (hostBookId && it.hostBookId !== hostBookId) return;
      if (pageSide && it.pageSide !== pageSide) return;
      if (Math.abs(u - it.u) < 0.075) {
        u = it.u;
        snapped = true;
      }
      if (Math.abs(v - it.v) < 0.075) {
        v = it.v;
        snapped = true;
      }
    });

    if (snapped) snappedRotation = 0;
    return { u, v, snapped, snappedRotation };
  };

  // =========================================================================
  // DYNAMIC UPDATE HANDLES (Includes Pure 2x Texel Density & Lightmap Rebaking!)
  // =========================================================================
  return {
    root,
    interactables,
    folioPivot,
    lampBulbMat,
    lampShadeMat: shadeGlassMat,
    lampLight,
    stationPos: STATION_POS,
    stationDropRing,

    updateWoodTone(tone: DeskWoodTone) {
      deskWoodBinding.dispose();
      deskWoodBinding = bindDeskWoodPhotoPBR(deskTopMat, tone, anisotropy, onTextureReady);
      void DESK_WOOD_PALETTE[tone];
    },

    updateBakedAtmosphere(preset: StudioLightingPreset, lampOn: boolean) {
      currentPreset = preset;
      currentLampOn = lampOn;
      rebakeDeskMaps();

      const nextWallTex = bakePlasterWallTexture(preset, anisotropy);
      wallMat.map = nextWallTex;
      wallMat.emissiveIntensity = getWallEmissiveIntensity(preset);
      wallMat.needsUpdate = true;
      wallTex.dispose();
      wallTex = nextWallTex;
      floorMat.color.set(preset === 'noir' ? 0x09090b : preset === 'evening' ? 0x100e0c : 0x181512);
    },

    updateCalendar(state: SahifaState, year: number, month: number, dateIso: string) {
      latestState = state;
      latestViewYear = year;
      latestViewMonth = month;
      latestSelectedDate = dateIso;
      calTexelSlot.redrawContent();
    },

    updateHeroNotebook(book: SahifaBook, dateIso: string) {
      latestActiveBook = book;
      latestSelectedDate = dateIso;
      redrawBinderSheetCanvases(binderCurrentSheet);
      tagInteractive(binderGroup, {
        type: 'notebook',
        bookId: book.id,
        label: `الدفتر البني (١٠٠ ورقة) · انقر لتقليب الورقة أو اسحبه لتبديله في محطة الكتب`,
      });
    },

    updateBooksStack(books: SahifaBook[], activeBookId: string) {
      rebuildBooksStack(books, activeBookId);
    },

    updateWallShelfBooks(books: SahifaBook[], deskIds: string[] = []) {
      rebuildWallShelfBooks(books, deskIds);
    },

    updateWallBoard(
      cards: WallBoardCard[],
      threads: WallBoardThread[],
      strokes?: WallBoardStroke[]
    ) {
      rebuildWallBoard(cards, threads, strokes);
    },

    setBoard2DEditMode(active: boolean) {
      board2DEditActive = active;
      applyBoard2DVisibility();
    },

    getBoard2DSurfaceCorners() {
      wallBoardGroup.updateMatrixWorld(true);
      const halfW = dropPanelW * 0.5;
      const halfH = dropPanelMaxH * 0.5;
      const frontLocalZ = activeBoardPage > 1 ? dropPanelZ + 0.01 : 0.048;
      const topLeft = new THREE.Vector3(-halfW, halfH, frontLocalZ).applyMatrix4(
        wallBoardGroup.matrixWorld
      );
      const bottomRight = new THREE.Vector3(halfW, -halfH, frontLocalZ).applyMatrix4(
        wallBoardGroup.matrixWorld
      );
      const center = new THREE.Vector3(0, 0, frontLocalZ).applyMatrix4(wallBoardGroup.matrixWorld);
      return {
        topLeft,
        bottomRight,
        center,
        width: dropPanelW,
        height: dropPanelMaxH,
        frontZ: center.z,
        boardW,
        boardH,
      };
    },

    updateEphemera(items: StudioEphemeraItem[]) {
      syncEphemeraList(items);
    },

    pickEphemeraSurface(
      raycaster: THREE.Raycaster,
      magneticSnap: boolean,
      ignoreId?: string
    ): EphemeraSurfaceHit | null {
      const candidates: {
        obj: THREE.Object3D;
        hostType: StudioEphemeraHostType;
        bookId?: string;
        pageSide?: 'left' | 'right';
      }[] = [];

      // 1. Open journal pages & closed/semi-open journal covers
      journalRigs.forEach((entry, bookId) => {
        if (entry.handle.openAmount > 0.34) {
          candidates.push({
            obj: entry.handle.rightSpreadMesh,
            hostType: 'book_page',
            bookId,
            pageSide: 'right',
          });
          candidates.push({
            obj: entry.handle.leftSpreadMesh,
            hostType: 'book_page',
            bookId,
            pageSide: 'left',
          });
        }
        if (entry.handle.openAmount < 0.72) {
          candidates.push({
            obj: entry.handle.shellMesh,
            hostType: 'book_cover',
            bookId,
          });
        }
      });

      // 2. Brown leather ring-binder page & left cover
      if (binderFoldCur < 0.28) {
        candidates.push({ obj: binderPageMesh, hostType: 'binder_page' });
      }
      if (binderFoldCur < 0.65) {
        candidates.push({ obj: upperPocket, hostType: 'binder_cover' });
        candidates.push({ obj: lowerPocket, hostType: 'binder_cover' });
      }

      // 3. Active Pull-Down Board Panel, Base Corkboard & Wooden Desk
      if (displayedDropPage !== null && dropProgress > 0.35) {
        candidates.push({ obj: dropPanelMesh, hostType: 'board' });
      }
      candidates.push({ obj: corkSurface, hostType: 'board' });
      candidates.push({ obj: deskTop, hostType: 'desk' });

      const objToSpec = new Map(candidates.map((c) => [c.obj, c]));
      const hits = raycaster.intersectObjects(
        candidates.map((c) => c.obj),
        false
      );
      if (hits.length === 0) return null;

      const hit = hits[0];
      const spec = objToSpec.get(hit.object);
      if (!spec) return null;

      let u = 0;
      let v = 0;
      let pageSide = spec.pageSide;
      let sheetNumber: number | undefined;
      let boardPage: number | undefined;
      const worldPos = hit.point.clone();
      const worldNormal = new THREE.Vector3(0, 1, 0);

      if (hit.face) {
        _surfNormMat.getNormalMatrix(hit.object.matrixWorld);
        worldNormal.copy(hit.face.normal).applyMatrix3(_surfNormMat).normalize();
      }

      if (spec.hostType === 'board') {
        wallBoardGroup.updateWorldMatrix(true, false);
        _ephLocalHit.copy(hit.point);
        wallBoardGroup.worldToLocal(_ephLocalHit);
        u = THREE.MathUtils.clamp(_ephLocalHit.x / (boardW * 0.44), -0.92, 0.92);
        v = THREE.MathUtils.clamp(_ephLocalHit.y / (boardH * 0.41), -0.88, 0.88);
        boardPage = activeBoardPage;
        worldNormal.set(0, 0, 1);
      } else if (spec.hostType === 'desk') {
        u = THREE.MathUtils.clamp(hit.point.x, -3.7, 3.1);
        v = THREE.MathUtils.clamp(hit.point.z, -1.25, 1.38);
        worldNormal.set(0, 1, 0);
      } else if (spec.hostType === 'binder_cover') {
        binderLeftPivot.updateWorldMatrix(true, false);
        _ephLocalHit.copy(hit.point);
        binderLeftPivot.worldToLocal(_ephLocalHit);
        u = THREE.MathUtils.clamp((_ephLocalHit.x + 0.49) / 0.34, -0.82, 0.82);
        v = THREE.MathUtils.clamp(_ephLocalHit.z / 0.56, -0.82, 0.82);
      } else if (spec.hostType === 'binder_page') {
        binderRigCenter.updateWorldMatrix(true, false);
        _ephLocalHit.copy(hit.point);
        binderRigCenter.worldToLocal(_ephLocalHit);
        const uRadial = THREE.MathUtils.clamp((_ephLocalHit.x - pageHingeX) / padW, 0.08, 0.92);
        u = THREE.MathUtils.clamp(uRadial * 2 - 1, -0.84, 0.84);
        v = THREE.MathUtils.clamp(_ephLocalHit.z / (padD * 0.44), -0.84, 0.84);
        sheetNumber = binderCurrentSheet;
      } else if (spec.hostType === 'book_cover' && spec.bookId) {
        const entry = journalRigs.get(spec.bookId);
        if (!entry) return null;
        const uv = entry.handle.projectWorldToCoverUV(hit.point);
        u = uv.u;
        v = uv.v;
      } else if (spec.hostType === 'book_page' && spec.bookId) {
        const entry = journalRigs.get(spec.bookId);
        if (!entry) return null;
        const puv = entry.handle.projectWorldToPageUV(hit.point);
        u = puv.u;
        v = puv.v;
        pageSide = puv.side;
        sheetNumber = entry.handle.currentSheet;
      }

      let snapped = false;
      let snappedRotation: number | undefined;
      if (magneticSnap) {
        const res = applyMagneticSnapUV(
          spec.hostType,
          spec.bookId,
          pageSide,
          u,
          v,
          ignoreId
        );
        u = res.u;
        v = res.v;
        snapped = res.snapped;
        snappedRotation = res.snappedRotation;
      }

      return {
        hostType: spec.hostType,
        hostBookId: spec.bookId,
        pageSide,
        sheetNumber,
        boardPage,
        u,
        v,
        worldPos,
        worldNormal,
        snapped,
        snappedRotation,
      };
    },

    setMagneticPreview(hit: EphemeraSurfaceHit | null) {
      if (!hit) {
        magneticPreviewGroup.visible = false;
        return;
      }
      magneticPreviewGroup.visible = true;
      _surfWorldNormal.copy(hit.worldNormal).normalize();
      magneticPreviewGroup.position
        .copy(hit.worldPos)
        .addScaledVector(_surfWorldNormal, 0.016);
      _ringQuat.setFromUnitVectors(_zUnit, _surfWorldNormal);
      magneticPreviewGroup.quaternion.copy(_ringQuat);
      const col = hit.snapped ? 0xffe08a : 0xd6b066;
      (magOuterRing.material as THREE.MeshBasicMaterial).color.setHex(col);
      magneticPreviewGroup.scale.setScalar(hit.snapped ? 1.16 : 0.88);
    },

    triggerEphemeraCornerFlutter(id: string, worldHitPt: THREE.Vector3) {
      const rig = ephemeraRigs.get(id);
      if (!rig || !rig.group.visible) return;
      rig.group.updateWorldMatrix(true, false);
      _ephLocalHit.copy(worldHitPt);
      rig.group.worldToLocal(_ephLocalHit);
      const nx = THREE.MathUtils.clamp(_ephLocalHit.x / Math.max(0.05, rig.width * 0.5), -1, 1);
      const ny = THREE.MathUtils.clamp(_ephLocalHit.y / Math.max(0.05, rig.height * 0.5), -1, 1);
      // Stronger flutter when brushing near the lower/outer paper edges!
      const edgeProx = Math.min(1, Math.hypot(nx, ny));
      rig.triggerFlutter(0.28 + edgeProx * 0.45, nx >= 0 ? 1 : -1, ny <= 0 ? -1 : 1);
    },

    setEphemeraDragLift(id: string, lifted: boolean) {
      const rig = ephemeraRigs.get(id);
      if (!rig) return;
      rig.targetDragLift = lifted ? 0.075 : 0;
      if (lifted) {
        rig.triggerFlutter(0.75, 1, -1);
      } else {
        rig.triggerFlutter(0.45, 1, -1);
      }
    },

    setSelectedEphemeraId(id: string | null) {
      selectedEphemeraId = id;
      syncAllEphemeraAnchors(0.016, true);
    },

    getCurrentBinderSheet() {
      return binderCurrentSheet;
    },

    getJournalHandle(bookId: string) {
      return journalRigs.get(bookId)?.handle ?? null;
    },

    getBookCurrentSheet(bookId: string) {
      return journalRigs.get(bookId)?.handle.currentSheet ?? 1;
    },

    setBoardPage(page: number) {
      activateBoardPage(page);
    },

    getActiveBoardPage() {
      return activeBoardPage;
    },

    getEditorialFocusBox(focusHint?: 'binder' | 'calendar' | 'board' | 'board_2d' | 'shelves' | string) {
      root.updateMatrixWorld(true);
      if (focusHint === 'board_2d') {
        return new THREE.Box3().setFromObject(corkSurface);
      }
      let targetObj: THREE.Object3D = binderGroup;
      if (focusHint === 'calendar') {
        targetObj = folioGroup;
      } else if (focusHint === 'board') {
        targetObj = wallBoardGroup;
      } else if (focusHint === 'shelves') {
        targetObj = wallShelvesGroup;
      } else if (focusHint && focusHint !== 'binder' && journalRigs.has(focusHint)) {
        targetObj = journalRigs.get(focusHint)!.handle.group;
      } else if (stationBookId && journalRigs.has(stationBookId)) {
        targetObj = journalRigs.get(stationBookId)!.handle.group;
      }
      const box = new THREE.Box3().setFromObject(targetObj);
      if (box.isEmpty()) return null;
      return box;
    },

    setPageTurn(theta: number, bend: number, visible: boolean) {
      const target = stationBookId ?? 'binder';
      const entry = target !== 'binder' ? journalRigs.get(target) : undefined;
      if (entry) {
        turningPageMesh.visible = false;
        entry.handle.setPageTurn(theta, bend, visible);
        return;
      }
      journalRigs.forEach((e) => e.handle.setPageTurn(0, 0, false));
      turningPageMesh.visible = visible && binderFoldCur < 0.12;
      if (turningPageMesh.visible) {
        shapeSewnTurningBinderSheet(
          turningPageGeo,
          pageNu,
          pageNv,
          padW,
          padD,
          binderPadBaseY,
          binderCurRightBlockH,
          binderCurLeftBlockH,
          padH,
          binderArch,
          binderThrowUp,
          binderCurRightLift,
          binderCurLeftLift,
          theta,
          bend
        );
      }
    },

    setTargetBookPageTurn(target: 'binder' | string, theta: number, bend: number, visible: boolean) {
      if (target === 'binder') {
        journalRigs.forEach((e) => e.handle.setPageTurn(0, 0, false));
        turningPageMesh.visible = visible && binderFoldCur < 0.12;
        if (turningPageMesh.visible) {
          shapeSewnTurningBinderSheet(
            turningPageGeo,
            pageNu,
            pageNv,
            padW,
            padD,
            binderPadBaseY,
            binderCurRightBlockH,
            binderCurLeftBlockH,
            padH,
            binderArch,
            binderThrowUp,
            binderCurRightLift,
            binderCurLeftLift,
            theta,
            bend
          );
        }
        return;
      }
      turningPageMesh.visible = false;
      journalRigs.forEach((entry, id) => {
        if (id === target) {
          entry.handle.setPageTurn(theta, bend, visible);
        } else {
          entry.handle.setPageTurn(0, 0, false);
        }
      });
    },

    finishTargetBookPageTurn(target: 'binder' | string) {
      if (target === 'binder') {
        turningPageMesh.visible = false;
        // Commit full resting left + right stacks cleanly at touchdown so landed sheet NEVER disappears!
        syncBinderPadBlock(binderCurrentSheet);
        return;
      }
      turningPageMesh.visible = false;
      const entry = journalRigs.get(target);
      if (entry) {
        entry.handle.setPageTurn(0, 0, false);
      }
    },

    classifyClickZone(meta: InteractiveMeta, worldHitPoint: THREE.Vector3): ClickZone {
      if (meta.type === 'book' && meta.bookId) {
        const entry = journalRigs.get(meta.bookId);
        if (!entry) return 'center';
        _localClickPt.copy(worldHitPoint);
        entry.handle.group.worldToLocal(_localClickPt);
        const w = entry.handle.width;
        const d = entry.handle.depth;
        const isOpen = entry.handle.openAmount > 0.35;
        // u: 0 = الحافة اليسرى، 1 = اليمنى — v: 0 = الأعلى (-z)، 1 = الأسفل (+z)
        const u = isOpen ? (_localClickPt.x + w) / (2 * w) : (_localClickPt.x + w * 0.5) / w;
        const v = (_localClickPt.z + d * 0.5) / Math.max(1e-6, d);
        const cornerU = isOpen ? 0.2 : 0.32;
        const cornerV = 0.34;
        // الزاوية السفلية اليمنى: فتح الدفتر / تقليب الورقة التالية
        if (u > 1 - cornerU && v > 1 - cornerV) return 'right_edge';
        // الزاوية العلوية اليسرى: وضع التحرير
        if (u < cornerU && v < cornerV) return 'top_left_corner';
        if (isOpen ? _localClickPt.x < -w * 0.36 : _localClickPt.x < -w * 0.34) return 'left_edge';
        return 'center';
      }

      if (meta.type === 'notebook') {
        _localClickPt.copy(worldHitPoint);
        binderGroup.worldToLocal(_localClickPt);
        if (binderFoldCur > 0.45) {
          return _localClickPt.x > 0.1 ? 'right_edge' : 'center';
        }
        if (_localClickPt.x > 0.54) return 'right_edge';
        if (_localClickPt.x < -0.52) return 'left_edge';
        return 'center';
      }

      if (meta.type === 'calendar') {
        _localClickPt.copy(worldHitPoint);
        folioGroup.worldToLocal(_localClickPt);
        if (_localClickPt.x > folioW * 0.72 || _localClickPt.z > folioD * 0.3) {
          return 'right_edge';
        }
        return 'center';
      }

      return 'center';
    },

    getElementCameraFocus(meta: InteractiveMeta) {
      if (meta.type === 'book' && meta.bookId) {
        const entry = journalRigs.get(meta.bookId);
        if (!entry) return null;
        entry.handle.group.getWorldPosition(_worldFocusPt);
        const isOpen = entry.handle.targetOpen > 0.5 || entry.handle.openAmount > 0.4;
        const lift = isOpen ? 1.55 : 1.18;
        const back = isOpen ? 1.12 : 0.92;
        return {
          pos: [_worldFocusPt.x + 0.08, _worldFocusPt.y + lift, _worldFocusPt.z + back],
          target: [_worldFocusPt.x, _worldFocusPt.y + 0.08, _worldFocusPt.z],
        };
      }
      if (meta.type === 'notebook') {
        binderGroup.getWorldPosition(_worldFocusPt);
        return {
          pos: [_worldFocusPt.x + 0.1, _worldFocusPt.y + 1.66, _worldFocusPt.z + 1.18],
          target: [_worldFocusPt.x, _worldFocusPt.y + 0.06, _worldFocusPt.z],
        };
      }
      if (meta.type === 'calendar') {
        folioGroup.getWorldPosition(_worldFocusPt);
        return {
          pos: [_worldFocusPt.x + 0.78, 2.08, _worldFocusPt.z + 1.38],
          target: [_worldFocusPt.x + 0.8, 0.05, _worldFocusPt.z],
        };
      }
      if (meta.type === 'lamp') {
        return { pos: [2.15, 1.48, 1.56], target: [2.95, 0.44, 0.04] };
      }
      if (meta.type === 'board') {
        return { pos: [-0.04, 1.42, 1.62], target: [-0.04, 1.38, -1.52] };
      }
      if (meta.type === 'wall_shelves') {
        return { pos: [-3.44, 1.54, 1.24], target: [-3.48, 1.48, -1.42] };
      }
      if (meta.type === 'ephemera' && meta.ephemeraId) {
        const rig = ephemeraRigs.get(meta.ephemeraId);
        if (!rig) return null;
        rig.group.getWorldPosition(_worldFocusPt);
        if (rig.item.hostType === 'board') {
          return {
            pos: [_worldFocusPt.x, _worldFocusPt.y + 0.04, _worldFocusPt.z + 1.18],
            target: [_worldFocusPt.x, _worldFocusPt.y, _worldFocusPt.z],
          };
        }
        return {
          pos: [_worldFocusPt.x + 0.06, _worldFocusPt.y + 1.15, _worldFocusPt.z + 0.82],
          target: [_worldFocusPt.x, _worldFocusPt.y, _worldFocusPt.z],
        };
      }
      return null;
    },

    handleBookEdgeAction(target: 'binder' | string, edge: 'right_edge' | 'left_edge') {
      if (target === 'binder') {
        const isClosed = binderFoldTarget > 0.5 || binderFoldCur > 0.45;
        if (isClosed) {
          userRequestedBinderFold = false;
          binderFoldTarget = 0;
          return { action: 'opened', direction: 1, sheet: binderCurrentSheet, total: 100 };
        }
        if (edge === 'right_edge') {
          if (binderCurrentSheet >= 100) {
            // Reached the end of the 100-sheet binder -> finish & fold shut cleanly!
            binderCurrentSheet = 1;
            userRequestedBinderFold = true;
            binderFoldTarget = 1;
            syncBinderPadBlock(binderCurrentSheet);
            return { action: 'finished', direction: 1, sheet: 100, total: 100 };
          }
          const outgoingSheet = binderCurrentSheet;
          binderCurrentSheet += 1;
          // Outgoing sheet lifts off the right; reveal next sheet underneath immediately while keeping left stack until touchdown!
          drawBinderPageToCanvas(
            turningFrontCanvas,
            latestActiveBook,
            latestSelectedDate,
            outgoingSheet,
            100
          );
          turningFrontTex.needsUpdate = true;
          syncBinderPadBlock(binderCurrentSheet, Math.max(0, outgoingSheet - 1));
          return { action: 'flipped', direction: 1, sheet: binderCurrentSheet, total: 100 };
        }
        // Left edge on open binder: flip backward until sheet 1, then fold shut (small full-height flap first, then cover!)
        if (binderCurrentSheet > 1) {
          const prevRightSheet = binderCurrentSheet;
          binderCurrentSheet -= 1;
          // Returning sheet lifts off the left stack (drop left stack by 1 immediately; commit right page on touchdown!)
          drawBinderPageToCanvas(
            turningFrontCanvas,
            latestActiveBook,
            latestSelectedDate,
            binderCurrentSheet,
            100
          );
          turningFrontTex.needsUpdate = true;
          syncBinderPadBlock(prevRightSheet, Math.max(0, binderCurrentSheet - 1));
          return { action: 'flipped', direction: -1, sheet: binderCurrentSheet, total: 100 };
        }
        userRequestedBinderFold = true;
        binderFoldTarget = 1;
        return { action: 'closed', direction: -1, sheet: 1, total: 100 };
      }

      const entry = journalRigs.get(target);
      if (!entry) return null;
      const h = entry.handle;
      const isClosed = h.targetOpen < 0.5 && h.openAmount < 0.4;
      if (isClosed) {
        h.targetOpen = 1;
        return { action: 'opened', direction: 1, sheet: h.currentSheet, total: h.totalSheets };
      }

      if (edge === 'right_edge') {
        if (h.currentSheet >= h.totalSheets) {
          // Reached final sheet of book -> finish & close cleanly back to sheet 1!
          h.setCurrentSheet(1);
          h.targetOpen = 0;
          return { action: 'finished', direction: 1, sheet: h.totalSheets, total: h.totalSheets };
        }
        h.setCurrentSheet(h.currentSheet + 1);
        return { action: 'flipped', direction: 1, sheet: h.currentSheet, total: h.totalSheets };
      }

      // Left edge on open journal: flip back sheet by sheet until sheet 1, then close!
      if (h.currentSheet > 1) {
        h.setCurrentSheet(h.currentSheet - 1);
        return { action: 'flipped', direction: -1, sheet: h.currentSheet, total: h.totalSheets };
      }
      h.targetOpen = 0;
      return { action: 'closed', direction: -1, sheet: 1, total: h.totalSheets };
    },

    setBinderFoldTarget(folded: boolean) {
      userRequestedBinderFold = folded;
      binderFoldTarget = folded ? 1 : 0;
    },

    getBinderFolded() {
      return binderFoldTarget > 0.5;
    },

    toggleJournalOpen(bookId: string) {
      const entry = journalRigs.get(bookId);
      if (!entry) return false;
      const nextOpen = entry.handle.targetOpen < 0.5;
      entry.handle.targetOpen = nextOpen ? 1 : 0;
      return nextOpen;
    },

    setJournalOpen(bookId: string, open: boolean) {
      const entry = journalRigs.get(bookId);
      if (!entry) return;
      entry.handle.targetOpen = open ? 1 : 0;
    },

    advanceStationSheet(delta: number) {
      const stationEntry = stationBookId ? journalRigs.get(stationBookId) : undefined;
      if (stationEntry) {
        if (stationEntry.handle.targetOpen < 0.5) {
          stationEntry.handle.targetOpen = 1;
        }
        const total = stationEntry.handle.totalSheets;
        const nextSheet = THREE.MathUtils.clamp(
          stationEntry.handle.currentSheet + delta,
          1,
          total
        );
        stationEntry.handle.setCurrentSheet(nextSheet);
        return { sheet: nextSheet, total };
      }
      if (binderFoldTarget > 0.5) {
        userRequestedBinderFold = false;
        binderFoldTarget = 0;
      }
      binderCurrentSheet = THREE.MathUtils.clamp(binderCurrentSheet + delta, 1, 100);
      syncBinderPadBlock(binderCurrentSheet);
      return { sheet: binderCurrentSheet, total: 100 };
    },

    getStationBookId() {
      return stationBookId;
    },

    placeBookInStation(bookId: string | null) {
      if (bookId && !journalRigs.has(bookId)) {
        stationBookId = null;
      } else {
        if (stationBookId && stationBookId !== bookId) {
          const prev = journalRigs.get(stationBookId);
          if (prev) prev.handle.targetOpen = 0;
        }
        stationBookId = bookId;
        if (bookId) {
          const next = journalRigs.get(bookId);
          if (next) {
            next.customPos = null;
            next.handle.targetOpen = 1;
          }
          binderCustomPos = null;
        } else {
          binderCustomPos = null;
          userRequestedBinderFold = false;
        }
      }
      syncStationTargets();
    },

    beginDragBook(target: 'binder' | string) {
      if (target === 'binder') {
        activeDragTarget = 'binder';
        dragLastX = binderGroup.position.x;
        dragLastZ = binderGroup.position.z;
        binderFoldTarget = 1;
        stationDropRing.visible = false;
        dropRingOpacityTarget = 0;
        return binderGroup;
      }
      const entry = journalRigs.get(target);
      if (!entry) return null;
      activeDragTarget = target;
      dragLastX = entry.handle.group.position.x;
      dragLastZ = entry.handle.group.position.z;
      // Gently close book while carrying it across the open desk
      entry.handle.targetOpen = 0;
      stationDropRing.visible = false;
      dropRingOpacityTarget = 0;
      return entry.handle.group;
    },

    updateDragPosition(worldX: number, worldZ: number) {
      if (!activeDragTarget) return false;
      // Entire open wooden desk surface is freely usable!
      const clampedX = THREE.MathUtils.clamp(worldX, -3.55, 2.45);
      const clampedZ = THREE.MathUtils.clamp(worldZ, -0.92, 1.24);
      dragLastX = clampedX;
      dragLastZ = clampedZ;
      const distToBinder = Math.hypot(clampedX - binderTargetPos.x, clampedZ - binderTargetPos.z);
      dragHoveringStation = distToBinder < 0.85;

      if (activeDragTarget === 'binder') {
        binderGroup.position.set(clampedX, 0.22, clampedZ);
      } else {
        const entry = journalRigs.get(activeDragTarget);
        if (entry) {
          entry.handle.group.position.set(clampedX, 0.22, clampedZ);
        }
      }
      return dragHoveringStation;
    },

    setPendingBookDropPos(bookId: string, worldX: number, worldZ: number) {
      const clampedX = THREE.MathUtils.clamp(worldX, -3.55, 2.45);
      const clampedZ = THREE.MathUtils.clamp(worldZ, -0.92, 1.24);
      pendingDropPositions.set(bookId, new THREE.Vector3(clampedX, 0.008, clampedZ));
    },

    endDragBook(dropOnStation: boolean, returnedToLibrary = false) {
      const target = activeDragTarget;
      activeDragTarget = null;
      dragHoveringStation = false;
      dropRingOpacityTarget = 0;

      if (returnedToLibrary && target && target !== 'binder') {
        if (stationBookId === target) {
          stationBookId = null;
          binderCustomPos = null;
        }
        syncStationTargets();
        return { stationBookId, draggedTarget: target };
      }

      if (target === 'binder') {
        // Set brown binder down right wherever the user placed it on the open desk!
        const nearHomeStation = Math.hypot(dragLastX - STATION_POS.x, dragLastZ - STATION_POS.z) < 0.7;
        binderCustomPos = nearHomeStation ? null : new THREE.Vector3(dragLastX, 0.0, dragLastZ);
        if (nearHomeStation) {
          stationBookId = null;
        }
        userRequestedBinderFold = false;
        syncStationTargets();
        return { stationBookId, draggedTarget: target };
      }

      if (target && journalRigs.has(target)) {
        const entry = journalRigs.get(target)!;
        const distHome = Math.hypot(dragLastX - entry.homePos.x, dragLastZ - entry.homePos.z);
        const droppedOnBinder =
          dropOnStation || Math.hypot(dragLastX - binderTargetPos.x, dragLastZ - binderTargetPos.z) < 0.78;

        if (distHome < 0.45) {
          // Returned gently to its left cotton-runner spot
          entry.customPos = null;
          if (stationBookId === target) {
            stationBookId = null;
            binderCustomPos = null;
          }
        } else if (droppedOnBinder) {
          // Dropped right onto the brown binder's spot -> smoothly swap places & open!
          entry.customPos = new THREE.Vector3(dragLastX, 0.008, dragLastZ);
          stationBookId = target;
          entry.handle.targetOpen = 1;
          binderCustomPos = null;
        } else {
          // Placed freely anywhere on the open desk -> stays right there!
          entry.customPos = new THREE.Vector3(dragLastX, 0.008, dragLastZ);
        }
        syncStationTargets();
      }
      return { stationBookId, draggedTarget: target };
    },

    stepAnimations(dt: number, isSoftwareGl: boolean) {
      let moving = false;
      const lambda = 9.0;

      // 1. Two-stage Brown Binder Fold (Stage 1: Full-height small flap folds in; Stage 2: Spine + Left cover fold over top!)
      if (Math.abs(binderFoldCur - binderFoldTarget) > 0.002) {
        if (isSoftwareGl) {
          applyBinderFold(binderFoldTarget);
        } else {
          applyBinderFold(THREE.MathUtils.damp(binderFoldCur, binderFoldTarget, 6.8, dt));
          moving = true;
        }
      } else if (binderFoldCur !== binderFoldTarget) {
        applyBinderFold(binderFoldTarget);
      }

      // 2. Brown Binder Glide Position / Rotation / Scale (skipped while actively dragged)
      if (activeDragTarget !== 'binder') {
        if (isSoftwareGl) {
          binderGroup.position.copy(binderTargetPos);
          binderGroup.rotation.y = binderTargetRotY;
          binderGroup.scale.setScalar(binderTargetScale);
        } else {
          const bDist = binderGroup.position.distanceTo(binderTargetPos);
          const bRotD = Math.abs(binderGroup.rotation.y - binderTargetRotY);
          const bScD = Math.abs(binderGroup.scale.x - binderTargetScale);
          if (bDist > 0.003 || bRotD > 0.003 || bScD > 0.003) {
            binderGroup.position.x = THREE.MathUtils.damp(binderGroup.position.x, binderTargetPos.x, lambda, dt);
            binderGroup.position.y = THREE.MathUtils.damp(binderGroup.position.y, binderTargetPos.y, lambda, dt);
            binderGroup.position.z = THREE.MathUtils.damp(binderGroup.position.z, binderTargetPos.z, lambda, dt);
            binderGroup.rotation.y = THREE.MathUtils.damp(binderGroup.rotation.y, binderTargetRotY, lambda, dt);
            const ns = THREE.MathUtils.damp(binderGroup.scale.x, binderTargetScale, lambda, dt);
            binderGroup.scale.setScalar(ns);
            moving = true;
          }
        }
      }

      // 3. Soft-Wrap Leather Journals: Open/Close Cover Articulation + Station/Shelf Glide!
      journalRigs.forEach((entry, id) => {
        const h = entry.handle;
        if (Math.abs(h.openAmount - h.targetOpen) > 0.002) {
          if (isSoftwareGl) {
            h.setOpenAmount(h.targetOpen);
          } else {
            h.setOpenAmount(THREE.MathUtils.damp(h.openAmount, h.targetOpen, 7.2, dt));
            moving = true;
          }
        } else if (h.openAmount !== h.targetOpen) {
          h.setOpenAmount(h.targetOpen);
        }

        if (activeDragTarget !== id) {
          const g = h.group;
          if (isSoftwareGl) {
            g.position.copy(entry.targetPos);
            g.rotation.y = entry.targetRotY;
            g.scale.setScalar(entry.targetScale);
          } else {
            const jDist = g.position.distanceTo(entry.targetPos);
            const jRotD = Math.abs(g.rotation.y - entry.targetRotY);
            const jScD = Math.abs(g.scale.x - entry.targetScale);
            if (jDist > 0.003 || jRotD > 0.003 || jScD > 0.003) {
              g.position.x = THREE.MathUtils.damp(g.position.x, entry.targetPos.x, lambda, dt);
              g.position.y = THREE.MathUtils.damp(g.position.y, entry.targetPos.y, lambda, dt);
              g.position.z = THREE.MathUtils.damp(g.position.z, entry.targetPos.z, lambda, dt);
              g.rotation.y = THREE.MathUtils.damp(g.rotation.y, entry.targetRotY, lambda, dt);
              const ns = THREE.MathUtils.damp(g.scale.x, entry.targetScale, lambda, dt);
              g.scale.setScalar(ns);
              moving = true;
            }
          }
        }
      });

      // 4. Book Station Golden Drop-Zone Ring Glow
      if (Math.abs(stationDropRingMat.opacity - dropRingOpacityTarget) > 0.008) {
        stationDropRingMat.opacity = isSoftwareGl
          ? dropRingOpacityTarget
          : THREE.MathUtils.damp(stationDropRingMat.opacity, dropRingOpacityTarget, 10, dt);
        stationDropRing.visible = stationDropRingMat.opacity > 0.01;
        const ringScale = dragHoveringStation ? 1.06 : 0.96;
        const curRS = THREE.MathUtils.damp(stationDropRing.scale.x, ringScale, 10, dt);
        stationDropRing.scale.setScalar(curRS);
        moving = true;
      } else if (dropRingOpacityTarget === 0) {
        stationDropRingMat.opacity = 0;
        stationDropRing.visible = false;
      }

      // 4B. Board Frame Numeral Buttons & Overhead Pull-Down Chart Physics («لوحة تنزل من فوق»)
      for (const rig of boardButtonRigs) {
        if (Math.abs(rig.pressCur - rig.pressTarget) > 0.004) {
          rig.pressCur = isSoftwareGl
            ? rig.pressTarget
            : THREE.MathUtils.damp(rig.pressCur, rig.pressTarget, 16, dt);
          rig.capMesh.position.z = rig.baseZ + rig.pressCur * 0.002;
          moving = true;
        }
      }

      const dropSettled =
        Math.abs(dropProgress - dropTarget) < 0.002 &&
        Math.abs(dropVelocity) < 0.004 &&
        pendingDropPage === null;

      if (!dropSettled) {
        if (isSoftwareGl) {
          if (pendingDropPage !== null) {
            displayedDropPage = pendingDropPage;
            pendingDropPage = null;
            dropTarget = 1;
            rebuildWallBoard(cachedWallCards, cachedWallThreads);
          }
          dropProgress = dropTarget;
          dropVelocity = 0;
          if (dropTarget === 0) displayedDropPage = null;
          applyDropBoardVisuals();
        } else {
          const safeStep = Math.min(0.04, Math.max(0.001, dt));
          if (dropTarget === 0) {
            // Crisp spring-loaded roll-up retraction back into the top wooden roller box
            dropVelocity = 0;
            dropProgress = THREE.MathUtils.damp(dropProgress, 0, 12.5, safeStep);
            if (dropProgress <= 0.025) {
              dropProgress = 0;
              if (pendingDropPage !== null) {
                displayedDropPage = pendingDropPage;
                pendingDropPage = null;
                dropTarget = 1;
                dropVelocity = 0.55;
                rebuildWallBoard(cachedWallCards, cachedWallThreads);
              } else {
                displayedDropPage = null;
              }
            }
          } else {
            // Weighted pull-down drop from above with subtle damped wooden-dowel spring settle!
            const springK = 78;
            const springDamp = 12.2;
            const accel = (dropTarget - dropProgress) * springK - dropVelocity * springDamp;
            dropVelocity += accel * safeStep;
            dropProgress = THREE.MathUtils.clamp(dropProgress + dropVelocity * safeStep, 0, 1.032);
            if (Math.abs(dropTarget - dropProgress) < 0.002 && Math.abs(dropVelocity) < 0.006) {
              dropProgress = dropTarget;
              dropVelocity = 0;
            }
          }
          applyDropBoardVisuals();
          moving = true;
        }
      }

      // 5. Spatially-Anchored Ephemera (tracks moving/morphing parents + live paper-corner spring physics!)
      elapsedPhysicsSec += dt;
      const ephemeraMoving = syncAllEphemeraAnchors(dt, isSoftwareGl);
      if (ephemeraMoving) {
        moving = true;
      }

      return moving;
    },

    syncTexelDensity(
      camera: THREE.Camera,
      viewportW: number,
      viewportH: number,
      mobileTier: boolean,
      uncappedQuality = false
    ) {
      const updatedBinder = binderTexelSlot.syncWithScreenProjection(
        binderPageMesh,
        camera,
        viewportW,
        viewportH,
        mobileTier,
        binderPageMat,
        uncappedQuality
      );
      if (updatedBinder) {
        binderTurningFrontMat.map = binderTexelSlot.texture;
        binderTurningFrontMat.needsUpdate = true;
      }
      const updatedCal = calTexelSlot.syncWithScreenProjection(
        calSheet,
        camera,
        viewportW,
        viewportH,
        mobileTier,
        calSheetMat,
        uncappedQuality
      );
      return updatedBinder || updatedCal;
    },

    setSceneQualityMode(_mode: RenderQualityPreset) {
      // Keep desk wood clean and free of grid lines across all modes
      deskEditGrid.visible = false;
    },

    updateLODs(camera: THREE.Camera) {
      for (const lod of lodObjects) {
        lod.update(camera);
      }
    },

    updateDust(_elapsedSec: number) {
      // Floating dust dots removed for crisp, blur-free visual clarity
    },

    dispose() {
      ephemeraRigs.forEach((rig) => {
        if (rig.group.parent) rig.group.parent.remove(rig.group);
        rig.dispose();
      });
      ephemeraRigs.clear();
      selFrameGeo.dispose();
      selFrameMat.dispose();
      deskEditGridTex.dispose();
      deskWoodBinding.dispose();
      pbrBindings.forEach((b) => b.dispose());
      bookPbrBindings.forEach((b) => b.dispose());
      wallShelfPbrBindings.forEach((b) => b.dispose());
      wallShelfTitleTextures.forEach((t) => t.dispose());
      bakedDeskMaps.dispose();
      clippedCards.dispose();
      stationDropRing.geometry.dispose();
      stationDropRingMat.dispose();
      binderTexelSlot.dispose();
      turningFrontTex.dispose();
      leftBinderDynamicTex.dispose();
      calTexelSlot.dispose();
      disposeObjectSubtree(root, sharedTextures);
      wallTex.dispose();
      whitePaintBumpTex.dispose();
      dropPanelTextures.forEach((t) => t.dispose());
      boardButtonRigs.forEach((r) => {
        r.activeTex.dispose();
        r.idleTex.dispose();
      });
      sharedTextures.forEach((t) => t.dispose());
    },
  };
}
