import * as THREE from 'three';
import { PAPER_BACKGROUNDS, agePaper, loadPaperBackground, paintPaperBase, paperBackgroundIfReady } from './paperSheet';
import {
  bindSculptedLeatherJournalPBR,
  createReverseRuledPaperTexture,
  type PhotoPBRMaterialBinding,
  type SoftLeatherJournalSkin,
} from './sahifaTextures';

import type { JournalLayoutType } from '../types/sahifa';

export interface SoftLeatherJournalSpec {
  bookId: string;
  bookTitle: string;
  skin: SoftLeatherJournalSkin;
  layout?: JournalLayoutType; // 'band_wrap' | 'trifold_wrap' (full-height flap) | 'tab_buckle' (side snap tab)
  width: number;
  depth: number;
  height: number;
  totalSheets?: number; // Default ~100 sheets (200 pages)
  monogram?: string;
  charmType: 'star' | 'shell' | 'padlock_only';
  hasBinderClipPhoto?: boolean;
  hasTwistedBookmark?: boolean;
  pageStackTex: THREE.Texture;
  pageStackNormalMap?: THREE.Texture;
  contactShadowTex?: THREE.Texture;
  polaroidTex?: THREE.Texture;
  vintageCardTex?: THREE.Texture;
  kraftPaperTex?: THREE.Texture;
  anisotropy: number;
  onTextureReady: () => void;
}

export interface SoftLeatherJournalHandle {
  bookId: string;
  group: THREE.Group;
  rigRoot: THREE.Group;
  shellMesh: THREE.Mesh;
  rightSpreadMesh: THREE.Mesh;
  leftSpreadMesh: THREE.Mesh;
  pbrBinding: PhotoPBRMaterialBinding;
  width: number;
  depth: number;
  totalSheets: number;
  currentSheet: number;
  openAmount: number;
  targetOpen: number;
  setOpenAmount: (open: number) => void;
  setCurrentSheet: (sheet: number) => void;
  setPageTurn: (theta: number, bend: number, visible: boolean) => void;
  evalCoverAnchor: (
    uNorm: number,
    vNorm: number,
    outPos: THREE.Vector3,
    outQuat: THREE.Quaternion
  ) => boolean;
  evalPageAnchor: (
    side: 'left' | 'right',
    uNorm: number,
    vNorm: number,
    outPos: THREE.Vector3,
    outQuat: THREE.Quaternion
  ) => boolean;
  projectWorldToCoverUV: (worldPt: THREE.Vector3) => { u: number; v: number };
  projectWorldToPageUV: (
    worldPt: THREE.Vector3
  ) => { side: 'left' | 'right'; u: number; v: number };
}

interface ShellSurfaceEvaluator {
  evalPoint: (u: number, v: number, open: number, target: THREE.Vector3) => THREE.Vector3;
  evalNormal: (u: number, v: number, open: number, target: THREE.Vector3) => THREE.Vector3;
  shellThick: number;
}

/**
 * Evaluates a continuous, supple, single-sheet wrap-around Traveler's / Louise Carmen leather cover
 * that morphs smoothly from CLOSED (open = 0, U-wrapped with pinched waist) to FLAT OPEN (open = 1, 180° spread)!
 *
 * Coordinate origin sits at the SPINE CENTER LINE (x = 0) so opening expands symmetrically to the left (-X)
 * while the right back cover rests stably on the desk (x in [0, +w]).
 */
function createArticulatedSoftWrapEvaluator(
  w: number,
  d: number,
  h: number,
  shellThick: number
): ShellSurfaceEvaluator {
  const spineR = h * 0.51;
  const flatLen = w - spineR;
  const uSpineStart = 0.365;
  const uSpineEnd = 0.635;
  const yMid = h * 0.5;
  const spineArcLen = Math.PI * (spineR - shellThick * 0.5);

  const evalPoint = (u: number, v: number, open: number, target: THREE.Vector3): THREE.Vector3 => {
    const o = THREE.MathUtils.clamp(open, 0, 1);
    const closedWeight = 1 - o;
    const zNorm = v * 2 - 1; // -1 (top) to +1 (bottom)
    const z = zNorm * (d * 0.5);

    // Re-engineered clean smooth corner rounding & convex cover arch (zero pinched notches or sharp corners!)
    const cornerZone = THREE.MathUtils.clamp((Math.abs(zNorm) - 0.72) / 0.28, 0, 1);
    const edgeRoundPull = (1 - Math.sqrt(Math.max(0, 1 - cornerZone * cornerZone))) * 0.048;
    const zConvexCrown = Math.cos(zNorm * Math.PI * 0.5) * 0.0046 * closedWeight;
    const midFlex = Math.sin(o * Math.PI); // Smooth elastic flex only during mid-turn

    // Spine center shifts gently rightward as U-spine flattens onto desk
    const spineHalfFlat = spineArcLen * 0.5;
    const spineStartX = spineR * closedWeight + spineHalfFlat * o;

    if (u < uSpineStart) {
      // Back/Right cover resting flat & supple on desk: s = 0 at spine tangent, s = 1 at right fore-edge
      const s = 1 - u / uSpineStart;
      const x = spineStartX + s * flatLen - edgeRoundPull * Math.pow(s, 2.2);
      const bottomCushion = Math.sin(s * Math.PI) * 0.0022 * closedWeight;
      const openOuterRelax = Math.pow(s, 2.5) * Math.pow(Math.abs(zNorm), 2.0) * 0.0028 * o;
      const y = shellThick * 0.5 + bottomCushion + openOuterRelax;
      return target.set(x, y, z);
    }

    // Spine wrap angle: sweeps 180 deg when closed (o=0) -> cleanly 0 deg flat when open (o=1)!
    const totalSweep = Math.PI * (1 - o);
    const arcRadius = totalSweep > 0.035 ? spineArcLen / totalSweep : 1e5;

    if (u <= uSpineEnd) {
      const t = (u - uSpineStart) / (uSpineEnd - uSpineStart); // 0 (right/bottom) -> 1 (left/top)
      if (totalSweep <= 0.035) {
        // Fully flat cradled leather spine lying cleanly beneath the open sewn pages
        const x = spineStartX - t * spineArcLen;
        const y = shellThick * 0.5 + Math.sin(t * Math.PI) * 0.0018;
        return target.set(x, y, z);
      }
      const theta = -Math.PI * 0.5 - t * totalSweep;
      // Clean, smooth continuous curved spine (zero raised ribs or bumps!)
      const rx = arcRadius * 1.02;
      const ry = arcRadius;
      // Anchor circle bottom tangent at (spineStartX, shellThick * 0.5)
      const cx = spineStartX;
      const cy = shellThick * 0.5 + arcRadius;
      const x = cx + Math.cos(theta) * rx;
      const y = cy + Math.sin(theta) * ry;
      return target.set(x, y, z);
    }

    // Front/Left cover flap: starts smoothly tangent to the end of the spine arc!
    const s = (u - uSpineEnd) / (1 - uSpineEnd);
    const overhang = 0.028;
    const flapLen = flatLen + overhang;

    let endX: number;
    let endY: number;
    let tanX: number;
    let tanY: number;
    if (totalSweep <= 0.035) {
      endX = spineStartX - spineArcLen;
      endY = shellThick * 0.5;
      tanX = -1;
      tanY = 0;
    } else {
      const endTheta = -Math.PI * 0.5 - totalSweep;
      const rx = arcRadius * 1.02;
      const ry = arcRadius;
      const cx = spineStartX;
      const cy = shellThick * 0.5 + ry;
      endX = cx + Math.cos(endTheta) * rx;
      endY = cy + Math.sin(endTheta) * ry;
      // Tangent direction along increasing u (decreasing theta): (+sin(theta), -cos(theta))
      const rawTx = Math.sin(endTheta) * rx;
      const rawTy = -Math.cos(endTheta) * ry;
      const len = Math.hypot(rawTx, rawTy) || 1;
      tanX = rawTx / len;
      tanY = rawTy / len;
    }
    // Outward normal of the top flap (90° CW from tangent: closed -> (0,+1) UP; open -> (0,-1) DOWN)
    const outX = -tanY;
    const outY = tanX;

    const along = s * flapLen - edgeRoundPull * Math.pow(s, 2.2);
    // Crisp, taut CONVEX arch across the closed cover (strictly positive clearance above 100-sheet page block!)
    const convexArch = (Math.sin(s * Math.PI) * 0.0115 + 0.0055 * (1 - Math.pow(s, 3.2))) * closedWeight;
    const crispForeBevel = -0.0038 * Math.pow(s, 4.0) * closedWeight;
    const suppleTurnLag = -0.018 * Math.pow(s, 2.0) * midFlex;
    // When fully open (o=1), cover rests flat on the desk strictly BELOW left pages (never rises through pages!)
    const openOuterRelax = Math.pow(s, 2.5) * Math.pow(Math.abs(zNorm), 2.0) * 0.0028 * o;

    const normalOffset = convexArch + zConvexCrown + crispForeBevel + suppleTurnLag - openOuterRelax;
    const x = endX + tanX * along + outX * normalOffset;
    const y = Math.max(shellThick * 0.5, endY + tanY * along + outY * normalOffset);
    void yMid;
    return target.set(x, y, z);
  };

  const _p0 = new THREE.Vector3();
  const _pu = new THREE.Vector3();
  const _pv = new THREE.Vector3();
  const _du = new THREE.Vector3();
  const _dv = new THREE.Vector3();

  const evalNormal = (u: number, v: number, open: number, target: THREE.Vector3): THREE.Vector3 => {
    const eps = 0.002;
    const u0 = Math.max(0, u - eps);
    const u1 = Math.min(1, u + eps);
    const v0 = Math.max(0, v - eps);
    const v1 = Math.min(1, v + eps);
    evalPoint(u0, v, open, _p0);
    evalPoint(u1, v, open, _pu);
    _du.subVectors(_pu, _p0);

    evalPoint(u, v0, open, _p0);
    evalPoint(u, v1, open, _pv);
    _dv.subVectors(_pv, _p0);

    target.crossVectors(_dv, _du).normalize();
    return target;
  };

  return { evalPoint, evalNormal, shellThick };
}

/**
 * Builds and updates in-place a watertight, thick 3-material parametric leather wrap BufferGeometry:
 * - Group 0: outer full-grain / croc aniline leather
 * - Group 1: inner velvety suede lining
 * - Group 2: hand-waxed dark burnished leather edge paint (zero bright jagged edge aliasing!)
 */
function createMorphableWrapShellGeometry(
  surf: ShellSurfaceEvaluator,
  nu = 52,
  nv = 20
): { geo: THREE.BufferGeometry; updateMorph: (open: number) => void } {
  const halfT = surf.shellThick * 0.5;
  const cols = nu + 1;
  const rows = nv + 1;
  const gridVerts = cols * rows;
  const rimQuads = nu * 2 + nv * 2;
  const totalVerts = gridVerts * 2 + rimQuads * 4;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const outerIndices: number[] = [];
  const innerIndices: number[] = [];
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
      outerIndices.push(a, c, b, b, c, d);

      const ia = gridVerts + a;
      const ib = gridVerts + b;
      const ic = gridVerts + c;
      const id = gridVerts + d;
      innerIndices.push(ia, ib, ic, ib, id, ic);
    }
  }

  // Pre-build burnished rim index topology & UV coordinates once (dedicated Group 2!)
  let rimVertexCursor = gridVerts * 2;
  const pushRimQuadTopology = () => {
    const base = rimVertexCursor;
    uvs[base * 2] = 0;
    uvs[base * 2 + 1] = 0;
    uvs[(base + 1) * 2] = 1;
    uvs[(base + 1) * 2 + 1] = 0;
    uvs[(base + 2) * 2] = 1;
    uvs[(base + 2) * 2 + 1] = 1;
    uvs[(base + 3) * 2] = 0;
    uvs[(base + 3) * 2 + 1] = 1;
    rimIndices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    rimVertexCursor += 4;
  };
  for (let k = 0; k < rimQuads; k++) pushRimQuadTopology();

  const allIndices = new Uint32Array(
    outerIndices.length + innerIndices.length + rimIndices.length
  );
  allIndices.set(outerIndices, 0);
  allIndices.set(innerIndices, outerIndices.length);
  allIndices.set(rimIndices, outerIndices.length + innerIndices.length);

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const uvAttr = new THREE.BufferAttribute(uvs, 2);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', uvAttr);
  geo.setAttribute('uv2', uvAttr);
  geo.setIndex(new THREE.BufferAttribute(allIndices, 1));
  geo.addGroup(0, outerIndices.length, 0);
  geo.addGroup(outerIndices.length, innerIndices.length, 1);
  geo.addGroup(outerIndices.length + innerIndices.length, rimIndices.length, 2);

  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  const copyVert = (dstIdx: number, srcIdx: number) => {
    positions[dstIdx * 3] = positions[srcIdx * 3];
    positions[dstIdx * 3 + 1] = positions[srcIdx * 3 + 1];
    positions[dstIdx * 3 + 2] = positions[srcIdx * 3 + 2];
  };

  const updateMorph = (open: number) => {
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        surf.evalPoint(u, v, open, p);
        surf.evalNormal(u, v, open, n);
        // Smooth 2-ring hand-burnished cosine edge roll so grazing highlights glide continuously around silhouettes!
        const distFromEdge = Math.min(i, nu - i, j, nv - j);
        const edgeFactor =
          distFromEdge === 0 ? 0.62 : distFromEdge === 1 ? 0.86 : distFromEdge === 2 ? 0.96 : 1.0;
        const localHalfT = halfT * edgeFactor;
        const q = j * cols + i;
        positions[q * 3] = p.x + n.x * localHalfT;
        positions[q * 3 + 1] = p.y + n.y * localHalfT;
        positions[q * 3 + 2] = p.z + n.z * localHalfT;

        const iq = gridVerts + q;
        positions[iq * 3] = p.x - n.x * localHalfT;
        positions[iq * 3 + 1] = p.y - n.y * localHalfT;
        positions[iq * 3 + 2] = p.z - n.z * localHalfT;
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

    for (let i = 0; i < nu; i++) {
      writeRim(i, i + 1, gridVerts + i + 1, gridVerts + i);
    }
    for (let i = 0; i < nu; i++) {
      const o0 = nv * cols + i;
      const o1 = o0 + 1;
      writeRim(o1, o0, gridVerts + o0, gridVerts + o1);
    }
    for (let j = 0; j < nv; j++) {
      const o0 = j * cols;
      const o1 = (j + 1) * cols;
      writeRim(o1, o0, gridVerts + o0, gridVerts + o1);
    }
    for (let j = 0; j < nv; j++) {
      const o0 = j * cols + nu;
      const o1 = (j + 1) * cols + nu;
      writeRim(o0, o1, gridVerts + o1, gridVerts + o0);
    }

    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeTangents();
    geo.computeBoundingSphere();
  };

  updateMorph(0);
  return { geo, updateMorph };
}

/**
 * Builds a rounded-corner, softly beveled leather panel (ExtrudeGeometry) for trifold flaps & snap tabs,
 * mapped onto the front-cover leather UV region so full-grain pores & patina match seamlessly.
 */
function createBeveledLeatherPanelGeo(
  lenX: number,
  thickY: number,
  depthZ: number,
  cornerRad: number
): THREE.BufferGeometry {
  const bevel = Math.min(0.0024, thickY * 0.24);
  const w = Math.max(0.02, lenX - bevel * 2);
  const d = Math.max(0.02, depthZ - bevel * 2);
  const r = Math.min(cornerRad, w * 0.45, d * 0.45);
  const hd = d * 0.5;

  // Shape in XY where X goes 0..w (panel length) and Y goes -hd..+hd (panel depth)
  const s = new THREE.Shape();
  s.moveTo(0, -hd);
  s.lineTo(w - r, -hd);
  s.quadraticCurveTo(w, -hd, w, -hd + r);
  s.lineTo(w, hd - r);
  s.quadraticCurveTo(w, hd, w - r, hd);
  s.lineTo(0, hd);
  s.closePath();

  const extrudeDepth = Math.max(0.001, thickY - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 10,
    curveSegments: 48,
  });

  // Rotate so shape XY maps onto XZ plane (X = 0..lenX, Z = -depthZ/2..+depthZ/2, Y centered at 0)
  geo.rotateX(Math.PI / 2);
  geo.translate(bevel, extrudeDepth * 0.5, 0);

  // Normalize planar UVs onto the clean central front-cover leather texture region (u: 0.72..0.93, v: 0.14..0.86)
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    const uNorm = THREE.MathUtils.clamp(px / Math.max(0.05, lenX), 0, 1);
    const vNorm = THREE.MathUtils.clamp((pz + depthZ * 0.5) / Math.max(0.05, depthZ), 0, 1);
    uv.setXY(i, THREE.MathUtils.lerp(0.73, 0.92, uNorm), THREE.MathUtils.lerp(0.14, 0.86, vNorm));
  }
  uv.needsUpdate = true;
  geo.setAttribute('uv2', uv);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a fine striped woven silk-and-cotton bookbinding headband (endband) texture
 * tucked into the top & bottom spine throat of classic sewn books.
 */
function createHeadbandSilkTexture(
  primaryHex: string,
  stripeHex: string,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 128, 32);

  // Diagonal woven silk threads (classic alternating burgundy/gold or cream/espresso endband stripes!)
  ctx.strokeStyle = stripeHex;
  ctx.lineWidth = 4;
  for (let x = -32; x < 160; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 14, 32);
    ctx.stroke();
  }
  // Micro-weave cross grain
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let y = 0; y < 32; y += 3) {
    ctx.fillRect(0, y, 128, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a woven grosgrain satin bookmark ribbon texture with delicate twill ribs & stitched selvedge edges.
 */
function createSatinRibbonTexture(
  ribbonHex: string,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, 64, 0);
  const c = new THREE.Color(ribbonHex);
  const edge = c.clone().offsetHSL(0, 0.04, -0.09);
  const mid = c.clone().offsetHSL(0, -0.02, 0.06);
  baseGrad.addColorStop(0, `#${edge.getHexString()}`);
  baseGrad.addColorStop(0.14, `#${c.getHexString()}`);
  baseGrad.addColorStop(0.5, `#${mid.getHexString()}`);
  baseGrad.addColorStop(0.86, `#${c.getHexString()}`);
  baseGrad.addColorStop(1, `#${edge.getHexString()}`);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 64, 256);

  // Fine horizontal grosgrain silk ribs
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255, 240, 228, 0.09)' : 'rgba(18, 4, 4, 0.11)';
    ctx.fillRect(0, y, 64, 1);
  }
  // Delicate woven selvedge border shimmer
  ctx.fillStyle = 'rgba(245, 214, 154, 0.22)';
  ctx.fillRect(3, 0, 1.5, 256);
  ctx.fillRect(59.5, 0, 1.5, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a flat, softly twisting silk bookmark ribbon along a 3D curve ending in a classic V-notch swallowtail cut!
 */
function createDrapedRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  ribbonWidth: number,
  segments = 32
): THREE.BufferGeometry {
  const halfW = ribbonWidth * 0.5;
  const cols = 3; // Left edge, Center seam (recessed at tip for V-cut!), Right edge
  const vertCount = (segments + 1) * cols;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3();
  const norm = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, pt);
    curve.getTangentAt(t, tan).normalize();

    side.crossVectors(up, tan);
    if (side.lengthSq() < 1e-5) side.set(1, 0, 0);
    side.normalize();
    norm.crossVectors(tan, side).normalize();

    // Gentle natural silk ribbon twist & micro-curl
    const twist = Math.sin(t * Math.PI * 1.45) * 0.18;
    const cosT = Math.cos(twist);
    const sinT = Math.sin(twist);
    const rx = side.x * cosT + norm.x * sinT;
    const ry = side.y * cosT + norm.y * sinT;
    const rz = side.z * cosT + norm.z * sinT;

    // Classic tailor V-notch swallowtail cut on the final segment!
    const isTip = i === segments;
    const notchBack = isTip ? ribbonWidth * 0.55 : 0;

    const base = i * cols;
    // Left edge (col 0)
    positions[base * 3] = pt.x - rx * halfW;
    positions[base * 3 + 1] = pt.y - ry * halfW;
    positions[base * 3 + 2] = pt.z - rz * halfW;
    uvs[base * 2] = 0;
    uvs[base * 2 + 1] = t;

    // Center spine (col 1 — pulled back at tip for crisp V-notch!)
    positions[(base + 1) * 3] = pt.x - tan.x * notchBack;
    positions[(base + 1) * 3 + 1] = pt.y - tan.y * notchBack + 0.0006;
    positions[(base + 1) * 3 + 2] = pt.z - tan.z * notchBack;
    uvs[(base + 1) * 2] = 0.5;
    uvs[(base + 1) * 2 + 1] = t;

    // Right edge (col 2)
    positions[(base + 2) * 3] = pt.x + rx * halfW;
    positions[(base + 2) * 3 + 1] = pt.y + ry * halfW;
    positions[(base + 2) * 3 + 2] = pt.z + rz * halfW;
    uvs[(base + 2) * 2] = 1;
    uvs[(base + 2) * 2 + 1] = t;
  }

  for (let i = 0; i < segments; i++) {
    const r0 = i * cols;
    const r1 = (i + 1) * cols;
    // Left half strip
    indices.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
    // Right half strip
    indices.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a print-grade 1024x1400 tactile cotton-rag archival spread texture
 * with authentic deep central spine gutter ambient occlusion & subtle edge patina.
 */
function createJournalSpreadCanvasTexture(
  title: string,
  sheetNum: number,
  totalSheets: number,
  side: 'left' | 'right',
  anisotropy: number,
  onReady?: () => void
): THREE.CanvasTexture {
  // مساحة رسم منطقية بعرض 1024 بنسبة صفحة A4 داخل الدفتر، تُرسم على لوحة أدق (١٫٤١×) لوضوح الكتابة
  const w = 1024;
  const h = 1526;
  const PAGE_DPR = 1.414;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * PAGE_DPR);
  canvas.height = Math.round(h * PAGE_DPR);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(PAGE_DPR, 0, 0, PAGE_DPR, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  // ورق الكتب: رقّ عتيق بروح مكتبات القلاع
  const bgUrl = PAPER_BACKGROUNDS[1];
  const seed = (sheetNum * 131 + (side === 'right' ? 17 : 73)) >>> 0;

  const draw = (bg: HTMLImageElement | null) => {
  // الطبقة 1: صورة الورق + ظل الكعب، بقصة ليّنة
  const finishPaper = paintPaperBase(ctx, w, h, {
    bg,
    gutter: side === 'right' ? 'left' : 'right',
    gutterWidth: 135,
    seed,
    softEdge: true,
    fold: null,
  });
  agePaper(ctx, w, h, seed);

  // Layer 2: Ultra-crisp editorial hairline ruling + delicate gilded header divider
  const marginX = 96;
  const topY = 160;
  const bottomY = h - 124;
  const lineStep = 48;

  ctx.strokeStyle = 'rgba(138, 114, 78, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(marginX, 114);
  ctx.lineTo(w - marginX, 114);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(155, 144, 126, 0.36)';
  ctx.lineWidth = 1.4;
  for (let y = topY; y <= bottomY; y += lineStep) {
    ctx.beginPath();
    ctx.moveTo(marginX, y + 0.5);
    ctx.lineTo(w - marginX, y + 0.5);
    ctx.stroke();
  }

  // Layer 3: Multiply-blended ink Arabic typography & live sheet counter (absorbs naturally into paper grain!)
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(54, 44, 34, 0.84)';
  ctx.font = '700 34px Alexandria, Tajawal, sans-serif';
  ctx.fillText(title, w - marginX, 92);

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(116, 100, 80, 0.82)';
  ctx.font = '500 25px Tajawal, sans-serif';
  const counterLabel =
    side === 'right'
      ? sheetNum >= totalSheets
        ? `الورقة الأخيرة · ${sheetNum} / ${totalSheets}`
        : `ورقة ${sheetNum} / ${totalSheets}`
      : sheetNum > 1
        ? `ورقة ${sheetNum - 1} / ${totalSheets}`
        : 'بداية الدفتر';
  ctx.fillText(counterLabel, marginX, 92);

  // Refined bottom folio numeral with subtle ornament
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(122, 106, 86, 0.78)';
  ctx.font = '600 24px Alexandria, sans-serif';
  const pageNum = side === 'right' ? sheetNum * 2 - 1 : Math.max(0, (sheetNum - 1) * 2);
  if (pageNum > 0) {
    ctx.fillText(`— ${pageNum} —`, w * 0.5, h - 52);
  }
  ctx.restore();
  finishPaper();
  tex.needsUpdate = true;
  };

  const ready = paperBackgroundIfReady(bgUrl);
  draw(ready);
  if (!ready) {
    loadPaperBackground(bgUrl).then((img) => {
      if (!img) return;
      draw(img);
      onReady?.();
    });
  }

  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Bookbinding physics profile (inspired by classic Smyth-sewn "2 cotton supers" & soft-glue binding):
 * Computes the exact curved bottom (spine throw-up hollow arch) and curved top (gull-wing saddle arch)
 * for any horizontal fraction u ∈ [0=spine gutter .. 1=outer fore-edge].
 */
export interface SewnProfileSample {
  bottomY: number;
  topY: number;
  shingleTopX: number; // Inward pull of top sheets along the arch (arc-length conservation)
}

export function evalSewnBookProfile(
  u: number,
  stackH: number,
  totalH: number,
  openArch: number,
  sharedThrowUpH: number,
  out: SewnProfileSample
): SewnProfileSample {
  const o = THREE.MathUtils.clamp(openArch, 0, 1);
  const oPow = Math.pow(o, 1.3);

  // 1. Spine "throw-up" hollow arch underneath the gutter: lifts gracefully off the leather cover at u=0
  // and settles flat onto the cover by u ≈ 0.42 (creating the realistic hollow tunnel under the open spine!).
  const bottomY = sharedThrowUpH * Math.exp(-Math.pow(u / 0.21, 1.65));

  // 2. Local paper-stack thickness along u:
  // Compresses gently inside the sewn gutter fold (u=0), lofts smoothly into the gull-wing saddle crest (u≈0.28),
  // and settles cleanly to true stack thickness at the outer fore-edge (u=1).
  const gutterPinchFactor = 1 - 0.3 * oPow * Math.exp(-Math.pow(u / 0.085, 1.45));
  const archShape = Math.sin(Math.pow(u, 0.68) * Math.PI) * (1 - 0.18 * u);
  const archLoft = (0.014 + stackH * 0.36) * oPow * archShape;
  const localThick = Math.max(0.0022, stackH * gutterPinchFactor) + archLoft;

  out.bottomY = bottomY;
  out.topY = bottomY + localThick;

  // 3. Natural fore-edge shingling: upper pages wrap a tighter inner arc around the spine,
  // pulling subtly inward relative to the bottom pages at the outer fore-edge.
  const thicknessRatio = THREE.MathUtils.clamp(stackH / Math.max(0.025, totalH), 0.15, 1);
  out.shingleTopX = -0.026 * oPow * Math.pow(u, 1.35) * thicknessRatio;
  return out;
}

/**
 * Builds a morphable, watertight 6-face Curved Book-Block BufferGeometry for either the right (+1)
 * or left (-1) half of a sewn journal.
 * - Origin x = 0 sits right at the sewn spine edge; y = 0 sits flush on the leather cover surface.
 * - Front (+Z) & Back (-Z) cut faces map UV.v = yFrac ∈ [0..1] so the 100-sheet striations bend
 *   continuously with the saddle arch and spine throw-up hollow!
 * - Material groups: 0 = pageEdgeMat (front, back, fore-edge), 1 = spineLinerMat (inner spine),
 *   2 = creamPaperMat (curved top), 3 = insertCoverMat (curved bottom).
 */
export function createCurvedBookBlockGeometry(
  pageW: number,
  pageD: number,
  sideSign: 1 | -1,
  nu = 28,
  ny = 4
): {
  geo: THREE.BufferGeometry;
  updateBlock: (stackH: number, totalH: number, openArch: number, sharedThrowUpH: number) => void;
} {
  const halfD = pageD * 0.5;
  const cols = nu + 1;
  const rowsY = ny + 1;

  // Vertex counts per face (dedicated vertices per face for crisp crease normals between cut edges and top/bottom!)
  const topVerts = cols * 2;
  const botVerts = cols * 2;
  const frontVerts = cols * rowsY;
  const backVerts = cols * rowsY;
  const foreVerts = 2 * rowsY;
  const spineVerts = 2 * rowsY;

  const offTop = 0;
  const offBot = offTop + topVerts;
  const offFront = offBot + botVerts;
  const offBack = offFront + frontVerts;
  const offFore = offBack + backVerts;
  const offSpine = offFore + foreVerts;
  const totalVerts = offSpine + spineVerts;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  const edgeIndices: number[] = []; // Group 0: front, back, outer fore-edge (striated pages!)
  const spineIndices: number[] = []; // Group 1: inner spine binding edge
  const topIndices: number[] = []; // Group 2: curved top sheet surface
  const botIndices: number[] = []; // Group 3: curved bottom endpaper surface

  const flip = sideSign < 0;
  const pushTri = (arr: number[], a: number, b: number, c: number) => {
    if (flip) arr.push(a, c, b);
    else arr.push(a, b, c);
  };

  // 1. Top & Bottom UVs + Topology
  for (let k = 0; k <= 1; k++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const idxT = offTop + k * cols + i;
      uvs[idxT * 2] = u;
      uvs[idxT * 2 + 1] = 1 - k;

      const idxB = offBot + k * cols + i;
      uvs[idxB * 2] = u;
      uvs[idxB * 2 + 1] = 1 - k;
    }
  }
  for (let i = 0; i < nu; i++) {
    const aT = offTop + i;
    const bT = aT + 1;
    const cT = aT + cols;
    const dT = cT + 1;
    pushTri(topIndices, aT, cT, bT);
    pushTri(topIndices, bT, cT, dT);

    const aB = offBot + i;
    const bB = aB + 1;
    const cB = aB + cols;
    const dB = cB + 1;
    pushTri(botIndices, aB, bB, cB);
    pushTri(botIndices, bB, dB, cB);
  }

  // 2. Front (+Z) & Back (-Z) Cut Edge UVs + Topology (UV.y = yFrac so page lines curve with the arch!)
  for (let r = 0; r <= ny; r++) {
    const yFrac = r / ny;
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const idxF = offFront + r * cols + i;
      uvs[idxF * 2] = u;
      uvs[idxF * 2 + 1] = yFrac;

      const idxBk = offBack + r * cols + i;
      uvs[idxBk * 2] = u;
      uvs[idxBk * 2 + 1] = yFrac;
    }
  }
  for (let r = 0; r < ny; r++) {
    for (let i = 0; i < nu; i++) {
      const aF = offFront + r * cols + i;
      const bF = aF + 1;
      const cF = aF + cols;
      const dF = cF + 1;
      pushTri(edgeIndices, aF, bF, cF);
      pushTri(edgeIndices, bF, dF, cF);

      const aBk = offBack + r * cols + i;
      const bBk = aBk + 1;
      const cBk = aBk + cols;
      const dBk = cBk + 1;
      pushTri(edgeIndices, aBk, cBk, bBk);
      pushTri(edgeIndices, bBk, cBk, dBk);
    }
  }

  // 3. Outer Fore-Edge (u = 1) & Inner Spine Edge (u = 0) UVs + Topology
  for (let r = 0; r <= ny; r++) {
    const yFrac = r / ny;
    for (let k = 0; k <= 1; k++) {
      const idxFo = offFore + r * 2 + k;
      uvs[idxFo * 2] = k;
      uvs[idxFo * 2 + 1] = yFrac;

      const idxSp = offSpine + r * 2 + k;
      uvs[idxSp * 2] = k;
      uvs[idxSp * 2 + 1] = yFrac;
    }
  }
  for (let r = 0; r < ny; r++) {
    const aFo = offFore + r * 2;
    const bFo = aFo + 1;
    const cFo = aFo + 2;
    const dFo = cFo + 1;
    pushTri(edgeIndices, aFo, cFo, bFo);
    pushTri(edgeIndices, bFo, cFo, dFo);

    const aSp = offSpine + r * 2;
    const bSp = aSp + 1;
    const cSp = aSp + 2;
    const dSp = cSp + 1;
    pushTri(spineIndices, aSp, bSp, cSp);
    pushTri(spineIndices, bSp, dSp, cSp);
  }

  const allIndices = new Uint32Array(
    edgeIndices.length + spineIndices.length + topIndices.length + botIndices.length
  );
  let idxCursor = 0;
  allIndices.set(edgeIndices, idxCursor);
  const g0Start = idxCursor;
  idxCursor += edgeIndices.length;

  allIndices.set(spineIndices, idxCursor);
  const g1Start = idxCursor;
  idxCursor += spineIndices.length;

  allIndices.set(topIndices, idxCursor);
  const g2Start = idxCursor;
  idxCursor += topIndices.length;

  allIndices.set(botIndices, idxCursor);
  const g3Start = idxCursor;

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(allIndices, 1));
  geo.addGroup(g0Start, edgeIndices.length, 0);
  geo.addGroup(g1Start, spineIndices.length, 1);
  geo.addGroup(g2Start, topIndices.length, 2);
  geo.addGroup(g3Start, botIndices.length, 3);

  const sample: SewnProfileSample = { bottomY: 0, topY: 0, shingleTopX: 0 };

  const setV = (idx: number, x: number, y: number, z: number) => {
    positions[idx * 3] = x;
    positions[idx * 3 + 1] = y;
    positions[idx * 3 + 2] = z;
  };

  const updateBlock = (
    stackH: number,
    totalH: number,
    openArch: number,
    sharedThrowUpH: number
  ) => {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      evalSewnBookProfile(u, stackH, totalH, openArch, sharedThrowUpH, sample);
      const baseX = u * pageW;
      const topX = sideSign * (baseX + sample.shingleTopX);
      const botX = sideSign * baseX;

      // Top & Bottom faces
      setV(offTop + i, topX, sample.topY, -halfD);
      setV(offTop + cols + i, topX, sample.topY, halfD);

      setV(offBot + i, botX, sample.bottomY, -halfD);
      setV(offBot + cols + i, botX, sample.bottomY, halfD);

      // Front (+Z) & Back (-Z) cut faces with smooth arched vertical layers
      for (let r = 0; r <= ny; r++) {
        const yFrac = r / ny;
        // Subtle convex bow along the vertical shingle curve so the fore-edge feels softly cut, not razor-straight
        const shingleCurve = Math.pow(yFrac, 1.15);
        const x = sideSign * (baseX + sample.shingleTopX * shingleCurve);
        const y = THREE.MathUtils.lerp(sample.bottomY, sample.topY, yFrac);
        setV(offFront + r * cols + i, x, y, halfD);
        setV(offBack + r * cols + i, x, y, -halfD);

        if (i === nu) {
          setV(offFore + r * 2, x, y, -halfD);
          setV(offFore + r * 2 + 1, x, y, halfD);
        }
        if (i === 0) {
          setV(offSpine + r * 2, x, y, -halfD);
          setV(offSpine + r * 2 + 1, x, y, halfD);
        }
      }
    }

    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  };

  updateBlock(0.06, 0.12, 0, 0);
  return { geo, updateBlock };
}

/**
 * Curved arched page mesh for open journal spreads, fanned upper loose sheets,
 * & live 0.5s 3D page-turning animation.
 */
function createJournalCurvedSheetGeo(nu: number, nv: number): THREE.BufferGeometry {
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
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

const _sheetSample: SewnProfileSample = { bottomY: 0, topY: 0, shingleTopX: 0 };

/**
 * Shapes a resting open spread or fanned upper loose drape sheet so it conforms EXACTLY
 * to the underlying Smyth-sewn curved book block (zero clipping, realistic layered fore-edge air gaps!).
 */
export function shapeRestingSewnSheet(
  geo: THREE.BufferGeometry,
  nu: number,
  nv: number,
  pageW: number,
  pageD: number,
  sideSign: 1 | -1,
  baseY: number,
  stackH: number,
  totalH: number,
  openArch: number,
  sharedThrowUpH: number,
  layerLift: number,
  foreCurl: number
) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const flipU = sideSign < 0;
  for (let i = 0; i <= nu; i++) {
    // Keep UV left-to-right readable on both left & right spreads!
    const uGeo = i / nu;
    const uRadial = flipU ? 1 - uGeo : uGeo;
    evalSewnBookProfile(uRadial, stackH, totalH, openArch, sharedThrowUpH, _sheetSample);

    const x = sideSign * (uRadial * pageW + _sheetSample.shingleTopX);
    // Gentle layered paper separation: tight at the sewn spine (uRadial=0), delicately fanned toward the outer edge!
    const archBreath = Math.sin(uRadial * Math.PI) * layerLift * 0.55;
    const outerFan = Math.pow(uRadial, 2.35) * foreCurl;
    const yBase = baseY + _sheetSample.topY + 0.0028 + layerLift * (0.35 + 0.65 * uRadial) + archBreath + outerFan;

    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const zNorm = v * 2 - 1; // -1 (top edge) to +1 (bottom edge)
      // Whisper-subtle organic corner lift so upper sheets feel alive and tactile
      const cornerWave = Math.pow(uRadial, 2.4) * Math.pow(Math.abs(zNorm), 2.0) * foreCurl * 0.42;
      const z = zNorm * (pageD * 0.5);
      pos.setXYZ(j * (nu + 1) + i, x, yBase + cornerWave, z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

/**
 * Shapes the live 3D turning sheet as it lifts off the curved right saddle arch,
 * arcs smoothly over the spine gutter, and lands flush onto the curved left saddle arch.
 */
function shapeJournalSheet(
  geo: THREE.BufferGeometry,
  nu: number,
  nv: number,
  w: number,
  d: number,
  baseY: number,
  rightH: number,
  leftH: number,
  totalH: number,
  sharedThrowUpH: number,
  theta: number,
  bend: number
) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const c = Math.cos(theta);
  const sn = Math.sin(theta);
  const blendLeft = (1 - c) * 0.5; // 0 when on right, 1 when on left
  const activeStackH = THREE.MathUtils.lerp(rightH, leftH, blendLeft);

  evalSewnBookProfile(0, activeStackH, totalH, 1, sharedThrowUpH, _sheetSample);
  const yGutter = baseY + _sheetSample.topY + 0.008;

  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    evalSewnBookProfile(u, activeStackH, totalH, 1, sharedThrowUpH, _sheetSample);
    const s = w * u + _sheetSample.shingleTopX * Math.abs(c);
    const restingY = baseY + _sheetSample.topY + 0.011;
    const saddleOffset = (restingY - yGutter) * Math.abs(c);
    const lag = bend * w * 0.34 * u * u;

    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const cornerLead = bend * 0.042 * u * u * v * sn;
      const x = s * c + (lag + cornerLead) * sn;
      const y =
        yGutter +
        s * sn +
        saddleOffset -
        Math.abs(lag) * c * c * 0.26 +
        Math.abs(cornerLead) * 0.16;
      const z = -d * 0.5 + d * v;
      pos.setXYZ(j * (nu + 1) + i, x, y, z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
}

function createFourPointStarCharm(goldMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const buildStar = (outerR: number, innerR: number, depth: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, outerR);
    shape.quadraticCurveTo(innerR * 0.45, innerR * 0.45, outerR * 0.86, 0);
    shape.quadraticCurveTo(innerR * 0.45, -innerR * 0.45, 0, -outerR);
    shape.quadraticCurveTo(-innerR * 0.45, -innerR * 0.45, -outerR * 0.86, 0);
    shape.quadraticCurveTo(-innerR * 0.45, innerR * 0.45, 0, outerR);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: depth * 0.42,
      bevelSize: outerR * 0.045,
      bevelSegments: 6,
      curveSegments: 32,
    });
    geo.center();
    return new THREE.Mesh(geo, goldMat);
  };

  const mainStar = buildStar(0.068 * scale, 0.022 * scale, 0.008 * scale);
  mainStar.castShadow = true;
  g.add(mainStar);

  const miniStar = buildStar(0.026 * scale, 0.009 * scale, 0.006 * scale);
  miniStar.position.set(0.048 * scale, 0.032 * scale, 0.002 * scale);
  g.add(miniStar);

  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.011 * scale, 0.0026 * scale, 18, 36), goldMat);
  bail.position.set(0, 0.068 * scale, 0);
  g.add(bail);

  return g;
}

function createShellAndFishCharms(goldMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const shellShape = new THREE.Shape();
  shellShape.moveTo(0, 0.038);
  shellShape.bezierCurveTo(0.048, 0.03, 0.056, -0.018, 0.032, -0.044);
  shellShape.quadraticCurveTo(0, -0.058, -0.032, -0.044);
  shellShape.bezierCurveTo(-0.056, -0.018, -0.048, 0.03, 0, 0.038);
  const shellGeo = new THREE.ExtrudeGeometry(shellShape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 6,
    curveSegments: 32,
  });
  shellGeo.center();
  const shell = new THREE.Mesh(shellGeo, goldMat);
  shell.position.set(0.042, 0.004, 0.025);
  shell.rotation.z = -0.18;
  shell.castShadow = true;
  g.add(shell);

  const fishShape = new THREE.Shape();
  fishShape.moveTo(0, 0.038);
  fishShape.quadraticCurveTo(0.018, 0.006, 0.008, -0.026);
  fishShape.lineTo(0.018, -0.044);
  fishShape.lineTo(0, -0.036);
  fishShape.lineTo(-0.018, -0.044);
  fishShape.lineTo(-0.008, -0.026);
  fishShape.quadraticCurveTo(-0.018, 0.006, 0, 0.038);
  const fishGeo = new THREE.ExtrudeGeometry(fishShape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.002,
    bevelSegments: 6,
    curveSegments: 32,
  });
  fishGeo.center();
  const fish = new THREE.Mesh(fishGeo, goldMat);
  fish.position.set(-0.036, 0.003, 0.032);
  fish.rotation.z = 0.24;
  fish.castShadow = true;
  g.add(fish);
  return g;
}

function createMiniPadlockCharm(goldMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.032, 0.014), goldMat);
  body.position.y = -0.026;
  g.add(body);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.0025, 16, 36, Math.PI), goldMat);
  shackle.position.y = -0.008;
  g.add(shackle);
  return g;
}

/**
 * Builds a complete, OPENABLE 100-Sheet Soft-Wrap Leather Journal Rig!
 * Closed (open=0): Sculpted pinched leather wrap with brass eyelets, elastic cord, charms & recessed inserts.
 * Open (open=1): Continuous leather sheet unfolds flat on the desk revealing ~100 cotton sheets split into
 * left & right dynamic stacks with arched open pages and a live 3D curved page-turning mesh!
 */
export function buildSoftWrapLeatherJournal(spec: SoftLeatherJournalSpec): SoftLeatherJournalHandle {
  const { width: bW, depth: bD, height: bH } = spec;
  const layout: JournalLayoutType = spec.layout || 'band_wrap';
  const totalSheets = spec.totalSheets ?? 100;
  const group = new THREE.Group();
  // ~2.6mm full-grain vegetable-tanned leather hide thickness so true 2mm (±1mm) 3D displacement never pierces inner suede
  const shellThick = 0.0168;

  // Offset inner container so when closed (open=0), visual center aligns with group origin (x = 0)
  const rigRoot = new THREE.Group();
  group.add(rigRoot);

  const surf = createArticulatedSoftWrapEvaluator(bW, bD, bH, shellThick);
  // Ultra-high-density 280x120 tessellation (33,600 outer vertices) so real 2mm leather displacement carves crisp 3D topography!
  const { geo: shellGeo, updateMorph } = createMorphableWrapShellGeometry(surf, 280, 120);

  const fallbackColor: Record<SoftLeatherJournalSkin, number> = {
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
  const edgePaintColor: Record<SoftLeatherJournalSkin, number> = {
    croc_oxblood: 0x2a0b10,
    espresso_supple: 0x1e110c,
    hornback_cognac: 0x3a1d0d,
    croc_forest: 0x10251a,
    obsidian_wrinkled: 0x141312,
    pony_cowhide: 0x3d2e24,
    pony_zebra: 0x1f1d1b,
    pony_dalmatian: 0x22201e,
    croc_cowhide_split: 0x251610,
    espresso_ribbon_charms: 0x160e0b,
    croc_burgundy_pearls: 0x340812,
    traveler_distressed_pen: 0x2a1810,
    wrap_flap_laced_pen: 0x4a2f20,
    deckle_grimoire_strap: 0x432a1d,
    crisscross_buffalo_wrap: 0x57331d,
  };
  const suedeColor: Record<SoftLeatherJournalSkin, number> = {
    croc_oxblood: 0x69343b,
    espresso_supple: 0x564035,
    hornback_cognac: 0x7a4e33,
    croc_forest: 0x335342,
    obsidian_wrinkled: 0x423e3b,
    pony_cowhide: 0xc2bcb2,
    pony_zebra: 0xbeb8ae,
    pony_dalmatian: 0xc6c0b6,
    croc_cowhide_split: 0xbcb5aa,
    espresso_ribbon_charms: 0x382822,
    croc_burgundy_pearls: 0x6e2332,
    traveler_distressed_pen: 0x5d3d2b,
    wrap_flap_laced_pen: 0x71503c,
    deckle_grimoire_strap: 0x684a37,
    crisscross_buffalo_wrap: 0x805438,
  };
  const cordColor: Record<SoftLeatherJournalSkin, number> = {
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
    traveler_distressed_pen: 0x3c2419,
    wrap_flap_laced_pen: 0x4b2f20,
    deckle_grimoire_strap: 0x462c1e,
    crisscross_buffalo_wrap: 0x5a341e,
  };

  const outerLeatherMat = new THREE.MeshPhysicalMaterial({
    color: fallbackColor[spec.skin],
    roughness: 0.54,
    metalness: 0.02,
    ior: 1.48,
    specularIntensity: 0.62,
    envMapIntensity: 1.35,
  });

  // Interior leather: exact same grain/hide texture as exterior, slightly lighter & cleanly desaturated!
  const innerSuedeMat = new THREE.MeshPhysicalMaterial({
    color: suedeColor[spec.skin],
    roughness: 0.92,
    metalness: 0.0,
    sheen: 0.48,
    sheenColor: new THREE.Color(suedeColor[spec.skin]).offsetHSL(0, -0.12, 0.14),
    sheenRoughness: 0.82,
  });

  const extraOwnedTextures: THREE.Texture[] = [];
  // دفاتر الأحزمة: جلد الغلاف بتضاريس خفيفة، والأحزمة جلد بتضاريس الغلاف البارزة الحالية
  const reliefStrapMats: THREE.MeshPhysicalMaterial[] = [];
  const COVER_RELIEF_FACTOR = 0.3;
  let reliefAppliedFor: THREE.Texture | null = null;
  let reliefSetScale = -1;
  const applyStrapRelief = () => {
    if (reliefStrapMats.length === 0) return;
    const nm = outerLeatherMat.normalMap;
    if (!nm) return;
    if (nm === reliefAppliedFor && Math.abs(outerLeatherMat.normalScale.x - reliefSetScale) < 1e-6) return;
    const strong = outerLeatherMat.normalScale.clone();
    for (const m of reliefStrapMats) {
      const old = m.normalMap;
      const strapNm = nm.clone();
      strapNm.wrapS = THREE.RepeatWrapping;
      strapNm.wrapT = THREE.RepeatWrapping;
      strapNm.repeat.set(2, 0.08);
      strapNm.needsUpdate = true;
      m.normalMap = strapNm;
      m.normalScale.copy(strong);
      m.needsUpdate = true;
      if (old && old !== nm) old.dispose();
      extraOwnedTextures.push(strapNm);
    }
    outerLeatherMat.normalScale.multiplyScalar(COVER_RELIEF_FACTOR);
    outerLeatherMat.displacementScale *= COVER_RELIEF_FACTOR;
    outerLeatherMat.bumpScale *= COVER_RELIEF_FACTOR;
    outerLeatherMat.needsUpdate = true;
    reliefAppliedFor = nm;
    reliefSetScale = outerLeatherMat.normalScale.x;
  };
  const pbrBindingRaw = bindSculptedLeatherJournalPBR(outerLeatherMat, {
    skin: spec.skin,
    monogram: undefined,
    anisotropy: spec.anisotropy,
    resolution: 2048,
    enableDisplacement: true,
    innerMaterial: innerSuedeMat,
    onReady: () => {
      outerLeatherMat.color.setHex(0xffffff);
      applyStrapRelief();
      spec.onTextureReady();
    },
  });
  const pbrBinding: PhotoPBRMaterialBinding = {
    dispose() {
      pbrBindingRaw.dispose();
      extraOwnedTextures.forEach((t) => t.dispose());
    },
  };

  // Re-engineered smooth hand-waxed burnished leather edge (silky micro-specular contour visible even from afar!)
  const edgeBurnishMat = new THREE.MeshPhysicalMaterial({
    color: edgePaintColor[spec.skin],
    roughness: 0.36,
    metalness: 0.0,
    clearcoat: 0.34,
    clearcoatRoughness: 0.28,
    sheen: 0.25,
    sheenColor: new THREE.Color(edgePaintColor[spec.skin]).offsetHSL(0, -0.05, 0.22),
    sheenRoughness: 0.58,
    envMapIntensity: 1.15,
  });

  const shellMesh = new THREE.Mesh(shellGeo, [outerLeatherMat, innerSuedeMat, edgeBurnishMat]);
  shellMesh.castShadow = true;
  shellMesh.receiveShadow = true;
  shellMesh.frustumCulled = false;
  rigRoot.add(shellMesh);

  // Grounded dynamic contact shadow plane traveling smoothly with every book (expands as book opens flat!)
  let bookContactShadow: THREE.Mesh | null = null;
  if (spec.contactShadowTex) {
    const shGeo = new THREE.PlaneGeometry(1, 1);
    shGeo.rotateX(-Math.PI / 2);
    bookContactShadow = new THREE.Mesh(
      shGeo,
      new THREE.MeshBasicMaterial({
        map: spec.contactShadowTex,
        transparent: true,
        opacity: 0.46,
        depthWrite: false,
      })
    );
    bookContactShadow.position.set(0, 0.0016, 0);
    bookContactShadow.renderOrder = 0;
    group.add(bookContactShadow);
  }

  // Procedural hammered artisanal gold micro-bump texture so flat coins/hearts catch direct light across every dimple
  const hammerCanvas = document.createElement('canvas');
  hammerCanvas.width = 256;
  hammerCanvas.height = 256;
  const hCtx = hammerCanvas.getContext('2d')!;
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    const hx = ((i * 73.13) % 256);
    const hy = ((i * 137.41) % 256);
    const hr = 8 + (i % 11);
    const grad = hCtx.createRadialGradient(hx, hy, 0, hx, hy, hr);
    grad.addColorStop(0, 'rgba(35,35,35,0.42)');
    grad.addColorStop(0.75, 'rgba(195,195,195,0.28)');
    grad.addColorStop(1, 'rgba(128,128,128,0)');
    hCtx.fillStyle = grad;
    hCtx.beginPath();
    hCtx.arc(hx, hy, hr, 0, Math.PI * 2);
    hCtx.fill();
  }
  const hammeredGoldBumpTex = new THREE.CanvasTexture(hammerCanvas);
  hammeredGoldBumpTex.wrapS = THREE.RepeatWrapping;
  hammeredGoldBumpTex.wrapT = THREE.RepeatWrapping;
  hammeredGoldBumpTex.repeat.set(2.5, 2.5);
  hammeredGoldBumpTex.anisotropy = Math.max(1, spec.anisotropy);
  hammeredGoldBumpTex.needsUpdate = true;
  extraOwnedTextures.push(hammeredGoldBumpTex);

  const goldHardwareMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    metalness: 0.84,
    roughness: 0.24,
    bumpMap: hammeredGoldBumpTex,
    bumpScale: 0.0024,
    envMapIntensity: 0.62,
  });

  // -------------------------------------------------------------------------
  // 2. ~100-SHEET COTTON PAPER BLOCK (Right Stack + Left Stack + Open Spread + Live 3D Turning Page!)
  // -------------------------------------------------------------------------
  const maxBlockH = bH - shellThick * 2.55; // ~100 sheets tucked cleanly inside convex leather cover!
  const pageW = bW - 0.12;
  const pageD = bD - 0.095;
  const spineHingeX = bH * 0.51; // Exact inner spine crease X

  const insertCoverHex =
    spec.skin === 'croc_oxblood'
      ? 0xe3c2c6
      : spec.skin === 'espresso_supple'
        ? 0x591822
        : 0xd9ccb6;
  const insertCoverMat = new THREE.MeshStandardMaterial({ color: insertCoverHex, roughness: 0.84 });
  const pageEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xfffcf6,
    map: spec.pageStackTex,
    normalMap: spec.pageStackNormalMap ?? null,
    normalScale: new THREE.Vector2(0.84, 0.84),
    roughness: 0.84,
    metalness: 0.0,
  });
  const creamPaperMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.9 });

  const spineLinerMat = new THREE.MeshStandardMaterial({
    color: 0xe6ded0, // Natural woven cotton-super cloth backing
    roughness: 0.95,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  // Right curved Smyth-sewn book block (morphs from neat closed slab to curved gull-wing saddle arch with spine throw-up hollow!)
  const rightBlock = createCurvedBookBlockGeometry(pageW, pageD, 1, 96, 28);
  const rightStackMesh = new THREE.Mesh(rightBlock.geo, [
    pageEdgeMat,
    spineLinerMat,
    creamPaperMat,
    insertCoverMat,
  ]);
  rightStackMesh.castShadow = true;
  rightStackMesh.receiveShadow = true;
  rightStackMesh.frustumCulled = false;
  rigRoot.add(rightStackMesh);

  // Authentic woven silk bookbinding headbands (endbands) tucked cleanly at top & bottom spine throat!
  const headbandTex = createHeadbandSilkTexture(
    spec.skin === 'croc_forest' ? '#1E4631' : '#7D1E26',
    '#E8CFA0',
    spec.anisotropy
  );
  extraOwnedTextures.push(headbandTex);
  const headbandMat = new THREE.MeshPhysicalMaterial({
    map: headbandTex,
    roughness: 0.72,
    sheen: 0.65,
    sheenColor: new THREE.Color(0xf5e2bc),
    sheenRoughness: 0.55,
  });
  const headbandGeo = new THREE.CylinderGeometry(0.011, 0.011, maxBlockH * 0.96, 56);
  const topHeadband = new THREE.Mesh(headbandGeo, headbandMat);
  const botHeadband = new THREE.Mesh(headbandGeo, headbandMat);
  topHeadband.position.set(spineHingeX - 0.008, shellThick + maxBlockH * 0.5 + 0.004, -pageD * 0.5 + 0.004);
  botHeadband.position.set(spineHingeX - 0.008, shellThick + maxBlockH * 0.5 + 0.004, pageD * 0.5 - 0.004);
  rigRoot.add(topHeadband, botHeadband);

  // Subtle divider band visible on fore-edge when closed showing 2 bound 50-sheet signatures (= 100 sheets total!)
  const midCardSheet = new THREE.Mesh(
    new THREE.BoxGeometry(pageW * 0.96, 0.0034, pageD * 0.98),
    insertCoverMat
  );
  rigRoot.add(midCardSheet);

  // Shared Left-Half Pivot Group so curved left stack, loose drape sheets & readable spread stay glued together at EVERY opening angle!
  const leftPageGroup = new THREE.Group();
  rigRoot.add(leftPageGroup);

  // Left curved Smyth-sewn book block (rises smoothly as you open & flip through all 100 sheets!)
  const leftBlock = createCurvedBookBlockGeometry(pageW, pageD, -1, 96, 28);
  const leftStackMesh = new THREE.Mesh(leftBlock.geo, [
    pageEdgeMat,
    spineLinerMat,
    creamPaperMat,
    insertCoverMat,
  ]);
  leftStackMesh.castShadow = true;
  leftStackMesh.receiveShadow = true;
  leftStackMesh.frustumCulled = false;
  leftPageGroup.add(leftStackMesh);

  // Woven "cotton super" spine arch bridge spanning the hollow throw-up tunnel underneath the gutter!
  const bridgeNu = 64;
  const spineBridgeGeo = createJournalCurvedSheetGeo(bridgeNu, 2);
  const spineBridgeMesh = new THREE.Mesh(spineBridgeGeo, spineLinerMat);
  spineBridgeMesh.receiveShadow = true;
  spineBridgeMesh.frustumCulled = false;
  spineBridgeMesh.visible = false;
  rigRoot.add(spineBridgeMesh);

  // Organic loose kraft slip tucked cleanly inside the right fore-edge (never pokes through top cover!)
  const looseSlip = new THREE.Mesh(
    new THREE.BoxGeometry(pageW * 0.62, 0.0028, pageD * 0.36),
    new THREE.MeshStandardMaterial({
      color: 0xf6efe2,
      map: spec.kraftPaperTex || null,
      roughness: 0.88,
    })
  );
  looseSlip.rotation.y = 0.055;
  looseSlip.castShadow = false;
  rigRoot.add(looseSlip);

  // Open Arched Left & Right Cotton Spreads + Fanned Upper Loose Drape Sheets per side + Live 3D Turning Page!
  const sheetNu = 84;
  const sheetNv = 32;
  const layerNv = 18;
  let currentSheet = 18; // Opens naturally around sheet 18 of 100 so both left & right curved stacks show rich thickness!
  let rightTex = createJournalSpreadCanvasTexture(
    spec.bookTitle,
    currentSheet,
    totalSheets,
    'right',
    spec.anisotropy,
    spec.onTextureReady
  );
  let leftTex = createJournalSpreadCanvasTexture(
    spec.bookTitle,
    currentSheet,
    totalSheets,
    'left',
    spec.anisotropy,
    spec.onTextureReady
  );

  const rightSpreadMat = new THREE.MeshStandardMaterial({
    map: rightTex,
    roughness: 0.86,
    alphaTest: 0.5, // قصة الورقة الليّنة والثنية
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const leftSpreadMat = new THREE.MeshStandardMaterial({
    map: leftTex,
    roughness: 0.86,
    alphaTest: 0.5, // قصة الورقة الليّنة والثنية
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const turningBackTex = createReverseRuledPaperTexture(spec.anisotropy, false);
  const turningBackMat = new THREE.MeshStandardMaterial({
    map: turningBackTex,
    roughness: 0.88,
    side: THREE.BackSide,
  });
  const drapeSheetMatLight = new THREE.MeshStandardMaterial({
    color: 0xf4eee2,
    roughness: 0.89,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const drapeSheetMatShade = new THREE.MeshStandardMaterial({
    color: 0xe6dccb,
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  // Count-accurate fanned paper sheet pools: up to 5 right sheets (thinning as you read) & 10 left turned sheets (growing 1-by-1 per turn!)
  const MAX_RIGHT_LAYERS = 5;
  const MAX_LEFT_LAYERS = 10;
  const rightSheetLayers: { geo: THREE.BufferGeometry; mesh: THREE.Mesh }[] = [];
  for (let k = 0; k < MAX_RIGHT_LAYERS; k++) {
    const geo = createJournalCurvedSheetGeo(sheetNu, layerNv);
    const mesh = new THREE.Mesh(geo, k % 2 === 0 ? drapeSheetMatShade : drapeSheetMatLight);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    rigRoot.add(mesh);
    rightSheetLayers.push({ geo, mesh });
  }

  const leftSheetLayers: { geo: THREE.BufferGeometry; mesh: THREE.Mesh }[] = [];
  for (let k = 0; k < MAX_LEFT_LAYERS; k++) {
    const geo = createJournalCurvedSheetGeo(sheetNu, layerNv);
    const mesh = new THREE.Mesh(geo, k % 2 === 0 ? drapeSheetMatShade : drapeSheetMatLight);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    leftPageGroup.add(mesh);
    leftSheetLayers.push({ geo, mesh });
  }

  const rightSpreadGeo = createJournalCurvedSheetGeo(sheetNu, sheetNv);
  const rightSpreadMesh = new THREE.Mesh(rightSpreadGeo, rightSpreadMat);
  rightSpreadMesh.receiveShadow = true;
  rightSpreadMesh.castShadow = false;
  rightSpreadMesh.frustumCulled = false;
  rigRoot.add(rightSpreadMesh);

  const leftSpreadGeo = createJournalCurvedSheetGeo(sheetNu, sheetNv);
  const leftSpreadMesh = new THREE.Mesh(leftSpreadGeo, leftSpreadMat);
  leftSpreadMesh.receiveShadow = true;
  leftSpreadMesh.castShadow = false;
  leftSpreadMesh.frustumCulled = false;
  leftPageGroup.add(leftSpreadMesh);

  // Two-sided turning page (FrontSide front text + BackSide clean reverse ruled page -> ZERO mirrored text!)
  const turningGeo = createJournalCurvedSheetGeo(sheetNu, sheetNv);
  const turningMesh = new THREE.Group();
  const turningFrontMat = new THREE.MeshStandardMaterial({
    map: rightTex,
    roughness: 0.86,
    alphaTest: 0.5,
    side: THREE.FrontSide,
  });
  const turningFront = new THREE.Mesh(turningGeo, turningFrontMat);
  turningFront.castShadow = true;
  turningFront.receiveShadow = true;
  turningFront.frustumCulled = false;
  const turningBack = new THREE.Mesh(turningGeo, turningBackMat);
  turningBack.receiveShadow = true;
  turningBack.frustumCulled = false;
  turningMesh.add(turningFront, turningBack);
  turningMesh.visible = false;
  rigRoot.add(turningMesh);

  // -------------------------------------------------------------------------
  // 3. ARTISAN TIED DOUBLE-WRAP BINDING CORD + SCULPTED KNOT & DRAPED TAILS
  //    (Physically ties EVERY closed journal cleanly — zero gold squares/eyelets/studs!)
  // -------------------------------------------------------------------------
  const cordRadius = 0.0056;
  const hasFlap = layout === 'trifold_wrap' || layout === 'tab_buckle';
  const flapThickForCord = hasFlap ? shellThick * 0.96 : 0;
  const tmpP = new THREE.Vector3();
  const tmpN = new THREE.Vector3();
  const cordV = 0.5;

  // Fine braided waxed-cord bump texture so macro close-ups reveal real twisted cord fibers
  const cordTexCanvas = document.createElement('canvas');
  cordTexCanvas.width = 256;
  cordTexCanvas.height = 64;
  const ctCtx = cordTexCanvas.getContext('2d')!;
  ctCtx.fillStyle = '#9e968c';
  ctCtx.fillRect(0, 0, 256, 64);
  for (let x = -64; x < 320; x += 10) {
    ctCtx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctCtx.lineWidth = 3.2;
    ctCtx.beginPath();
    ctCtx.moveTo(x, 0);
    ctCtx.lineTo(x + 28, 64);
    ctCtx.stroke();
    ctCtx.strokeStyle = 'rgba(20,14,10,0.34)';
    ctCtx.lineWidth = 2.0;
    ctCtx.beginPath();
    ctCtx.moveTo(x + 4, 0);
    ctCtx.lineTo(x + 32, 64);
    ctCtx.stroke();
  }
  const cordBumpTex = new THREE.CanvasTexture(cordTexCanvas);
  cordBumpTex.wrapS = THREE.RepeatWrapping;
  cordBumpTex.wrapT = THREE.RepeatWrapping;
  cordBumpTex.repeat.set(18, 2);
  cordBumpTex.anisotropy = Math.max(1, spec.anisotropy);
  cordBumpTex.needsUpdate = true;
  extraOwnedTextures.push(cordBumpTex);

  const cordMat = new THREE.MeshPhysicalMaterial({
    color: cordColor[spec.skin],
    bumpMap: cordBumpTex,
    bumpScale: 0.0036,
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.0,
    envMapIntensity: 0.22,
  });

  const tiedCordGroup = new THREE.Group();
  rigRoot.add(tiedCordGroup);

  const buildWrapCordLoop = (vCenter: number, zWobble: number, extraRadial: number) => {
    const pts: THREE.Vector3[] = [];
    // Clear +1mm raised leather terrain peaks cleanly so braided cords never sink into leather crests
    const baseOffset = shellThick * 0.5 + cordRadius * 0.65 + extraRadial + 0.0048;
    const samples = 180;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      // Gently cross slightly across the front cover so the two wraps look hand-tied
      const vLocal = THREE.MathUtils.clamp(
        vCenter + Math.sin(u * Math.PI * 2) * zWobble,
        0.18,
        0.82
      );
      surf.evalPoint(u, vLocal, 0, tmpP);
      surf.evalNormal(u, vLocal, 0, tmpN);
      // Clear the folded front flap smoothly on trifold_wrap / tab_buckle covers!
      const flapLift = hasFlap && u > 0.76 ? flapThickForCord + 0.004 : 0;
      const off = baseOffset + flapLift;
      pts.push(
        new THREE.Vector3(
          tmpP.x + tmpN.x * off,
          tmpP.y + tmpN.y * off,
          tmpP.z + tmpN.z * off
        )
      );
    }

    const topLip = pts[pts.length - 1];
    const botLip = pts[0];
    const edgeX = Math.max(topLip.x, botLip.x) + (hasFlap ? flapThickForCord * 0.92 : 0) + cordRadius * 0.35;
    const foreSteps = 20;
    for (let k = 1; k < foreSteps; k++) {
      const t = k / foreSteps;
      const y = THREE.MathUtils.lerp(topLip.y, botLip.y, t);
      const zFore = THREE.MathUtils.lerp(topLip.z, botLip.z, t);
      const bulge = Math.sin(t * Math.PI) * cordRadius * 0.45;
      pts.push(new THREE.Vector3(edgeX + bulge, y, zFore));
    }

    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 240, cordRadius, 24, true), cordMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const isEspressoRibbonCharms = spec.skin === 'espresso_ribbon_charms';
  const isBurgundyPearls = spec.skin === 'croc_burgundy_pearls';
  const isTravelerDistressedPen = spec.skin === 'traveler_distressed_pen';
  const isWrapFlapLacedPen = spec.skin === 'wrap_flap_laced_pen';
  const isDeckleGrimoireStrap = spec.skin === 'deckle_grimoire_strap';
  const isCrisscrossBuffaloWrap = spec.skin === 'crisscross_buffalo_wrap';

  // Helper: Builds a high-precision, hand-beveled flat leather strap wrapping continuously around the closed notebook waist.
  // Optional frontFlapLift lifts smoothly ONLY across the overlapping front wrap flap so spine & back cover stay tightly hugged!
  const buildFlatLeatherWrapStrap = (
    vCenter: number,
    vTiltAmp: number,
    strapW: number,
    strapT: number,
    extraRadial: number,
    mat: THREE.Material,
    frontFlapLift = 0
  ) => {
    const centerPts: THREE.Vector3[] = [];
    const normals: THREE.Vector3[] = [];
    // Account for +1mm leather terrain peaks so strap rests crisply atop leather texture without clipping
    const baseOffset = shellThick * 0.5 + strapT * 0.5 + extraRadial + 0.0042;
    const samples = 220;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const vLocal = THREE.MathUtils.clamp(
        vCenter + Math.sin(u * Math.PI * 2 - 0.55) * vTiltAmp,
        0.16,
        0.84
      );
      surf.evalPoint(u, vLocal, 0, tmpP);
      surf.evalNormal(u, vLocal, 0, tmpN);
      const layoutFlapLift = hasFlap && u > 0.76 ? flapThickForCord + 0.004 : 0;
      const customFlapLift =
        frontFlapLift > 0 ? frontFlapLift * THREE.MathUtils.smoothstep(u, 0.70, 0.81) : 0;
      const off = baseOffset + layoutFlapLift + customFlapLift;
      centerPts.push(
        new THREE.Vector3(
          tmpP.x + tmpN.x * off,
          tmpP.y + tmpN.y * off,
          tmpP.z + tmpN.z * off
        )
      );
      normals.push(tmpN.clone().normalize());
    }
    const topLip = centerPts[centerPts.length - 1];
    const botLip = centerPts[0];
    const lipR = Math.max(0.012, shellThick * 0.5 + strapT + flapThickForCord + frontFlapLift * 0.45);
    const edgeX = Math.max(topLip.x, botLip.x) + (hasFlap ? flapThickForCord * 0.92 : 0);
    const foreSteps = 32;
    for (let k = 1; k < foreSteps; k++) {
      const t = k / foreSteps;
      const y = THREE.MathUtils.lerp(topLip.y, botLip.y, t);
      const zFore = THREE.MathUtils.lerp(topLip.z, botLip.z, t);
      const bulge = Math.sin(t * Math.PI) * lipR * 0.34;
      centerPts.push(new THREE.Vector3(edgeX + lipR * 0.38 + bulge * 0.24, y, zFore));
      normals.push(new THREE.Vector3(1, (0.5 - t) * 0.2, 0).normalize());
    }

    const ringCount = centerPts.length;
    const hw = strapW * 0.5;
    const ht = strapT * 0.5;
    const bevW = Math.min(hw * 0.16, ht * 0.65);
    const bevH = ht * 0.36;
    // Smooth 12-point hand-burnished beveled leather strap profile per station: (sideZ, outN)
    const prof: [number, number][] = [
      [-hw + bevW, ht],
      [0, ht * 1.07],
      [hw - bevW, ht],
      [hw - bevW * 0.22, ht - bevH],
      [hw, 0],
      [hw - bevW * 0.22, -ht + bevH],
      [hw - bevW, -ht],
      [0, -ht],
      [-hw + bevW, -ht],
      [-hw + bevW * 0.22, -ht + bevH],
      [-hw, 0],
      [-hw + bevW * 0.22, ht - bevH],
    ];
    const pCount = prof.length;
    const positions = new Float32Array(ringCount * pCount * 3);
    const uvs = new Float32Array(ringCount * pCount * 2);
    const indices: number[] = [];
    const tang = new THREE.Vector3();
    const binorm = new THREE.Vector3();

    for (let i = 0; i < ringCount; i++) {
      const pPrev = centerPts[(i - 1 + ringCount) % ringCount];
      const pNext = centerPts[(i + 1) % ringCount];
      const pCur = centerPts[i];
      const nCur = normals[i];
      tang.subVectors(pNext, pPrev).normalize();
      binorm.crossVectors(tang, nCur).normalize();
      if (binorm.z < 0) binorm.negate();
      for (let c = 0; c < pCount; c++) {
        const [sz, on] = prof[c];
        const vi = i * pCount + c;
        positions[vi * 3] = pCur.x + binorm.x * sz + nCur.x * on;
        positions[vi * 3 + 1] = pCur.y + binorm.y * sz + nCur.y * on;
        positions[vi * 3 + 2] = pCur.z + binorm.z * sz + nCur.z * on;
        uvs[vi * 2] = i / ringCount;
        uvs[vi * 2 + 1] = c / (pCount - 1);
      }
      const nextI = (i + 1) % ringCount;
      for (let c = 0; c < pCount; c++) {
        const nc = (c + 1) % pCount;
        const a = i * pCount + c;
        const b = nextI * pCount + c;
        const d = nextI * pCount + nc;
        const e = i * pCount + nc;
        indices.push(a, b, d, a, d, e);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Shared luxury crystal gem & freshwater baroque pearl materials calibrated to react naturally to studio lights & shadows
  const crystalGemMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.02,
    transmission: 1,
    thickness: 0.5,
    ior: 1.5,
    opacity: 1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 0.85,
  });

  const pearlMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7efe0,
    metalness: 0.02,
    roughness: 0.24,
    clearcoat: 0.62,
    clearcoatRoughness: 0.16,
    iridescence: 0.42,
    iridescenceIOR: 1.34,
    sheen: 0.0,
    envMapIntensity: 0.38,
  });

  const placeOnClosedFront = (
    obj: THREE.Object3D,
    uPos: number,
    vPos: number,
    extraLift: number
  ) => {
    surf.evalPoint(uPos, vPos, 0, tmpP);
    surf.evalNormal(uPos, vPos, 0, tmpN);
    // Clear +1mm leather terrain peaks so charms, knots, eyelets & pens rest naturally on top of the grain
    obj.position.copy(tmpP).addScaledVector(tmpN, shellThick * 0.5 + extraLift + 0.0042);
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmpN);
  };

  // Spine eyelets array for croc_burgundy_pearls (tracks cover smoothly as book opens)
  const burgundyEyeletAnchors: { obj: THREE.Object3D; u: number; v: number }[] = [];

  if (isEspressoRibbonCharms) {
    // 1. Wide flat dark-espresso leather wrap straps (layered angled + horizontal wrap!)
    const strapMat = new THREE.MeshPhysicalMaterial({
      color: 0x231713,
      roughness: 0.48,
      metalness: 0.02,
      clearcoat: 0.16,
      clearcoatRoughness: 0.42,
      sheen: 0.24,
      sheenColor: new THREE.Color(0x4a342b),
      sheenRoughness: 0.6,
      envMapIntensity: 1.2,
    });
    reliefStrapMats.push(strapMat);
    tiedCordGroup.add(buildFlatLeatherWrapStrap(0.475, 0.036, 0.056, 0.0085, 0.001, strapMat));
    tiedCordGroup.add(buildFlatLeatherWrapStrap(0.518, -0.012, 0.062, 0.009, 0.0105, strapMat));

    // 2. Sculpted folded dark-leather side knot tucked on the right fore-edge
    const sideKnot = new THREE.Group();
    placeOnClosedFront(sideKnot, 0.965, 0.435, 0.018);
    const knotLoopGeo = new THREE.TorusGeometry(0.028, 0.011, 20, 44);
    knotLoopGeo.scale(1.15, 0.72, 1.35);
    const knotLoop = new THREE.Mesh(knotLoopGeo, strapMat);
    knotLoop.rotation.set(0.28, 0.35, -0.18);
    knotLoop.castShadow = true;
    sideKnot.add(knotLoop);
    const cutTipShape = new THREE.Shape();
    cutTipShape.moveTo(-0.024, 0);
    cutTipShape.lineTo(0.024, 0.006);
    cutTipShape.lineTo(0.016, 0.064);
    cutTipShape.lineTo(-0.02, 0.052);
    cutTipShape.closePath();
    const cutTipGeo = new THREE.ExtrudeGeometry(cutTipShape, {
      depth: 0.0085,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 4,
    });
    cutTipGeo.rotateX(-Math.PI / 2);
    const cutTip = new THREE.Mesh(cutTipGeo, strapMat);
    cutTip.position.set(0.006, 0.008, -0.012);
    cutTip.rotation.y = -0.22;
    cutTip.castShadow = true;
    sideKnot.add(cutTip);
    tiedCordGroup.add(sideKnot);

    // 3. Delicate blush-mauve twisted cotton cord crisscrossing over the dark leather strap
    const mauveCordRadius = 0.0046;
    const buildMauveStrand = (vA: number, vB: number, extraLift: number) => {
      const pts: THREE.Vector3[] = [];
      const samples = 136;
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        const frontT = THREE.MathUtils.clamp((u - 0.635) / 0.365, 0, 1);
        const vLocal = u >= 0.635 ? THREE.MathUtils.lerp(vA, vB, frontT) : 0.495;
        surf.evalPoint(u, vLocal, 0, tmpP);
        surf.evalNormal(u, vLocal, 0, tmpN);
        const off = shellThick * 0.5 + 0.021 + extraLift;
        pts.push(
          new THREE.Vector3(
            tmpP.x + tmpN.x * off,
            tmpP.y + tmpN.y * off,
            tmpP.z + tmpN.z * off
          )
        );
      }
      const topLip = pts[pts.length - 1];
      const botLip = pts[0];
      const edgeX = Math.max(topLip.x, botLip.x) + 0.014;
      for (let k = 1; k < 16; k++) {
        const t = k / 16;
        pts.push(
          new THREE.Vector3(
            edgeX + Math.sin(t * Math.PI) * 0.008,
            THREE.MathUtils.lerp(topLip.y, botLip.y, t),
            THREE.MathUtils.lerp(topLip.z, botLip.z, t)
          )
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 220, mauveCordRadius, 20, true),
        cordMat
      );
      mesh.castShadow = true;
      return mesh;
    };
    tiedCordGroup.add(buildMauveStrand(0.525, 0.415, 0.001));
    tiedCordGroup.add(buildMauveStrand(0.492, 0.562, 0.0045));

    // 4. Subtle left-spine stitched dark-leather side tabs (matching the photo silhouette)
    for (const vTab of [0.24, 0.76]) {
      const tab = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.011, 0.075, 12, 24),
        strapMat
      );
      surf.evalPoint(0.505, vTab, 0, tmpP);
      surf.evalNormal(0.505, vTab, 0, tmpN);
      tab.position.copy(tmpP).addScaledVector(tmpN, shellThick * 0.5 + 0.003);
      tab.rotation.x = Math.PI / 2;
      tab.scale.set(0.65, 1, 1);
      tab.castShadow = true;
      tiedCordGroup.add(tab);
    }

    // 5. Left Gold Clasp Ring + Crystal Teardrop & Crystal Heart Pendants
    const leftCluster = new THREE.Group();
    placeOnClosedFront(leftCluster, 0.76, 0.498, 0.025);

    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.029, 0.0056, 24, 56),
      goldHardwareMat
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.castShadow = true;
    leftCluster.add(goldRing);

    // Crystal teardrop pendant hanging bottom-left from ring
    const pearGroup = new THREE.Group();
    pearGroup.position.set(-0.008, 0.001, 0.056);
    const pearBail = new THREE.Mesh(
      new THREE.TorusGeometry(0.008, 0.0022, 14, 32),
      goldHardwareMat
    );
    pearBail.position.set(0, 0.003, -0.024);
    pearGroup.add(pearBail);

    const pearShape = new THREE.Shape();
    pearShape.moveTo(0, 0.024);
    pearShape.bezierCurveTo(0.011, 0.01, 0.021, -0.004, 0.017, -0.016);
    pearShape.bezierCurveTo(0.013, -0.026, -0.013, -0.026, -0.017, -0.016);
    pearShape.bezierCurveTo(-0.021, -0.004, -0.011, 0.01, 0, 0.024);
    const pearBezelGeo = new THREE.ExtrudeGeometry(pearShape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.0022,
      bevelSize: 0.0022,
      bevelSegments: 5,
      curveSegments: 32,
    });
    pearBezelGeo.center();
    pearBezelGeo.rotateX(-Math.PI / 2);
    const pearBezel = new THREE.Mesh(pearBezelGeo, goldHardwareMat);
    pearBezel.castShadow = true;
    pearGroup.add(pearBezel);

    const pearGemGeo = new THREE.ExtrudeGeometry(pearShape, {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.0045,
      bevelSize: 0.001,
      bevelSegments: 2,
      curveSegments: 24,
    });
    pearGemGeo.center();
    pearGemGeo.rotateX(-Math.PI / 2);
    pearGemGeo.scale(0.84, 1.15, 0.84);
    const pearGem = new THREE.Mesh(pearGemGeo, crystalGemMat);
    pearGem.position.y = 0.0045;
    pearGroup.add(pearGem);
    leftCluster.add(pearGroup);

    // Gold swivel link + Crystal Heart pendant hanging bottom-right from ring
    const heartDropGroup = new THREE.Group();
    heartDropGroup.position.set(0.042, 0.002, 0.095);
    const linkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.028, 0.004, -0.082),
      new THREE.Vector3(-0.015, 0.006, -0.056),
      new THREE.Vector3(-0.003, 0.004, -0.028),
    ]);
    const swivelLink = new THREE.Mesh(
      new THREE.TubeGeometry(linkCurve, 32, 0.0042, 16, false),
      goldHardwareMat
    );
    swivelLink.castShadow = true;
    heartDropGroup.add(swivelLink);

    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, -0.025);
    heartShape.bezierCurveTo(0.022, -0.008, 0.028, 0.014, 0.013, 0.022);
    heartShape.bezierCurveTo(0.004, 0.026, 0, 0.017, 0, 0.013);
    heartShape.bezierCurveTo(0, 0.017, -0.004, 0.026, -0.013, 0.022);
    heartShape.bezierCurveTo(-0.028, 0.014, -0.022, -0.008, 0, -0.025);

    const heartBezelGeo = new THREE.ExtrudeGeometry(heartShape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.0022,
      bevelSize: 0.002,
      bevelSegments: 5,
      curveSegments: 32,
    });
    heartBezelGeo.center();
    heartBezelGeo.rotateX(-Math.PI / 2);
    const heartBezel = new THREE.Mesh(heartBezelGeo, goldHardwareMat);
    heartBezel.castShadow = true;
    heartDropGroup.add(heartBezel);

    const heartGemGeo = new THREE.ExtrudeGeometry(heartShape, {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.0045,
      bevelSize: 0.001,
      bevelSegments: 2,
      curveSegments: 28,
    });
    heartGemGeo.center();
    heartGemGeo.rotateX(-Math.PI / 2);
    heartGemGeo.scale(0.84, 1.15, 0.84);
    const heartGem = new THREE.Mesh(heartGemGeo, crystalGemMat);
    heartGem.position.y = 0.0045;
    heartDropGroup.add(heartGem);
    leftCluster.add(heartDropGroup);
    tiedCordGroup.add(leftCluster);

    // 6. Right Gold Oval Carabiner + Sculpted 3D Gold Ribbon Bow + Pave Diamond "K" Charm
    const rightCluster = new THREE.Group();
    placeOnClosedFront(rightCluster, 0.888, 0.578, 0.024);

    // Stadium-shaped oval gold carabiner
    const carPts: THREE.Vector3[] = [];
    const cw = 0.021;
    const ch = 0.044;
    for (let i = 0; i < 40; i++) {
      const th = (i / 40) * Math.PI * 2;
      const sx = Math.cos(th);
      const sz = Math.sin(th);
      const px = Math.sign(sx) * Math.pow(Math.abs(sx), 0.72) * cw;
      const pz = Math.sign(sz) * Math.pow(Math.abs(sz), 0.78) * ch;
      carPts.push(new THREE.Vector3(px, 0.003, pz));
    }
    const carabinerCurve = new THREE.CatmullRomCurve3(carPts, true);
    const carabinerMesh = new THREE.Mesh(
      new THREE.TubeGeometry(carabinerCurve, 80, 0.0046, 20, true),
      goldHardwareMat
    );
    carabinerMesh.castShadow = true;
    rightCluster.add(carabinerMesh);

    // Screw-lock barrel collar on right bar of carabiner
    const lockBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0068, 0.0068, 0.018, 28),
      goldHardwareMat
    );
    lockBarrel.rotation.x = Math.PI / 2;
    lockBarrel.position.set(cw * 0.96, 0.003, 0.006);
    rightCluster.add(lockBarrel);

    // Sculpted 3D Gold Ribbon Bow hanging bottom-left from carabiner
    const bowGroup = new THREE.Group();
    bowGroup.position.set(-0.046, 0.002, 0.068);
    bowGroup.rotation.y = 0.14;
    for (const sx of [-1, 1]) {
      const loopCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.003, 0),
        new THREE.Vector3(sx * 0.026, 0.007, -0.018),
        new THREE.Vector3(sx * 0.036, 0.005, 0.004),
        new THREE.Vector3(sx * 0.018, 0.004, 0.012),
        new THREE.Vector3(0, 0.003, 0),
      ]);
      const bowLoop = new THREE.Mesh(
        new THREE.TubeGeometry(loopCurve, 40, 0.0042, 16, false),
        goldHardwareMat
      );
      bowLoop.castShadow = true;
      bowGroup.add(bowLoop);

      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.004, 0.003, 0.004),
        new THREE.Vector3(sx * 0.014, 0.004, 0.026),
        new THREE.Vector3(sx * 0.028, 0.002, 0.052),
      ]);
      const bowTail = new THREE.Mesh(
        new THREE.TubeGeometry(tailCurve, 28, 0.0036, 14, false),
        goldHardwareMat
      );
      bowTail.castShadow = true;
      bowGroup.add(bowTail);
    }
    const bowCenterGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.0062, 1), crystalGemMat);
    bowCenterGem.position.set(0, 0.007, 0);
    bowGroup.add(bowCenterGem);
    rightCluster.add(bowGroup);

    // Sculpted 3D Gold Pave-Diamond "K" Charm hanging bottom-right from carabiner
    const kGroup = new THREE.Group();
    kGroup.position.set(0.018, 0.002, 0.072);
    kGroup.rotation.y = -0.26;
    const kBars: { x0: number; z0: number; x1: number; z1: number }[] = [
      { x0: -0.012, z0: -0.024, x1: -0.012, z1: 0.024 },
      { x0: -0.01, z0: 0.002, x1: 0.015, z1: -0.022 },
      { x0: -0.008, z0: -0.002, x1: 0.017, z1: 0.024 },
    ];
    for (const bar of kBars) {
      const len = Math.hypot(bar.x1 - bar.x0, bar.z1 - bar.z0);
      const ang = Math.atan2(bar.x1 - bar.x0, bar.z1 - bar.z0);
      const seg = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0048, Math.max(0.004, len - 0.006), 10, 20),
        goldHardwareMat
      );
      seg.rotation.x = Math.PI / 2;
      seg.rotation.z = -ang;
      seg.position.set((bar.x0 + bar.x1) * 0.5, 0.003, (bar.z0 + bar.z1) * 0.5);
      seg.castShadow = true;
      kGroup.add(seg);

      // Pave micro-crystals studded along the gold K bars
      for (const frac of [0.18, 0.5, 0.82]) {
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.0032, 1), crystalGemMat);
        gem.position.set(
          THREE.MathUtils.lerp(bar.x0, bar.x1, frac),
          0.0082,
          THREE.MathUtils.lerp(bar.z0, bar.z1, frac)
        );
        kGroup.add(gem);
      }
    }
    rightCluster.add(kGroup);
    tiedCordGroup.add(rightCluster);
  } else if (isBurgundyPearls) {
    // 1. Sleek Horizontal Double-Strand Crimson Elastic Cord across exact waist (zero bulky knot/tails)
    tiedCordGroup.add(buildWrapCordLoop(0.495, 0.001, 0.0005));
    tiedCordGroup.add(buildWrapCordLoop(0.505, -0.001, 0.0012));

    // 2. Twin Gold Figure-8 Spine Eyelets (2 at top-left, 2 at bottom-left) with crimson loops
    const buildTwinSpineEyelet = (vCenter: number) => {
      const pair = new THREE.Group();
      for (const dv of [-0.016, 0.016]) {
        const grommet = new THREE.Mesh(
          new THREE.TorusGeometry(0.0125, 0.0038, 20, 44),
          goldHardwareMat
        );
        grommet.rotation.x = Math.PI / 2;
        grommet.position.set(0, 0.0035, dv);
        grommet.castShadow = true;
        pair.add(grommet);

        const holeCore = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0082, 0.0082, 0.004, 24),
          new THREE.MeshStandardMaterial({ color: 0x1a0409, roughness: 0.9 })
        );
        holeCore.position.set(0, 0.0022, dv);
        pair.add(holeCore);
      }
      // Crimson elastic loop threading cleanly between the twin gold eyelets toward spine
      const laceCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.002, 0.0055, -0.016),
        new THREE.Vector3(-0.022, 0.006, -0.014),
        new THREE.Vector3(-0.024, 0.006, 0.014),
        new THREE.Vector3(-0.002, 0.0055, 0.016),
      ]);
      const laceMesh = new THREE.Mesh(
        new THREE.TubeGeometry(laceCurve, 36, 0.0038, 16, false),
        cordMat
      );
      laceMesh.castShadow = true;
      pair.add(laceMesh);

      rigRoot.add(pair);
      burgundyEyeletAnchors.push({ obj: pair, u: 0.662, v: vCenter });
    };
    buildTwinSpineEyelet(0.078);
    buildTwinSpineEyelet(0.922);

    // 3. Four Iconic Luxury Gold & Baroque Pearl Pendants Hanging Evenly Along the Crimson Waist Cord!
    // Charm 1: Hammered Gold Round Medallion Coin
    const coinGroup = new THREE.Group();
    placeOnClosedFront(coinGroup, 0.728, 0.502, 0.014);
    const coinBail = new THREE.Mesh(
      new THREE.TorusGeometry(0.0085, 0.0022, 16, 36),
      goldHardwareMat
    );
    coinBail.position.set(0, 0.003, 0.006);
    coinGroup.add(coinBail);
    const coinDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.037, 0.0075, 56),
      goldHardwareMat
    );
    coinDisc.position.set(0, 0.002, 0.048);
    coinDisc.castShadow = true;
    coinGroup.add(coinDisc);
    // Gently pillowed hammered gold medallion dome so overhead light catches curved metallic facets cleanly
    const coinDomeGeo = new THREE.SphereGeometry(0.0345, 48, 20, 0, Math.PI * 2, 0, Math.PI * 0.42);
    coinDomeGeo.scale(1, 0.18, 1);
    const coinDome = new THREE.Mesh(coinDomeGeo, goldHardwareMat);
    coinDome.position.set(0, 0.0038, 0.048);
    coinGroup.add(coinDome);
    const coinRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.035, 0.0026, 16, 56),
      goldHardwareMat
    );
    coinRim.rotation.x = Math.PI / 2;
    coinRim.position.set(0, 0.0052, 0.048);
    coinGroup.add(coinRim);
    // Subtle embossed botanical relief arc inside the hammered gold coin
    const coinEmboss = new THREE.Mesh(
      new THREE.TorusGeometry(0.017, 0.0018, 12, 32, Math.PI * 1.25),
      goldHardwareMat
    );
    coinEmboss.rotation.x = Math.PI / 2;
    coinEmboss.rotation.z = 0.6;
    coinEmboss.position.set(-0.002, 0.0072, 0.048);
    coinGroup.add(coinEmboss);
    tiedCordGroup.add(coinGroup);

    // Charm 2: Rectangular Baroque Pearl Pendant in Sculpted Gold Bezel
    const baroqueGroup = new THREE.Group();
    placeOnClosedFront(baroqueGroup, 0.79, 0.502, 0.014);
    const baroqueBail = new THREE.Mesh(
      new THREE.TorusGeometry(0.009, 0.0022, 16, 36),
      goldHardwareMat
    );
    baroqueBail.position.set(0, 0.003, 0.01);
    baroqueGroup.add(baroqueBail);

    const bFrameShape = new THREE.Shape();
    bFrameShape.moveTo(-0.02, 0.032);
    bFrameShape.quadraticCurveTo(0, 0.035, 0.02, 0.032);
    bFrameShape.quadraticCurveTo(0.026, 0.002, 0.028, -0.026);
    bFrameShape.quadraticCurveTo(0, -0.036, -0.028, -0.026);
    bFrameShape.quadraticCurveTo(-0.026, 0.002, -0.02, 0.032);
    const bFrameGeo = new THREE.ExtrudeGeometry(bFrameShape, {
      depth: 0.0085,
      bevelEnabled: true,
      bevelThickness: 0.0026,
      bevelSize: 0.0026,
      bevelSegments: 6,
      curveSegments: 32,
    });
    bFrameGeo.center();
    bFrameGeo.rotateX(-Math.PI / 2);
    const bFrame = new THREE.Mesh(bFrameGeo, goldHardwareMat);
    bFrame.position.set(0, 0.002, 0.056);
    bFrame.castShadow = true;
    baroqueGroup.add(bFrame);

    const bPearlGeo = new THREE.SphereGeometry(0.026, 44, 36);
    const bpPos = bPearlGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bpPos.count; i++) {
      const px = bpPos.getX(i);
      const py = bpPos.getY(i);
      const pz = bpPos.getZ(i);
      // Organic cushion baroque pearl pillow silhouette (slightly wider at bottom, gentle ripple)
      const flare = 1 + (pz / 0.026) * 0.16;
      const ripple = 1 + Math.sin(px * 95) * 0.03 + Math.cos(pz * 85) * 0.035;
      bpPos.setXYZ(i, px * 0.86 * flare * ripple, py * 0.42, pz * 1.18 * ripple);
    }
    bPearlGeo.computeVertexNormals();
    const bPearl = new THREE.Mesh(bPearlGeo, pearlMat);
    bPearl.position.set(0, 0.0082, 0.056);
    bPearl.castShadow = true;
    baroqueGroup.add(bPearl);
    tiedCordGroup.add(baroqueGroup);

    // Charm 3: Elongated Organic Hammered Gold Heart Pendant (gently convex hammered face!)
    const goldHeartGroup = new THREE.Group();
    placeOnClosedFront(goldHeartGroup, 0.854, 0.502, 0.014);
    const ghBail = new THREE.Mesh(
      new THREE.TorusGeometry(0.0085, 0.0022, 16, 36),
      goldHardwareMat
    );
    ghBail.position.set(0, 0.003, 0.006);
    goldHeartGroup.add(ghBail);

    const tallHeart = new THREE.Shape();
    tallHeart.moveTo(0, -0.052);
    tallHeart.bezierCurveTo(0.034, -0.016, 0.048, 0.026, 0.024, 0.038);
    tallHeart.bezierCurveTo(0.009, 0.044, 0.002, 0.026, 0, 0.018);
    tallHeart.bezierCurveTo(-0.002, 0.026, -0.009, 0.044, -0.024, 0.038);
    tallHeart.bezierCurveTo(-0.048, 0.026, -0.034, -0.016, 0, -0.052);
    const tallHeartGeo = new THREE.ExtrudeGeometry(tallHeart, {
      depth: 0.0068,
      bevelEnabled: true,
      bevelThickness: 0.0034,
      bevelSize: 0.0026,
      bevelSegments: 6,
      curveSegments: 36,
    });
    tallHeartGeo.center();
    tallHeartGeo.rotateX(-Math.PI / 2);
    // Gently pillow the hammered gold heart face so top-down light catches warm sculptural relief!
    const thPos = tallHeartGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < thPos.count; i++) {
      const px = thPos.getX(i);
      const py = thPos.getY(i);
      const pz = thPos.getZ(i);
      if (py > 0) {
        const radial = Math.min(1, Math.hypot(px / 0.042, pz / 0.048));
        const dome = (1 - radial * radial) * 0.0046;
        const hammerRipple = Math.sin(px * 210 + pz * 165) * 0.00055;
        thPos.setY(i, py + dome + hammerRipple);
      }
    }
    tallHeartGeo.computeVertexNormals();
    const tallHeartMesh = new THREE.Mesh(tallHeartGeo, goldHardwareMat);
    tallHeartMesh.position.set(0, 0.003, 0.055);
    tallHeartMesh.castShadow = true;
    goldHeartGroup.add(tallHeartMesh);
    tiedCordGroup.add(goldHeartGroup);

    // Charm 4: Round Freshwater Pearl Locket Pendant in Gold Halo Bezel
    const roundPearlGroup = new THREE.Group();
    placeOnClosedFront(roundPearlGroup, 0.916, 0.502, 0.014);
    const rpBail = new THREE.Mesh(
      new THREE.TorusGeometry(0.0095, 0.0024, 16, 36),
      goldHardwareMat
    );
    rpBail.position.set(0, 0.003, 0.01);
    roundPearlGroup.add(rpBail);

    const rpCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.033, 0.031, 0.009, 52),
      goldHardwareMat
    );
    rpCup.position.set(0, 0.002, 0.054);
    rpCup.castShadow = true;
    roundPearlGroup.add(rpCup);

    const rpHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.03, 0.0052, 22, 56),
      goldHardwareMat
    );
    rpHalo.rotation.x = Math.PI / 2;
    rpHalo.position.set(0, 0.0072, 0.054);
    rpHalo.castShadow = true;
    roundPearlGroup.add(rpHalo);

    const rpSphere = new THREE.Mesh(new THREE.SphereGeometry(0.0245, 48, 36), pearlMat);
    rpSphere.scale.set(1, 0.72, 1);
    rpSphere.position.set(0, 0.0115, 0.054);
    rpSphere.castShadow = true;
    roundPearlGroup.add(rpSphere);
    tiedCordGroup.add(roundPearlGroup);
  } else if (isTravelerDistressedPen) {
    // =========================================================================
    // MODEL 1: DISTRESSED TRAVELER'S FOLIO WITH DOUBLE ELASTIC, PEN LOOP, BRASS PEN & TUCKED INSERTS
    // =========================================================================
    // 1. Snug double-strand dark brown elastic band hugging horizontally across center waist
    tiedCordGroup.add(buildWrapCordLoop(0.494, 0.002, 0.0005));
    tiedCordGroup.add(buildWrapCordLoop(0.506, -0.002, 0.0012));

    // 2. Stitched dark crazy-horse leather pen loop hugging the right fore-edge
    const penLoopMat = new THREE.MeshPhysicalMaterial({
      color: 0x3e2418,
      roughness: 0.72,
      metalness: 0.0,
      sheen: 0.16,
      sheenColor: new THREE.Color(0x6e4732),
      envMapIntensity: 0.32,
    });
    const penRadius = 0.024;
    const penX = bW + 0.036;
    const penY = bH * 0.52;
    const penZ = -bD * 0.03;

    // Curved C-loop sleeve wrapping tightly around the pen and anchored into the back cover fore-edge
    const loopPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const ang = -Math.PI * 0.72 + (i / 24) * Math.PI * 1.44;
      loopPts.push(
        new THREE.Vector3(
          penX + Math.cos(ang) * (penRadius + 0.007),
          penY + Math.sin(ang) * (penRadius + 0.007),
          penZ
        )
      );
    }
    const penLoopShape = new THREE.Shape();
    const outerR = penRadius + 0.011;
    const innerR = penRadius + 0.003;
    penLoopShape.moveTo(-0.042, outerR * 0.65);
    penLoopShape.lineTo(0, outerR);
    penLoopShape.absarc(0, 0, outerR, Math.PI * 0.5, -Math.PI * 0.5, true);
    penLoopShape.lineTo(-0.042, -outerR * 0.65);
    penLoopShape.lineTo(-0.042, -innerR * 0.65);
    penLoopShape.lineTo(0, -innerR);
    penLoopShape.absarc(0, 0, innerR, -Math.PI * 0.5, Math.PI * 0.5, false);
    penLoopShape.lineTo(-0.042, innerR * 0.65);
    penLoopShape.closePath();
    const penLoopGeo = new THREE.ExtrudeGeometry(penLoopShape, {
      depth: 0.095,
      bevelEnabled: true,
      bevelThickness: 0.0032,
      bevelSize: 0.0026,
      bevelSegments: 8,
      curveSegments: 48,
    });
    penLoopGeo.translate(0, 0, -0.0475);
    const penLoopMesh = new THREE.Mesh(penLoopGeo, penLoopMat);
    penLoopMesh.position.set(penX, penY, penZ);
    tiedCordGroup.add(penLoopMesh);
    void loopPts;

    // 3. Classic Ebony-Lacquer & Antique-Brass Click Pen seated snugly inside the leather pen loop
    const penGroup = new THREE.Group();
    penGroup.position.set(penX, penY, penZ - 0.02);
    const ebonyBarrelMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b1714,
      roughness: 0.24,
      metalness: 0.06,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.52,
    });
    const penLen = bD * 0.66;
    const penBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(penRadius * 0.96, penRadius * 0.92, penLen, 56),
      ebonyBarrelMat
    );
    penBarrel.rotation.x = Math.PI / 2;
    penGroup.add(penBarrel);

    // Brass center trim band + upper collar + knurled brass top clicker finial (pointing toward top -Z)
    const midTrim = new THREE.Mesh(
      new THREE.CylinderGeometry(penRadius * 1.02, penRadius * 1.02, 0.016, 56),
      goldHardwareMat
    );
    midTrim.rotation.x = Math.PI / 2;
    midTrim.position.z = -penLen * 0.14;
    penGroup.add(midTrim);

    const topCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(penRadius * 0.98, penRadius * 1.02, 0.032, 56),
      goldHardwareMat
    );
    topCollar.rotation.x = Math.PI / 2;
    topCollar.position.z = -penLen * 0.5 - 0.014;
    penGroup.add(topCollar);

    const topClicker = new THREE.Mesh(
      new THREE.CylinderGeometry(penRadius * 0.72, penRadius * 0.78, 0.038, 48),
      goldHardwareMat
    );
    topClicker.rotation.x = Math.PI / 2;
    topClicker.position.z = -penLen * 0.5 - 0.044;
    penGroup.add(topClicker);

    // Sculpted antique brass pocket clip running cleanly along upper barrel
    const clipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, penRadius * 0.98, -penLen * 0.5 - 0.01),
      new THREE.Vector3(0, penRadius * 1.48, -penLen * 0.46),
      new THREE.Vector3(0, penRadius * 1.42, -penLen * 0.18),
      new THREE.Vector3(0, penRadius * 1.06, -penLen * 0.12),
    ]);
    const clipMesh = new THREE.Mesh(
      new THREE.TubeGeometry(clipCurve, 44, 0.0046, 20, false),
      goldHardwareMat
    );
    penGroup.add(clipMesh);

    // Lower tapered brass nose cone (+Z end)
    const penTipCone = new THREE.Mesh(
      new THREE.ConeGeometry(penRadius * 0.9, 0.068, 48),
      goldHardwareMat
    );
    penTipCone.rotation.x = Math.PI / 2;
    penTipCone.position.z = penLen * 0.5 + 0.034;
    penGroup.add(penTipCone);
    tiedCordGroup.add(penGroup);

    // 4. Layered vintage tucked archival inserts (cream, kraft, muted mint-sage ticket) peeking cleanly at right fore-edge
    const tuckedSpecs = [
      { z: -bD * 0.18, y: bH * 0.58, len: bD * 0.24, out: 0.022, col: 0x8ea392, rotY: 0.05 },
      { z: bD * 0.12, y: bH * 0.46, len: bD * 0.34, out: 0.026, col: 0xdbc7a4, rotY: -0.04 },
      { z: bD * 0.02, y: bH * 0.36, len: bD * 0.44, out: 0.018, col: 0xeadbc0, rotY: 0.025 },
    ];
    for (const ts of tuckedSpecs) {
      const slipMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.0038, ts.len),
        new THREE.MeshStandardMaterial({ color: ts.col, roughness: 0.9, metalness: 0.0 })
      );
      slipMesh.position.set(bW - 0.032 + ts.out, ts.y, ts.z);
      slipMesh.rotation.y = ts.rotY;
      tiedCordGroup.add(slipMesh);
    }

    // 5. Chocolate woven grosgrain ribbon bookmark emerging from the bottom-left spine throat
    const travRibbonTex = createSatinRibbonTexture('#4B2D1F', spec.anisotropy);
    extraOwnedTextures.push(travRibbonTex);
    const travRibbonMat = new THREE.MeshPhysicalMaterial({
      map: travRibbonTex,
      roughness: 0.74,
      metalness: 0.0,
      sheen: 0.22,
      sheenColor: new THREE.Color(0x7a5440),
      envMapIntensity: 0.24,
      side: THREE.DoubleSide,
    });
    const travBmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bH * 0.58, bH * 0.34, bD * 0.42),
      new THREE.Vector3(bH * 0.62, bH * 0.24, bD * 0.52),
      new THREE.Vector3(bH * 0.66, 0.018, bD * 0.58),
      new THREE.Vector3(bH * 0.72, 0.007, bD * 0.65),
    ]);
    const travBmMesh = new THREE.Mesh(
      createDrapedRibbonGeometry(travBmCurve, 0.032, 56),
      travRibbonMat
    );
    tiedCordGroup.add(travBmMesh);
  } else if (isWrapFlapLacedPen || isCrisscrossBuffaloWrap) {
    // =========================================================================
    // MODELS 2 & 4: CURVED OVERLAPPING WRAP-FLAP RUSTIC LEATHER JOURNALS
    // - wrap_flap_laced_pen: Coptic parallel vertical spine lacing + crossing straps + luxury gold & stitched-leather pen
    // - crisscross_buffalo_wrap: Diagonal X-laced buffalo leather spine stitching + knotted flap-edge strap
    // =========================================================================
    const rusticStrapHex = isWrapFlapLacedPen ? 0x563928 : 0x673c22;
    const rusticLaceHex = isWrapFlapLacedPen ? 0x472d1f : 0x542f1a;
    const rusticStrapMat = new THREE.MeshPhysicalMaterial({
      color: rusticStrapHex,
      roughness: 0.84,
      metalness: 0.0,
      sheen: 0.14,
      sheenColor: new THREE.Color(rusticStrapHex).offsetHSL(0.01, 0.04, 0.18),
      sheenRoughness: 0.82,
      envMapIntensity: 0.26,
    });
    reliefStrapMats.push(rusticStrapMat);
    const rusticLaceMat = new THREE.MeshPhysicalMaterial({
      color: rusticLaceHex,
      bumpMap: cordBumpTex,
      bumpScale: 0.0042,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.0,
      envMapIntensity: 0.22,
    });

    // 1. Ultra-high-density conforming curved overlapping raw-cut leather front wrap flap (carries full 2mm displacement!)
    const flapNu = 88;
    const flapNv = 104;
    const flapT = shellThick * 0.9;
    const fCols = flapNu + 1;
    const fRows = flapNv + 1;
    const fGrid = fCols * fRows;
    const fRimQuads = flapNu * 2 + flapNv * 2;
    const fPos = new Float32Array((fGrid * 2 + fRimQuads * 4) * 3);
    const fUv = new Float32Array((fGrid * 2 + fRimQuads * 4) * 2);
    const fIdx: number[] = [];

    const evalFlapStartU = (v: number) => {
      // Sweeping rounded leather wrap-flap edge: starts near u=0.715 at top-left, curves gracefully to u=0.845 at lower-right
      const s = THREE.MathUtils.smoothstep(v, 0.04, 0.92);
      const topRound = Math.pow(Math.max(0, (0.14 - v) / 0.14), 2.0) * 0.045;
      const botRound = Math.pow(Math.max(0, (v - 0.86) / 0.14), 2.0) * 0.06;
      return THREE.MathUtils.lerp(isWrapFlapLacedPen ? 0.72 : 0.74, isWrapFlapLacedPen ? 0.86 : 0.82, s) + topRound + botRound;
    };

    const topSurfPts: THREE.Vector3[] = new Array(fGrid);
    const botSurfPts: THREE.Vector3[] = new Array(fGrid);
    for (let j = 0; j <= flapNv; j++) {
      const vFrac = j / flapNv;
      const vSurf = THREE.MathUtils.lerp(0.032, 0.968, vFrac);
      const uStart = evalFlapStartU(vFrac);
      for (let i = 0; i <= flapNu; i++) {
        const uFrac = i / flapNu;
        const uSurf = THREE.MathUtils.lerp(uStart, 0.996, uFrac);
        surf.evalPoint(uSurf, vSurf, 0, tmpP);
        surf.evalNormal(uSurf, vSurf, 0, tmpN);
        // Subtle organic leather lift at the free overlapping curved edge (uFrac ≈ 0)
        const edgeLift = (1 - Math.min(1, uFrac * 3.5)) * 0.0022;
        const baseLift = shellThick * 0.5 + 0.002 + edgeLift;
        const botP = tmpP.clone().addScaledVector(tmpN, baseLift);
        const topP = tmpP.clone().addScaledVector(tmpN, baseLift + flapT);
        const q = j * fCols + i;
        topSurfPts[q] = topP;
        botSurfPts[q] = botP;

        fPos[q * 3] = topP.x;
        fPos[q * 3 + 1] = topP.y;
        fPos[q * 3 + 2] = topP.z;
        fUv[q * 2] = uSurf;
        fUv[q * 2 + 1] = vSurf;

        const qb = fGrid + q;
        fPos[qb * 3] = botP.x;
        fPos[qb * 3 + 1] = botP.y;
        fPos[qb * 3 + 2] = botP.z;
        fUv[qb * 2] = uSurf;
        fUv[qb * 2 + 1] = vSurf;
      }
    }

    for (let j = 0; j < flapNv; j++) {
      for (let i = 0; i < flapNu; i++) {
        const a = j * fCols + i;
        const b = a + 1;
        const c = a + fCols;
        const d = c + 1;
        fIdx.push(a, c, b, b, c, d);
        const ab = fGrid + a;
        const bb = fGrid + b;
        const cb = fGrid + c;
        const db = fGrid + d;
        fIdx.push(ab, bb, cb, bb, db, cb);
      }
    }

    let rimCursor = fGrid * 2;
    const pushFlapRimQuad = (p0: THREE.Vector3, p1: THREE.Vector3, q0: THREE.Vector3, q1: THREE.Vector3) => {
      const base = rimCursor;
      const pts = [p0, p1, q1, q0];
      for (let k = 0; k < 4; k++) {
        fPos[(base + k) * 3] = pts[k].x;
        fPos[(base + k) * 3 + 1] = pts[k].y;
        fPos[(base + k) * 3 + 2] = pts[k].z;
        fUv[(base + k) * 2] = k === 1 || k === 2 ? 1 : 0;
        fUv[(base + k) * 2 + 1] = k >= 2 ? 1 : 0;
      }
      fIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      rimCursor += 4;
    };
    for (let j = 0; j < flapNv; j++) {
      const q0 = j * fCols;
      const q1 = (j + 1) * fCols;
      pushFlapRimQuad(topSurfPts[q1], topSurfPts[q0], botSurfPts[q1], botSurfPts[q0]);
      const r0 = j * fCols + flapNu;
      const r1 = (j + 1) * fCols + flapNu;
      pushFlapRimQuad(topSurfPts[r0], topSurfPts[r1], botSurfPts[r0], botSurfPts[r1]);
    }
    for (let i = 0; i < flapNu; i++) {
      pushFlapRimQuad(topSurfPts[i], topSurfPts[i + 1], botSurfPts[i], botSurfPts[i + 1]);
      const b0 = flapNv * fCols + i;
      pushFlapRimQuad(topSurfPts[b0 + 1], topSurfPts[b0], botSurfPts[b0 + 1], botSurfPts[b0]);
    }
    const wrapFlapGeo = new THREE.BufferGeometry();
    const fUvAttr = new THREE.BufferAttribute(fUv, 2);
    wrapFlapGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    wrapFlapGeo.setAttribute('uv', fUvAttr);
    wrapFlapGeo.setAttribute('uv2', fUvAttr);
    wrapFlapGeo.setIndex(fIdx);
    wrapFlapGeo.computeVertexNormals();
    wrapFlapGeo.computeTangents();
    const wrapFlapMesh = new THREE.Mesh(wrapFlapGeo, outerLeatherMat);
    tiedCordGroup.add(wrapFlapMesh);

    // Helper to trace a smooth leather thong directly along the curved spine surface
    const addSpineThong = (
      u0: number,
      v0: number,
      u1: number,
      v1: number,
      radius: number,
      extraLift: number,
      segs = 32
    ) => {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= segs; k++) {
        const t = k / segs;
        const u = THREE.MathUtils.lerp(u0, u1, t);
        const v = THREE.MathUtils.lerp(v0, v1, t);
        surf.evalPoint(u, v, 0, tmpP);
        surf.evalNormal(u, v, 0, tmpN);
        // Arch gently in the middle and tuck neatly into the leather pierce hole at both ends
        const arch = Math.sin(t * Math.PI) * radius * 0.95;
        const off = shellThick * 0.5 + 0.004 + radius * 0.45 + extraLift + arch;
        pts.push(
          new THREE.Vector3(
            tmpP.x + tmpN.x * off,
            tmpP.y + tmpN.y * off,
            tmpP.z + tmpN.z * off
          )
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const thong = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, radius, 20, false), rusticLaceMat);
      tiedCordGroup.add(thong);
    };

    if (isWrapFlapLacedPen) {
      // 2A. Signature Coptic Parallel Vertical Leather Lacing Panels on Spine (upper & lower bands of 5 thick braided thongs + whip-stitches!)
      const spineBands: [number, number][] = [
        [0.14, 0.34],
        [0.66, 0.86],
      ];
      for (const [vA, vB] of spineBands) {
        for (let k = 0; k < 5; k++) {
          const uLane = THREE.MathUtils.lerp(0.49, 0.665, k / 4);
          addSpineThong(uLane, vA, uLane, vB, 0.0082, 0.0012, 24);
        }
      }
      // Short braided whip-stitches near top & bottom spine caps (matching Image 2!)
      for (const vCap of [0.068, 0.088, 0.912, 0.932]) {
        for (let k = 0; k < 4; k++) {
          const ua = THREE.MathUtils.lerp(0.49, 0.64, k / 4);
          const ub = ua + 0.032;
          addSpineThong(ua, vCap - 0.008, ub, vCap + 0.008, 0.0065, 0.001, 10);
        }
      }

      // 3A. Dual Crossing Rustic Flat Leather Wrap Straps (snug on spine/back, smoothly lifting ONLY over front wrap flap!)
      tiedCordGroup.add(buildFlatLeatherWrapStrap(0.462, 0.044, 0.058, 0.0086, 0.001, rusticStrapMat, flapT + 0.004));
      tiedCordGroup.add(buildFlatLeatherWrapStrap(0.538, -0.048, 0.058, 0.0086, 0.0105, rusticStrapMat, flapT + 0.004));

      const tipGroup = new THREE.Group();
      placeOnClosedFront(tipGroup, 0.77, 0.56, flapT + 0.025);
      const taperShape = new THREE.Shape();
      taperShape.moveTo(0.06, -0.026);
      taperShape.lineTo(0.06, 0.026);
      taperShape.lineTo(-0.075, 0.016);
      taperShape.lineTo(-0.12, 0.0);
      taperShape.lineTo(-0.075, -0.016);
      taperShape.closePath();
      const taperGeo = new THREE.ExtrudeGeometry(taperShape, {
        depth: 0.0082,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.002,
        bevelSegments: 6,
      });
      taperGeo.rotateX(-Math.PI / 2);
      const taperMesh = new THREE.Mesh(taperGeo, rusticStrapMat);
      taperMesh.rotation.y = 0.24;
      tipGroup.add(taperMesh);
      tiedCordGroup.add(tipGroup);

      // 4A. Signature Luxury Gold-Capped & Stitched-Leather Pen Tucked Diagonally Under the Crossing Strap!
      const goldPenGroup = new THREE.Group();
      placeOnClosedFront(goldPenGroup, 0.875, 0.455, flapT + 0.024);
      // Inner pivot preserves placeOnClosedFront's curved surface-normal quaternion cleanly!
      const goldPenTilt = new THREE.Group();
      goldPenTilt.rotation.y = 0.08;
      goldPenGroup.add(goldPenTilt);

      const gpRadius = 0.0215;
      // Upper gleaming gold cap (-Z)
      const gpCap = new THREE.Mesh(
        new THREE.CylinderGeometry(gpRadius * 0.9, gpRadius * 1.04, 0.145, 56),
        goldHardwareMat
      );
      gpCap.rotation.x = Math.PI / 2;
      gpCap.position.z = -0.115;
      goldPenTilt.add(gpCap);

      const gpTopDome = new THREE.Mesh(
        new THREE.SphereGeometry(gpRadius * 0.9, 44, 28),
        goldHardwareMat
      );
      gpTopDome.position.z = -0.188;
      goldPenTilt.add(gpTopDome);

      // Sculpted gold pocket clip on cap
      const gpClipCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, gpRadius * 0.95, -0.175),
        new THREE.Vector3(0, gpRadius * 1.48, -0.145),
        new THREE.Vector3(0, gpRadius * 1.42, -0.065),
        new THREE.Vector3(0, gpRadius * 1.04, -0.048),
      ]);
      const gpClip = new THREE.Mesh(
        new THREE.TubeGeometry(gpClipCurve, 40, 0.0044, 18, false),
        goldHardwareMat
      );
      goldPenTilt.add(gpClip);

      // Lower brown leather-wrapped barrel with fine ivory hand-stitch cross markings!
      const leatherBarrelMat = new THREE.MeshPhysicalMaterial({
        color: 0x4b2a1c,
        roughness: 0.54,
        metalness: 0.0,
        envMapIntensity: 0.36,
      });
      const gpBarrel = new THREE.Mesh(
        new THREE.CylinderGeometry(gpRadius * 0.98, gpRadius * 0.84, 0.165, 56),
        leatherBarrelMat
      );
      gpBarrel.rotation.x = Math.PI / 2;
      gpBarrel.position.z = 0.04;
      goldPenTilt.add(gpBarrel);

      const whiteStitchMat = new THREE.MeshStandardMaterial({
        color: 0xeee6d8,
        roughness: 0.82,
        metalness: 0.0,
      });
      for (let st = 0; st < 7; st++) {
        const sz = -0.02 + st * 0.02;
        const xMarkA = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.0022, 0.0024), whiteStitchMat);
        xMarkA.position.set(0.008, gpRadius * 0.88, sz);
        xMarkA.rotation.y = 0.65;
        goldPenTilt.add(xMarkA);
        const xMarkB = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.0022, 0.0024), whiteStitchMat);
        xMarkB.position.set(0.008, gpRadius * 0.88, sz);
        xMarkB.rotation.y = -0.65;
        goldPenTilt.add(xMarkB);
      }

      // Gleaming tapered gold nose cone (+Z)
      const gpCone = new THREE.Mesh(
        new THREE.ConeGeometry(gpRadius * 0.84, 0.088, 48),
        goldHardwareMat
      );
      gpCone.rotation.x = Math.PI / 2;
      gpCone.position.z = 0.165;
      goldPenTilt.add(gpCone);
      tiedCordGroup.add(goldPenGroup);
    } else {
      // 2B. Signature Criss-Cross (X-Pattern) Hand-Stitched Buffalo Leather Binding along Spine (upper & lower bands!)
      const xBands: [number, number][] = [
        [0.14, 0.36],
        [0.64, 0.86],
      ];
      for (const [vA, vB] of xBands) {
        const steps = 3;
        for (let k = 0; k < steps; k++) {
          const va0 = THREE.MathUtils.lerp(vA, vB, k / steps);
          const va1 = THREE.MathUtils.lerp(vA, vB, (k + 1) / steps);
          // Diagonal X pair crossing boldly across the curved buffalo spine
          addSpineThong(0.495, va0, 0.662, va1, 0.0068, 0.0012, 24);
          addSpineThong(0.495, va1, 0.662, va0, 0.0068, 0.0052, 24);
        }
        // Top & bottom horizontal anchor stitches framing each X-band
        addSpineThong(0.495, vA, 0.662, vA, 0.0062, 0.001, 24);
        addSpineThong(0.495, vB, 0.662, vB, 0.0062, 0.001, 24);
      }

      // 3B. Double-Wrapped Buffalo Leather Closure Strap (snug on spine/back, lifts smoothly over front wrap flap!)
      tiedCordGroup.add(buildFlatLeatherWrapStrap(0.482, 0.018, 0.052, 0.0085, 0.001, rusticStrapMat, flapT + 0.004));
      tiedCordGroup.add(buildFlatLeatherWrapStrap(0.518, -0.016, 0.052, 0.0085, 0.0102, rusticStrapMat, flapT + 0.004));

      const knotGroup = new THREE.Group();
      placeOnClosedFront(knotGroup, 0.785, 0.495, flapT + 0.024);
      const toggleLoopGeo = new THREE.TorusGeometry(0.022, 0.0095, 24, 48);
      toggleLoopGeo.scale(1.18, 0.68, 1.0);
      const toggleLoop = new THREE.Mesh(toggleLoopGeo, rusticStrapMat);
      toggleLoop.rotation.set(0.25, 0.42, 0.12);
      knotGroup.add(toggleLoop);

      const tailShape = new THREE.Shape();
      tailShape.moveTo(-0.024, -0.02);
      tailShape.lineTo(0.024, -0.02);
      tailShape.lineTo(0.014, 0.115);
      tailShape.lineTo(-0.014, 0.115);
      tailShape.closePath();
      const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
        depth: 0.0075,
        bevelEnabled: true,
        bevelThickness: 0.0016,
        bevelSize: 0.0016,
        bevelSegments: 4,
      });
      tailGeo.rotateX(-Math.PI / 2);
      const tailMesh = new THREE.Mesh(tailGeo, rusticStrapMat);
      tailMesh.position.set(-0.012, 0.006, 0.015);
      tailMesh.rotation.y = 0.55;
      knotGroup.add(tailMesh);
      tiedCordGroup.add(knotGroup);
    }
  } else if (isDeckleGrimoireStrap) {
    // =========================================================================
    // MODEL 3: ANTIQUE DECKLE-EDGE GRIMOIRE LEATHER JOURNAL WITH KNOTTED FLAT STRAP
    // =========================================================================
    const grimoireStrapMat = new THREE.MeshPhysicalMaterial({
      color: 0x523727,
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.14,
      sheenColor: new THREE.Color(0x825d45),
      sheenRoughness: 0.85,
      envMapIntensity: 0.24,
    });
    reliefStrapMats.push(grimoireStrapMat);

    // 1. Ultra-Detailed 11-Layer Hand-Torn Antique Deckle-Edge Parchment Signatures!
    //    (11 stacked micro-serrated, wavy, tea-stained antique parchment layers protruding organically without piercing covers!)
    const decklePalettes = [0xdcc396, 0xcba977, 0xe4cfa8, 0xb8905c, 0xd8bc8c, 0xc39f6b, 0xdfc89e];
    const deckleMats = decklePalettes.map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.94,
          metalness: 0.0,
          side: THREE.DoubleSide,
        })
    );

    const layerCount = 11;
    const minY = shellThick * 1.18 + 0.006;
    const maxY = bH - shellThick * 1.24 - 0.006;
    const startX = bH * 0.54;
    for (let li = 0; li < layerCount; li++) {
      const frac = li / (layerCount - 1);
      const ly = THREE.MathUtils.lerp(minY, maxY, frac);
      const thick = (maxY - minY) / (layerCount * 1.12);
      const halfD = bD * 0.482;
      const wSpan = bW - startX + 0.006;

      const shape = new THREE.Shape();
      const segTop = 44;
      const segFore = 56;
      const segBot = 44;
      const jag = (seed: number, freq1: number, freq2: number) =>
        Math.sin(seed * freq1 + li * 2.13) * 0.0082 +
        Math.cos(seed * freq2 - li * 1.47) * 0.0052 +
        Math.sin(seed * 31.7 + li * 4.1) * 0.003 +
        Math.cos(seed * 57.3 + li * 2.9) * 0.0016;

      shape.moveTo(0, -halfD);
      // Top ragged deckle edge (left -> right)
      for (let i = 1; i <= segTop; i++) {
        const t = i / segTop;
        const x = t * wSpan;
        const zOff = -halfD - (0.0035 + Math.max(0, jag(t, 11.4, 23.7))) * Math.sin(t * Math.PI * 0.92 + 0.08);
        shape.lineTo(x, zOff);
      }
      // Fore ragged deckle edge (top -> bottom)
      for (let i = 1; i <= segFore; i++) {
        const t = i / segFore;
        const z = THREE.MathUtils.lerp(-halfD, halfD, t);
        const xOff = wSpan + 0.0055 + jag(t + 1.3, 13.7, 29.1) + (li % 2 === 0 ? 0.0055 : -0.0028);
        shape.lineTo(xOff, z);
      }
      // Bottom ragged deckle edge (right -> left)
      for (let i = 1; i <= segBot; i++) {
        const t = i / segBot;
        const x = (1 - t) * wSpan;
        const zOff = halfD + (0.0035 + Math.max(0, jag(t + 2.7, 12.1, 25.3))) * Math.sin((1 - t) * Math.PI * 0.92 + 0.08);
        shape.lineTo(x, zOff);
      }
      shape.closePath();

      const slabGeo = new THREE.ExtrudeGeometry(shape, {
        depth: thick,
        bevelEnabled: true,
        bevelThickness: thick * 0.22,
        bevelSize: 0.0018,
        bevelSegments: 3,
      });
      slabGeo.rotateX(Math.PI / 2);
      // Subtle organic vertical page-wave ripple on outer deckle border (strictly inside leather cover bounds!)
      const sPos = slabGeo.attributes.position as THREE.BufferAttribute;
      for (let vi = 0; vi < sPos.count; vi++) {
        const px = sPos.getX(vi);
        const py = sPos.getY(vi);
        const pz = sPos.getZ(vi);
        const edgeMask = THREE.MathUtils.clamp((px / wSpan) * 0.8 + Math.abs(pz / halfD) * 0.4 - 0.32, 0, 1);
        const wave = Math.sin(pz * 16 + px * 11 + li * 1.7) * 0.0032 * edgeMask;
        sPos.setY(vi, py + wave);
      }
      slabGeo.computeVertexNormals();
      const slabMesh = new THREE.Mesh(slabGeo, deckleMats[li % deckleMats.length]);
      slabMesh.position.set(startX, ly + thick * 0.5, 0);
      tiedCordGroup.add(slabMesh);
    }

    // 2. Wide Double-Wrapped Flat Rustic Leather Strap + Chunky Folded Stopper Knot + Trailing Cut Strap End
    tiedCordGroup.add(buildFlatLeatherWrapStrap(0.478, 0.014, 0.056, 0.0085, 0.001, grimoireStrapMat));
    tiedCordGroup.add(buildFlatLeatherWrapStrap(0.514, -0.01, 0.054, 0.0085, 0.0105, grimoireStrapMat));

    const stopperGroup = new THREE.Group();
    placeOnClosedFront(stopperGroup, 0.755, 0.496, 0.02);

    // Chunky folded leather stopper knot sitting snugly against the strap edge (matching Image 3!)
    const knotFoldA = new THREE.Mesh(
      new THREE.TorusGeometry(0.026, 0.012, 20, 44),
      grimoireStrapMat
    );
    knotFoldA.scale.set(1.25, 0.72, 0.92);
    knotFoldA.rotation.set(0.32, 0.28, -0.2);
    stopperGroup.add(knotFoldA);

    const knotFoldB = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.013, 0.028, 12, 24),
      grimoireStrapMat
    );
    knotFoldB.rotation.set(Math.PI / 2, 0.3, 0.45);
    knotFoldB.position.set(0.008, 0.012, -0.006);
    stopperGroup.add(knotFoldB);

    // Flat cut leather strap end emerging cleanly from under the double wrap toward the left edge
    const cutTailShape = new THREE.Shape();
    cutTailShape.moveTo(-0.025, 0);
    cutTailShape.lineTo(0.025, 0);
    cutTailShape.lineTo(0.024, 0.145);
    cutTailShape.lineTo(-0.024, 0.135);
    cutTailShape.closePath();
    const cutTailGeo = new THREE.ExtrudeGeometry(cutTailShape, {
      depth: 0.0082,
      bevelEnabled: true,
      bevelThickness: 0.0018,
      bevelSize: 0.0018,
      bevelSegments: 4,
    });
    cutTailGeo.rotateX(-Math.PI / 2);
    const cutTail = new THREE.Mesh(cutTailGeo, grimoireStrapMat);
    cutTail.position.set(-0.032, 0.006, 0.018);
    cutTail.rotation.y = 0.22;
    stopperGroup.add(cutTail);
    tiedCordGroup.add(stopperGroup);
  } else {
    // Two snugly tied parallel/crossed cord wraps around the notebook waist
    tiedCordGroup.add(buildWrapCordLoop(0.486, 0.012, 0.0005));
    tiedCordGroup.add(buildWrapCordLoop(0.514, -0.012, 0.002));

    // Sleek low-profile flat tied cord crossover + resting tails (zero bulky protruding knot bump!)
    const knotU = hasFlap ? 0.74 : 0.82;
    surf.evalPoint(knotU, cordV, 0, tmpP);
    surf.evalNormal(knotU, cordV, 0, tmpN);
    const knotLift = shellThick * 0.5 + cordRadius * 0.62 + (hasFlap ? flapThickForCord * 0.45 : 0);
    const knotGroup = new THREE.Group();
    knotGroup.position.copy(tmpP).addScaledVector(tmpN, knotLift);
    knotGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmpN);

    const flatTieWrap = new THREE.Mesh(
      new THREE.TorusGeometry(cordRadius * 1.45, cordRadius * 0.62, 24, 48),
      cordMat
    );
    flatTieWrap.rotation.x = Math.PI * 0.5;
    flatTieWrap.scale.set(1.0, 1.0, 0.38);
    flatTieWrap.castShadow = true;
    knotGroup.add(flatTieWrap);

    // Two natural resting cord tails flowing softly out of the tied knot
    const tailACurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.002, 0.002, 0.004),
      new THREE.Vector3(-0.022, 0.005, 0.036),
      new THREE.Vector3(-0.048, -0.001, 0.082),
      new THREE.Vector3(-0.068, -0.003, 0.125),
    ]);
    const tailAMesh = new THREE.Mesh(
      new THREE.TubeGeometry(tailACurve, 64, cordRadius * 0.88, 20, false),
      cordMat
    );
    tailAMesh.castShadow = true;
    knotGroup.add(tailAMesh);

    const tailBCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.002, 0.002, -0.004),
      new THREE.Vector3(-0.026, 0.004, -0.038),
      new THREE.Vector3(-0.014, -0.001, -0.088),
      new THREE.Vector3(-0.032, -0.003, -0.132),
    ]);
    const tailBMesh = new THREE.Mesh(
      new THREE.TubeGeometry(tailBCurve, 64, cordRadius * 0.88, 20, false),
      cordMat
    );
    tailBMesh.castShadow = true;
    knotGroup.add(tailBMesh);

    tiedCordGroup.add(knotGroup);
  }

  // Ensure EVERY cord, strap, eyelet, pearl, crystal, and gold charm genuinely casts AND receives shadows!
  tiedCordGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  for (const a of burgundyEyeletAnchors) {
    a.obj.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  // -------------------------------------------------------------------------
  // 3B. SCULPTED BEVELED CLOSURE FLAPS ('trifold_wrap' & 'tab_buckle') — CLEAN LEATHER, ZERO GOLD STUDS!
  // -------------------------------------------------------------------------
  let flapRiserPivot: THREE.Group | null = null;
  let flapTonguePivot: THREE.Group | null = null;
  if (layout === 'trifold_wrap' || layout === 'tab_buckle') {
    const isFullHeight = layout === 'trifold_wrap';
    // Match the softly rounded fore-edge depth cleanly so zero sharp corners stick out past the cover!
    const flapDepth = isFullHeight ? bD * 0.935 : Math.min(0.24, bD * 0.24);
    const flapThick = shellThick * 0.92;
    // Exact clearance above the convex front-cover crown so the tongue rests flush atop the leather with zero clipping!
    const flapRiserLen = bH * 1.02 + 0.017;
    const flapTongueLen = isFullHeight ? bW * 0.31 : bW * 0.26;

    flapRiserPivot = new THREE.Group();
    flapRiserPivot.position.set(bW - 0.004, shellThick * 0.5, 0);
    rigRoot.add(flapRiserPivot);

    // Continuous curved leather fold-gusset along the lower fore-edge bend (eliminates corner gap!)
    const foldRollGeo = new THREE.CylinderGeometry(
      flapThick * 0.52,
      flapThick * 0.52,
      flapDepth - 0.016,
      48
    );
    foldRollGeo.rotateX(Math.PI / 2);
    const bottomBendRoll = new THREE.Mesh(foldRollGeo, outerLeatherMat);
    bottomBendRoll.castShadow = true;
    bottomBendRoll.receiveShadow = true;
    flapRiserPivot.add(bottomBendRoll);

    const riserGeo = createBeveledLeatherPanelGeo(flapRiserLen, flapThick, flapDepth, 0.022);
    const riserMesh = new THREE.Mesh(riserGeo, [outerLeatherMat, edgeBurnishMat]);
    riserMesh.castShadow = true;
    riserMesh.receiveShadow = true;
    flapRiserPivot.add(riserMesh);

    flapTonguePivot = new THREE.Group();
    flapTonguePivot.position.set(flapRiserLen, 0, 0);
    flapRiserPivot.add(flapTonguePivot);

    const topBendRoll = new THREE.Mesh(foldRollGeo, outerLeatherMat);
    topBendRoll.castShadow = true;
    topBendRoll.receiveShadow = true;
    flapTonguePivot.add(topBendRoll);

    const tongueGeo = createBeveledLeatherPanelGeo(
      flapTongueLen,
      flapThick,
      flapDepth,
      isFullHeight ? 0.056 : 0.06
    );
    const tongueMesh = new THREE.Mesh(tongueGeo, [outerLeatherMat, edgeBurnishMat]);
    tongueMesh.castShadow = true;
    tongueMesh.receiveShadow = true;
    flapTonguePivot.add(tongueMesh);
  }

  // -------------------------------------------------------------------------
  // 6. SUPPLE DRAPED WOVEN SILK RIBBON BOOKMARK (V-NOTCH SWALLOWTAIL CUT!) & BINDER CLIP
  // -------------------------------------------------------------------------
  let bmGroup: THREE.Group | null = null;
  if (spec.hasTwistedBookmark) {
    bmGroup = new THREE.Group();
    const ribbonColorHex =
      spec.skin === 'croc_forest'
        ? '#B89756'
        : spec.skin === 'croc_oxblood'
          ? '#C49F5E'
          : '#8D232B';
    const ribbonTex = createSatinRibbonTexture(ribbonColorHex, spec.anisotropy);
    extraOwnedTextures.push(ribbonTex);
    const ribbonMat = new THREE.MeshPhysicalMaterial({
      map: ribbonTex,
      roughness: 0.54,
      metalness: 0.04,
      sheen: 0.84,
      sheenColor: new THREE.Color(ribbonColorHex).offsetHSL(0, -0.05, 0.25),
      sheenRoughness: 0.45,
      side: THREE.DoubleSide,
    });
    // Natural gravity-draped ribbon emerging from between the pages at the spine throat & resting gently on the desk
    const bmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(spineHingeX + 0.03, bH * 0.44, -bD * 0.36),
      new THREE.Vector3(spineHingeX + 0.055, bH * 0.38, -bD * 0.5),
      new THREE.Vector3(spineHingeX + 0.095, bH * 0.16, -bD * 0.58),
      new THREE.Vector3(spineHingeX + 0.145, 0.011, -bD * 0.65),
      new THREE.Vector3(spineHingeX + 0.22, 0.0055, -bD * 0.72),
    ]);
    const ribbonGeo = createDrapedRibbonGeometry(bmCurve, 0.034, 96);
    const bmMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    bmMesh.castShadow = true;
    bmMesh.receiveShadow = true;
    bmGroup.add(bmMesh);
    rigRoot.add(bmGroup);
  }

  let clipAnchor: THREE.Group | null = null;
  if (spec.hasBinderClipPhoto && spec.polaroidTex && spec.vintageCardTex) {
    clipAnchor = new THREE.Group();
    const cardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.003, 0.3),
      new THREE.MeshStandardMaterial({ map: spec.vintageCardTex, roughness: 0.82 })
    );
    cardMesh.position.set(-0.055, 0.003, 0.11);
    cardMesh.rotation.y = 0.14;
    cardMesh.castShadow = true;
    clipAnchor.add(cardMesh);

    const polaroidMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.0035, 0.255),
      new THREE.MeshStandardMaterial({ map: spec.polaroidTex, roughness: 0.42 })
    );
    polaroidMesh.position.set(0.025, 0.0075, 0.095);
    polaroidMesh.rotation.y = -0.09;
    polaroidMesh.castShadow = true;
    clipAnchor.add(polaroidMesh);

    const clipBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.068), goldHardwareMat);
    clipBody.position.set(0, 0.018, -0.045);
    clipBody.castShadow = true;
    clipAnchor.add(clipBody);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.036, 0.026, -0.072),
      new THREE.Vector3(-0.052, 0.036, -0.155),
      new THREE.Vector3(0, 0.04, -0.178),
      new THREE.Vector3(0.052, 0.036, -0.155),
      new THREE.Vector3(0.036, 0.026, -0.072),
    ]);
    const handleWire = new THREE.Mesh(
      new THREE.TubeGeometry(handleCurve, 64, 0.0042, 20, false),
      goldHardwareMat
    );
    clipAnchor.add(handleWire);
    rigRoot.add(clipAnchor);
  }

  // -------------------------------------------------------------------------
  // LIVE ARTICULATION UPDATER (Synchronizes cover, 100-sheet stacks, eyelets, cord & charms!)
  // -------------------------------------------------------------------------
  const upZ = new THREE.Vector3(0, 0, 1);
  const upY = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion();
  let curOpen = 0;

  const computeSharedThrowUp = (openArch: number) =>
    (0.019 + maxBlockH * 0.16) * Math.pow(THREE.MathUtils.clamp(openArch, 0, 1), 1.35);

  const syncPaperStacks = () => {
    const o = curOpen;
    const turnedCount = Math.max(0, currentSheet - 1);
    const remainingCount = Math.max(0, totalSheets - currentSheet);
    const sheetFrac = THREE.MathUtils.clamp(turnedCount / Math.max(1, totalSheets - 1), 0, 0.985);

    // Smooth open-arch ramp (0 when closed inside U-cover -> 1 full Smyth-sewn saddle & spine throw-up when open!)
    const openArch = THREE.MathUtils.smoothstep(o, 0.18, 0.96);
    const sharedThrowUpH = computeSharedThrowUp(openArch);

    // True proportional stack heights: right stack thins smoothly as pages turn, left stack grows from sheet 1 upward!
    const rightFrac = Math.max(0.015, 1 - sheetFrac * o);
    const leftFrac = sheetFrac * o;
    const rightH = Math.max(0.0022, maxBlockH * rightFrac);
    const leftH = turnedCount === 0 ? 0.0018 : Math.max(0.0022, maxBlockH * leftFrac);

    const spineCenterNow = bH * 0.51 * (1 - o) + Math.PI * (bH * 0.51 - shellThick * 0.5) * 0.5 * o;
    const stackBaseY = shellThick + 0.004;
    const spineGutterX = spineCenterNow - 0.012;

    // Update curved right book-block
    rightStackMesh.visible = remainingCount > 0 || o < 0.25;
    rightBlock.updateBlock(rightH, maxBlockH, openArch, sharedThrowUpH);
    rightStackMesh.position.set(spineGutterX + 0.002, stackBaseY, 0);

    midCardSheet.visible = o < 0.22;
    midCardSheet.position.set(spineCenterNow + pageW * 0.48 - 0.012, stackBaseY + rightH * 0.48, 0);

    looseSlip.visible = o < 0.28;
    looseSlip.position.set(spineCenterNow + pageW * 0.52, stackBaseY + rightH * 0.42, -0.14);

    // Update curved left book-block + left turned sheet layers pivoting together from the shared sewn spine hinge
    leftPageGroup.visible = o > 0.14;
    if (leftPageGroup.visible) {
      leftStackMesh.visible = turnedCount >= 2;
      leftBlock.updateBlock(leftH, maxBlockH, openArch, sharedThrowUpH);
      const leftAngle = (1 - o) * Math.PI * 0.84;
      leftPageGroup.rotation.z = -leftAngle;
      leftPageGroup.position.set(spineGutterX - 0.002, stackBaseY, 0);
      leftStackMesh.position.set(0, 0, 0);
      leftStackMesh.rotation.z = 0;
    }

    // Update woven cotton-super spine arch bridge spanning underneath the hollow throw-up tunnel!
    spineBridgeMesh.visible = o > 0.34;
    if (spineBridgeMesh.visible) {
      const bPos = spineBridgeGeo.attributes.position as THREE.BufferAttribute;
      const bridgeSpan = pageW * 0.18;
      const halfD = pageD * 0.5 - 0.004;
      for (let i = 0; i <= bridgeNu; i++) {
        const t = i / bridgeNu; // 0..1 across [-bridgeSpan..+bridgeSpan]
        const x = (t * 2 - 1) * bridgeSpan;
        const uAbs = Math.abs(x) / pageW;
        const y = stackBaseY + sharedThrowUpH * Math.exp(-Math.pow(uAbs / 0.21, 1.65)) - 0.0016;
        bPos.setXYZ(i, x, y, -halfD);
        bPos.setXYZ(bridgeNu + 1 + i, x, y, halfD);
      }
      bPos.needsUpdate = true;
      spineBridgeGeo.computeVertexNormals();
      spineBridgeGeo.computeBoundingSphere();
      spineBridgeMesh.position.set(spineGutterX, 0, 0);
    }

    // Count-accurate fanned individual paper sheets per side!
    const showSpreads = o > 0.22;
    rightSpreadMesh.visible = showSpreads;
    leftSpreadMesh.visible = showSpreads;

    const visibleRightLayers = showSpreads ? Math.min(MAX_RIGHT_LAYERS, remainingCount) : 0;
    const visibleLeftLayers = showSpreads ? Math.min(MAX_LEFT_LAYERS, Math.max(0, turnedCount - 1)) : 0;

    for (let k = 0; k < MAX_RIGHT_LAYERS; k++) {
      rightSheetLayers[k].mesh.visible = k < visibleRightLayers;
    }
    for (let k = 0; k < MAX_LEFT_LAYERS; k++) {
      leftSheetLayers[k].mesh.visible = k < visibleLeftLayers;
    }

    if (showSpreads) {
      const spreadFade = THREE.MathUtils.smoothstep(o, 0.22, 0.82);

      // Right side: visible remaining fanned sheets beneath top spread
      const rightStepLift = 0.0024 * spreadFade;
      for (let k = 0; k < visibleRightLayers; k++) {
        const layer = rightSheetLayers[k];
        const frac = (k + 1) / (visibleRightLayers + 1);
        const edgeStagger = (visibleRightLayers - k) * 0.0016;
        layer.mesh.position.set(spineGutterX + 0.002, 0, 0);
        shapeRestingSewnSheet(
          layer.geo,
          sheetNu,
          layerNv,
          pageW + edgeStagger,
          pageD,
          1,
          stackBaseY,
          rightH,
          maxBlockH,
          openArch,
          sharedThrowUpH,
          rightStepLift * (k + 1),
          (0.0024 + frac * 0.0068) * spreadFade
        );
      }

      const rightTopLift = (0.0036 + visibleRightLayers * 0.0024) * spreadFade;
      rightSpreadMesh.position.set(spineGutterX + 0.002, 0, 0);
      shapeRestingSewnSheet(
        rightSpreadGeo,
        sheetNu,
        sheetNv,
        pageW,
        pageD,
        1,
        stackBaseY,
        rightH,
        maxBlockH,
        openArch,
        sharedThrowUpH,
        rightTopLift,
        (0.0048 + Math.min(1, remainingCount / 8) * 0.0064) * spreadFade
      );

      // Left side: EVERY turned page up to 10 adds a distinct visible fanned sheet layer with natural edge stagger!
      const leftStepLift = 0.0023 * spreadFade;
      for (let k = 0; k < visibleLeftLayers; k++) {
        const layer = leftSheetLayers[k];
        const frac = (k + 1) / (visibleLeftLayers + 1);
        // Subtle organic stair-stepped paper fore-edge stagger so each individual turned sheet is countable!
        const edgeStagger =
          (visibleLeftLayers - k) * 0.0024 + Math.sin(k * 2.1) * 0.0012;
        layer.mesh.position.set(0, 0, 0);
        shapeRestingSewnSheet(
          layer.geo,
          sheetNu,
          layerNv,
          pageW + edgeStagger,
          pageD,
          -1,
          0,
          leftH,
          maxBlockH,
          openArch,
          sharedThrowUpH,
          leftStepLift * (k + 1),
          (0.0022 + frac * 0.0078) * spreadFade
        );
      }

      const leftTopLift = (0.0034 + visibleLeftLayers * 0.0023) * spreadFade;
      leftSpreadMesh.position.set(0, 0, 0);
      shapeRestingSewnSheet(
        leftSpreadGeo,
        sheetNu,
        sheetNv,
        pageW,
        pageD,
        -1,
        0,
        leftH,
        maxBlockH,
        openArch,
        sharedThrowUpH,
        leftTopLift,
        (0.0036 + Math.min(1, turnedCount / 10) * 0.0082) * spreadFade
      );
    }
  };

  const applyOpenState = (open: number) => {
    curOpen = THREE.MathUtils.clamp(open, 0, 1);
    updateMorph(curOpen);

    // Recenter rigRoot smoothly: when closed, center on [-w/2..+w/2]; when open, center on spine (x=0)
    rigRoot.position.x = -bW * 0.5 * (1 - curOpen);

    // Grounded contact shadow widens smoothly from closed cover width to full 2-page spread width!
    if (bookContactShadow) {
      const shW = THREE.MathUtils.lerp(bW + 0.24, bW * 2.08 + 0.3, curOpen);
      const shD = bD + 0.24;
      bookContactShadow.scale.set(shW, 1, shD);
      bookContactShadow.position.set(-0.02, 0.0016, 0.014);
    }

    // Slip tied double-wrap binding cord smoothly off once opening begins (active on ALL closed journals!)
    tiedCordGroup.visible = curOpen < 0.18;
    tiedCordGroup.scale.setScalar(1 + curOpen * 0.14);

    // Track twin gold spine eyelets smoothly along the opening burgundy croc cover!
    for (let i = 0; i < burgundyEyeletAnchors.length; i++) {
      const a = burgundyEyeletAnchors[i];
      surf.evalPoint(a.u, a.v, curOpen, tmpP);
      surf.evalNormal(a.u, a.v, curOpen, tmpN);
      a.obj.position.copy(tmpP).addScaledVector(tmpN, shellThick * 0.5 + 0.0015);
      a.obj.quaternion.setFromUnitVectors(upY, tmpN);
    }

    // Animate sculpted beveled trifold flap / side snap tab cleanly with zero corner gap
    if (flapRiserPivot && flapTonguePivot) {
      const closeFactor = 1 - curOpen;
      const riserT = THREE.MathUtils.clamp(closeFactor / 0.6, 0, 1);
      const tongueT = THREE.MathUtils.clamp((closeFactor - 0.35) / 0.65, 0, 1);
      const spineHalfFlat = Math.PI * (bH * 0.51 - shellThick * 0.5) * 0.5;
      const rightEdgeX =
        bH * 0.51 * (1 - curOpen) + spineHalfFlat * curOpen + (bW - bH * 0.51) - 0.004;
      flapRiserPivot.position.set(rightEdgeX, shellThick * 0.5, 0);
      flapRiserPivot.rotation.z = riserT * (Math.PI * 0.5);
      flapTonguePivot.rotation.z = tongueT * (Math.PI * 0.5);
    }

    // Keep woven silk headbands tucked inside the closed/opening spine throat
    const hbVisible = curOpen < 0.48;
    topHeadband.visible = hbVisible;
    botHeadband.visible = hbVisible;
    if (hbVisible) {
      const spineCenterNow =
        bH * 0.51 * (1 - curOpen) + Math.PI * (bH * 0.51 - shellThick * 0.5) * 0.5 * curOpen;
      topHeadband.position.x = spineCenterNow - 0.012;
      botHeadband.position.x = spineCenterNow - 0.012;
    }

    // Optional binder clip + Polaroid travels right along with the opening front cover!
    if (clipAnchor) {
      surf.evalPoint(0.85, 0.16, curOpen, tmpP);
      surf.evalNormal(0.85, 0.16, curOpen, tmpN);
      clipAnchor.position.copy(tmpP).addScaledVector(tmpN, shellThick * 0.5 + 0.005);
      clipAnchor.quaternion.setFromUnitVectors(upY, tmpN);
      clipAnchor.visible = curOpen < 0.55; // Tucked cleanly beneath opened cover once flipped flat
    }

    if (bmGroup) {
      bmGroup.position.y = -curOpen * 0.004;
    }

    syncPaperStacks();
  };

  applyOpenState(0);

  const _ancP0 = new THREE.Vector3();
  const _ancP1 = new THREE.Vector3();
  const _ancN = new THREE.Vector3();
  const _ancX = new THREE.Vector3();
  const _ancY = new THREE.Vector3();
  const _ancZ = new THREE.Vector3();
  const _ancMat = new THREE.Matrix4();
  const _ancSample: SewnProfileSample = { bottomY: 0, topY: 0, shingleTopX: 0 };
  const _ancSample2: SewnProfileSample = { bottomY: 0, topY: 0, shingleTopX: 0 };
  const _projLocal = new THREE.Vector3();
  const _leftRotQuat = new THREE.Quaternion();
  const _zAxisVec = new THREE.Vector3(0, 0, 1);

  const handle: SoftLeatherJournalHandle = {
    bookId: spec.bookId,
    group,
    rigRoot,
    shellMesh,
    rightSpreadMesh,
    leftSpreadMesh,
    pbrBinding,
    width: bW,
    depth: bD,
    totalSheets,
    currentSheet,
    openAmount: 0,
    targetOpen: 0,

    setOpenAmount(open: number) {
      handle.openAmount = THREE.MathUtils.clamp(open, 0, 1);
      applyOpenState(handle.openAmount);
    },

    setCurrentSheet(sheet: number) {
      const clamped = Math.max(1, Math.min(totalSheets, Math.round(sheet)));
      if (clamped === currentSheet) return;
      currentSheet = clamped;
      handle.currentSheet = clamped;

      const nextRight = createJournalSpreadCanvasTexture(
        spec.bookTitle,
        currentSheet,
        totalSheets,
        'right',
        spec.anisotropy,
        spec.onTextureReady
      );
      const nextLeft = createJournalSpreadCanvasTexture(
        spec.bookTitle,
        currentSheet,
        totalSheets,
        'left',
        spec.anisotropy,
        spec.onTextureReady
      );
      rightSpreadMat.map = nextRight;
      rightSpreadMat.needsUpdate = true;
      turningFrontMat.map = nextRight;
      turningFrontMat.needsUpdate = true;
      leftSpreadMat.map = nextLeft;
      leftSpreadMat.needsUpdate = true;
      rightTex.dispose();
      leftTex.dispose();
      rightTex = nextRight;
      leftTex = nextLeft;

      syncPaperStacks();
    },

    setPageTurn(theta: number, bend: number, visible: boolean) {
      turningMesh.visible = visible && curOpen > 0.5;
      if (!turningMesh.visible) return;
      const sheetFrac = THREE.MathUtils.clamp((currentSheet - 1) / Math.max(1, totalSheets - 1), 0.04, 0.96);
      const rightH = Math.max(0.006, maxBlockH * (1 - sheetFrac));
      const leftH = Math.max(0.004, maxBlockH * sheetFrac);
      const spineCenterNow = Math.PI * (bH * 0.51 - shellThick * 0.5) * 0.5;
      const sharedThrowUpH = computeSharedThrowUp(1);
      turningMesh.position.set(spineCenterNow - 0.012, 0, 0);
      shapeJournalSheet(
        turningGeo,
        sheetNu,
        sheetNv,
        pageW,
        pageD,
        shellThick + 0.002,
        rightH,
        leftH,
        maxBlockH,
        sharedThrowUpH,
        theta,
        bend
      );
    },

    evalCoverAnchor(
      uNorm: number,
      vNorm: number,
      outPos: THREE.Vector3,
      outQuat: THREE.Quaternion
    ): boolean {
      const uSurf = THREE.MathUtils.lerp(0.69, 0.955, THREE.MathUtils.clamp((uNorm + 1) * 0.5, 0, 1));
      const vSurf = THREE.MathUtils.lerp(0.11, 0.89, THREE.MathUtils.clamp((vNorm + 1) * 0.5, 0, 1));

      surf.evalPoint(uSurf, vSurf, curOpen, _ancP0);
      surf.evalNormal(uSurf, vSurf, curOpen, _ancN);

      const du = 0.006;
      surf.evalPoint(Math.min(0.995, uSurf + du), vSurf, curOpen, _ancP1);
      _ancX.subVectors(_ancP1, _ancP0).normalize();
      _ancZ.copy(_ancN).normalize();
      _ancY.crossVectors(_ancZ, _ancX).normalize();
      _ancX.crossVectors(_ancY, _ancZ).normalize();

      _ancMat.makeBasis(_ancX, _ancY, _ancZ);
      outQuat.setFromRotationMatrix(_ancMat);
      outPos.copy(_ancP0).addScaledVector(_ancZ, shellThick * 0.5 + 0.0085);

      // Stays visibly glued onto the cover throughout the entire opening arc, tucking cleanly beneath when flat on desk
      return curOpen < 0.84;
    },

    evalPageAnchor(
      side: 'left' | 'right',
      uNorm: number,
      vNorm: number,
      outPos: THREE.Vector3,
      outQuat: THREE.Quaternion
    ): boolean {
      if (curOpen < 0.34) return false;
      const o = curOpen;
      const openArch = THREE.MathUtils.smoothstep(o, 0.14, 0.96);
      const spreadFade = THREE.MathUtils.smoothstep(o, 0.22, 0.82);
      const sharedThrowUpH = computeSharedThrowUp(o);
      const sheetFrac = THREE.MathUtils.clamp((currentSheet - 1) / Math.max(1, totalSheets - 1), 0.04, 0.96);
      const rightH = Math.max(0.006, maxBlockH * (1 - sheetFrac * o));
      const leftH = Math.max(0.004, maxBlockH * (sheetFrac * o));
      const spineCenterNow = bH * 0.51 * (1 - o) + Math.PI * (bH * 0.51 - shellThick * 0.5) * 0.5 * o;
      const stackBaseY = shellThick + 0.004;
      const spineGutterX = spineCenterNow - 0.012;

      const zNorm = THREE.MathUtils.clamp(vNorm, -0.84, 0.84);
      const z = zNorm * (pageD * 0.46);
      const sideSign: 1 | -1 = side === 'right' ? 1 : -1;
      const stackH = side === 'right' ? rightH : leftH;
      const uRadial =
        side === 'right'
          ? THREE.MathUtils.clamp((uNorm + 1) * 0.5, 0.09, 0.91)
          : THREE.MathUtils.clamp((1 - uNorm) * 0.5, 0.09, 0.91);

      const layerLift = 0.0074 * spreadFade;
      const foreCurl = (side === 'right' ? 0.0108 : 0.0112) * spreadFade;

      const evalPageY = (uR: number, sample: SewnProfileSample) => {
        evalSewnBookProfile(uR, stackH, maxBlockH, openArch, sharedThrowUpH, sample);
        const archBreath = Math.sin(uR * Math.PI) * layerLift * 0.55;
        const outerFan = Math.pow(uR, 2.35) * foreCurl;
        const cornerWave = Math.pow(uR, 2.4) * Math.pow(Math.abs(zNorm), 2.0) * foreCurl * 0.42;
        return sample.topY + 0.0012 + layerLift * (0.2 + 0.8 * uR) + archBreath + outerFan + cornerWave;
      };

      const y0 = evalPageY(uRadial, _ancSample);
      const x0 = sideSign * (uRadial * pageW + _ancSample.shingleTopX);

      const du = 0.012;
      const uNext = Math.min(0.98, uRadial + du);
      const y1 = evalPageY(uNext, _ancSample2);
      const x1 = sideSign * (uNext * pageW + _ancSample2.shingleTopX);

      // Compute rightward tangent (+X on page)
      if (side === 'right') {
        _ancX.set(x1 - x0, y1 - y0, 0).normalize();
      } else {
        _ancX.set(x0 - x1, y0 - y1, 0).normalize();
      }
      _ancY.set(0, 0, -1); // Top of page
      _ancZ.crossVectors(_ancX, _ancY).normalize();
      _ancY.crossVectors(_ancZ, _ancX).normalize();
      _ancMat.makeBasis(_ancX, _ancY, _ancZ);
      outQuat.setFromRotationMatrix(_ancMat);

      if (side === 'right') {
        outPos.set(spineGutterX + 0.002 + x0, stackBaseY + y0, z).addScaledVector(_ancZ, 0.0085);
      } else {
        const leftAngle = (1 - o) * Math.PI * 0.84;
        _ancP0.set(x0, y0, z).addScaledVector(_ancZ, 0.0085);
        _leftRotQuat.setFromAxisAngle(_zAxisVec, -leftAngle);
        _ancP0.applyQuaternion(_leftRotQuat);
        outPos.set(spineGutterX - 0.002 + _ancP0.x, stackBaseY + _ancP0.y, _ancP0.z);
        outQuat.premultiply(_leftRotQuat);
      }
      return true;
    },

    projectWorldToCoverUV(worldPt: THREE.Vector3): { u: number; v: number } {
      rigRoot.updateWorldMatrix(true, false);
      _projLocal.copy(worldPt);
      rigRoot.worldToLocal(_projLocal);
      const spineX = bH * 0.51;
      const uFrac = (_projLocal.x - spineX) / Math.max(0.15, bW - spineX);
      const u = THREE.MathUtils.clamp(uFrac * 2 - 1, -0.84, 0.84);
      const v = THREE.MathUtils.clamp(_projLocal.z / (bD * 0.44), -0.84, 0.84);
      return { u, v };
    },

    projectWorldToPageUV(
      worldPt: THREE.Vector3
    ): { side: 'left' | 'right'; u: number; v: number } {
      rigRoot.updateWorldMatrix(true, false);
      _projLocal.copy(worldPt);
      rigRoot.worldToLocal(_projLocal);
      const o = curOpen;
      const spineCenterNow = bH * 0.51 * (1 - o) + Math.PI * (bH * 0.51 - shellThick * 0.5) * 0.5 * o;
      const spineGutterX = spineCenterNow - 0.012;
      const side: 'left' | 'right' = _projLocal.x >= spineGutterX ? 'right' : 'left';
      const uRadial = Math.abs(_projLocal.x - spineGutterX) / Math.max(0.15, pageW);
      const u =
        side === 'right'
          ? THREE.MathUtils.clamp(uRadial * 2 - 1, -0.82, 0.82)
          : THREE.MathUtils.clamp(1 - uRadial * 2, -0.82, 0.82);
      const v = THREE.MathUtils.clamp(_projLocal.z / (pageD * 0.44), -0.82, 0.82);
      return { side, u, v };
    },
  };

  return handle;
}
