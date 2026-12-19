import * as THREE from 'three';
import type {
  JournalLayoutType,
  JournalSizeCode,
  SahifaBook,
} from '../types/sahifa';
import {
  bindBakedLeatherBinderAtlas,
  bindSculptedLeatherJournalPBR,
  createReverseRuledPaperTexture,
  drawBinderPageToCanvas,
  type SoftLeatherJournalSkin,
} from '../scene/sahifaTextures';
import { createPageStackEdgeTexture } from '../scene/sahifaBaker';

export interface BookExportBundleInfo {
  fileName: string;
  bookName: string;
}

const JOURNAL_SIZE_DIMS: Record<
  JournalSizeCode,
  { width: number; depth: number; height: number }
> = {
  A5: { width: 0.86, depth: 1.16, height: 0.16 },
  A6: { width: 0.78, depth: 1.06, height: 0.152 },
  A7: { width: 0.66, depth: 0.9, height: 0.144 },
  M5: { width: 0.58, depth: 0.78, height: 0.136 },
};

// =========================================================================
// ZERO-DEPENDENCY STANDARD ZIP ARCHIVE BUILDER (Store mode + IEEE CRC-32)
// =========================================================================
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

interface ZipEntryInput {
  path: string;
  data: Uint8Array;
}

function createZipBlob(entries: ZipEntryInput[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const data = entry.data;
    const sum = crc32(data);

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // store (no compression)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, sum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, data);

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    centralParts.push(ch);

    offset += lh.length + data.length;
  }

  let centralSize = 0;
  for (const c of centralParts) centralSize += c.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((u) => new Uint8Array(u)),
    ...centralParts.map((u) => new Uint8Array(u)),
    new Uint8Array(eocd),
  ];
  return new Blob(blobParts, { type: 'application/zip' });
}

function textToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function textureImageToDataUrl(
  tex: THREE.Texture | null | undefined,
  fallbackHex: string,
  size = 512
): string {
  const buildFallback = () => {
    const fc = document.createElement('canvas');
    fc.width = size;
    fc.height = size;
    const fCtx = fc.getContext('2d')!;
    fCtx.fillStyle = fallbackHex;
    fCtx.fillRect(0, 0, size, size);
    return fc.toDataURL('image/png');
  };

  if (!tex || !tex.image) return buildFallback();

  const img = tex.image as unknown;

  try {
    // 1. HTMLCanvasElement (CanvasTexture: albedo, pages, page edges)
    if (img instanceof HTMLCanvasElement) {
      return img.toDataURL('image/png');
    }

    // 2. THREE.DataTexture raw pixel buffer ({ data: Uint16Array | Uint8Array | Float32Array, width, height })
    if (
      typeof img === 'object' &&
      img !== null &&
      'data' in img &&
      'width' in img &&
      'height' in img
    ) {
      const raw = img as {
        data: ArrayLike<number>;
        width: number;
        height: number;
      };
      const w = Math.max(1, Math.floor(raw.width));
      const h = Math.max(1, Math.floor(raw.height));
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      const imageData = ctx.createImageData(w, h);
      const dst = imageData.data;
      const src = raw.data;
      const len = Math.min(dst.length, src.length);

      if (tex.type === THREE.HalfFloatType || src instanceof Uint16Array) {
        const fromHalf = THREE.DataUtils.fromHalfFloat;
        for (let i = 0; i < len; i++) {
          const f = fromHalf(src[i]);
          dst[i] = Math.round(THREE.MathUtils.clamp(Number.isFinite(f) ? f : 0.5, 0, 1) * 255);
        }
      } else if (src instanceof Float32Array) {
        for (let i = 0; i < len; i++) {
          const f = src[i];
          dst[i] = Math.round(THREE.MathUtils.clamp(Number.isFinite(f) ? f : 0.5, 0, 1) * 255);
        }
      } else {
        for (let i = 0; i < len; i++) {
          dst[i] = src[i];
        }
      }

      // Ensure full alpha channel if buffer is opaque normal/roughness
      for (let i = 3; i < dst.length; i += 4) {
        if (dst[i] === 0) dst[i] = 255;
      }

      ctx.putImageData(imageData, 0, 0);
      return c.toDataURL('image/png');
    }

    // 3. HTMLImageElement / ImageBitmap
    if (
      img instanceof HTMLImageElement ||
      (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap)
    ) {
      const w = img instanceof HTMLImageElement ? img.naturalWidth || img.width : img.width;
      const h = img instanceof HTMLImageElement ? img.naturalHeight || img.height : img.height;
      if (w > 0 && h > 0) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0, w, h);
        return c.toDataURL('image/png');
      }
    }
  } catch {
    return buildFallback();
  }

  return buildFallback();
}

function resolveBookSkin(book: SahifaBook): SoftLeatherJournalSkin {
  if (book.leatherSkin) return book.leatherSkin;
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
}

function resolveBookLayout(book: SahifaBook): JournalLayoutType {
  return book.journalLayout || 'band_wrap';
}

function createJournalFrontPageCanvas(book: SahifaBook): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#F5EFE3';
  ctx.fillRect(0, 0, c.width, c.height);

  // Gentle warm cotton grain wash
  const grad = ctx.createLinearGradient(0, 0, c.width, 0);
  grad.addColorStop(0, 'rgba(65, 48, 30, 0.08)');
  grad.addColorStop(0.06, 'rgba(65, 48, 30, 0.0)');
  grad.addColorStop(1, 'rgba(65, 48, 30, 0.02)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Soft archival ruled lines
  ctx.strokeStyle = 'rgba(138, 122, 102, 0.28)';
  ctx.lineWidth = 1.2;
  for (let y = 160; y <= c.height - 80; y += 36) {
    ctx.beginPath();
    ctx.moveTo(58, y);
    ctx.lineTo(c.width - 58, y);
    ctx.stroke();
  }

  // Arabic book header
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#2B2219';
  ctx.font = 'bold 34px "Cairo", "Amiri", sans-serif';
  ctx.fillText(book.name || 'دفتر جلدي', c.width - 64, 96);

  ctx.fillStyle = '#736352';
  ctx.font = '20px "Cairo", sans-serif';
  ctx.fillText(book.subtitle || '١٠٠ ورقة قطنية', c.width - 64, 130);

  return c;
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function sanitizeFileSlug(raw: string, fallback: string): string {
  const clean = raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '-');
  return clean || fallback;
}

async function bakeJournalCoverPBR(skin: SoftLeatherJournalSkin, monogram: string): Promise<{
  albedoUrl: string;
  normalUrl: string;
  roughnessUrl: string;
  pbrParams: {
    clearcoat: number;
    clearcoatRoughness: number;
    sheen: number;
    sheenHex: string;
    normalScale: number;
    isFur: boolean;
  };
}> {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.02,
    normalScale: new THREE.Vector2(0.42, 0.42),
  });

  const bindingRef: { current: ReturnType<typeof bindSculptedLeatherJournalPBR> | null } = {
    current: null,
  };
  await new Promise<void>((resolve) => {
    let finished = false;
    const done = () => {
      if (!finished) {
        finished = true;
        resolve();
      }
    };
    bindingRef.current = bindSculptedLeatherJournalPBR(mat, {
      skin,
      monogram,
      anisotropy: 4,
      onReady: done,
    });
    window.setTimeout(done, 4000);
  });

  const albedoUrl = textureImageToDataUrl(mat.map, '#4A2618');
  const normalUrl = textureImageToDataUrl(mat.normalMap, '#8080FF');
  const roughnessUrl = textureImageToDataUrl(mat.roughnessMap, '#909090');
  const pbrParams = {
    clearcoat: mat.clearcoat,
    clearcoatRoughness: mat.clearcoatRoughness,
    sheen: mat.sheen,
    sheenHex: `#${mat.sheenColor.getHexString()}`,
    normalScale: mat.normalScale.x,
    isFur: skin === 'pony_cowhide' || skin === 'pony_zebra' || skin === 'pony_dalmatian',
  };

  bindingRef.current?.dispose();
  mat.dispose();
  return { albedoUrl, normalUrl, roughnessUrl, pbrParams };
}

async function bakeBinderCoverPBR(): Promise<{
  albedoUrl: string;
  normalUrl: string;
  roughnessUrl: string;
}> {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.02,
    normalScale: new THREE.Vector2(0.95, 0.95),
  });

  const bindingRef: { current: ReturnType<typeof bindBakedLeatherBinderAtlas> | null } = {
    current: null,
  };
  await new Promise<void>((resolve) => {
    let finished = false;
    const done = () => {
      if (!finished) {
        finished = true;
        resolve();
      }
    };
    bindingRef.current = bindBakedLeatherBinderAtlas(mat, 4, done);
    window.setTimeout(done, 4000);
  });

  const albedoUrl = textureImageToDataUrl(mat.map, '#5E3824');
  const normalUrl = textureImageToDataUrl(mat.normalMap, '#8080FF');
  const roughnessUrl = textureImageToDataUrl(mat.roughnessMap, '#969696');

  bindingRef.current?.dispose();
  mat.dispose();
  return { albedoUrl, normalUrl, roughnessUrl };
}

// =========================================================================
// STANDALONE ES-MODULE RIG CODE GENERATOR (SOFT-WRAP LEATHER / FUR JOURNAL)
// =========================================================================
function generateSoftJournalRigModule(): string {
  return `// Standalone 3D Soft-Wrap Leather / Hair-on-Hide Journal Rig & Animation Module
// Compatible with Three.js r160+ (ES Modules)
// Includes: Articulated Soft-Wrap Cover, Smyth-Sewn Curved Page Block,
// 2 Cotton-Super Spine Arch, Non-Mirrored Two-Sided Page Turning (1..100 sheets),
// and Layout Closures (band_wrap / trifold_wrap / tab_buckle).

export function createBookRig(THREE, textures, spec) {
  const w = spec.dimensions.width;
  const d = spec.dimensions.depth;
  const h = spec.dimensions.height;
  const totalSheets = spec.totalSheets || 100;
  const layout = spec.layout || 'band_wrap';
  const shellThick = 0.015;
  const spineR = h * 0.51;
  const flatLen = w - spineR;
  const uSpineStart = 0.365;
  const uSpineEnd = 0.635;
  const spineArcLen = Math.PI * (spineR - shellThick * 0.5);

  const root = new THREE.Group();
  root.name = spec.id || 'leather_journal';

  // 1. Articulated single-sheet leather cover evaluator (open: 0 = closed U-wrap -> 1 = flat 180 spread)
  function evalCoverPoint(u, v, open, target) {
    const o = THREE.MathUtils.clamp(open, 0, 1);
    const closedWeight = 1 - o;
    const zNorm = v * 2 - 1;
    const z = zNorm * (d * 0.5);
    const waistCinch = Math.exp(-Math.pow(zNorm / 0.32, 2)) * closedWeight;
    const cornerFlare = Math.pow(Math.abs(zNorm), 2.1) * (0.22 + 0.78 * closedWeight);
    const edgeRoundPull = Math.pow(Math.max(0, (Math.abs(zNorm) - 0.84) / 0.16), 2.2) * 0.024;
    const spineHalfFlat = spineArcLen * 0.5;
    const spineStartX = spineR * closedWeight + spineHalfFlat * o;

    if (u < uSpineStart) {
      const s = 1 - u / uSpineStart;
      const x = spineStartX + s * flatLen - edgeRoundPull * Math.pow(s, 3);
      const y = shellThick * 0.5 + Math.sin(s * Math.PI) * 0.0035 * closedWeight;
      return target.set(x, y, z);
    }

    const totalSweep = Math.PI * (1 - o * 0.985);
    const arcRadius = totalSweep > 0.04 ? spineArcLen / totalSweep : 1e5;

    if (u <= uSpineEnd) {
      const t = (u - uSpineStart) / (uSpineEnd - uSpineStart);
      if (totalSweep <= 0.04) {
        return target.set(spineStartX - t * spineArcLen, shellThick * 0.5 + Math.sin(t * Math.PI) * 0.004, z);
      }
      const theta = -Math.PI * 0.5 - t * totalSweep;
      const rx = arcRadius * (1.03 - 0.045 * waistCinch + 0.025 * cornerFlare);
      const ry = arcRadius;
      return target.set(spineStartX + Math.cos(theta) * rx, shellThick * 0.5 + ry + Math.sin(theta) * ry, z);
    }

    const s = (u - uSpineEnd) / (1 - uSpineEnd);
    const flapLen = flatLen + 0.028 * (1 - 0.18 * waistCinch);
    let endX, endY, tanX, tanY;
    if (totalSweep <= 0.04) {
      endX = spineStartX - spineArcLen;
      endY = shellThick * 0.5;
      tanX = -1;
      tanY = 0;
    } else {
      const endTheta = -Math.PI * 0.5 - totalSweep;
      const rx = arcRadius * (1.03 - 0.045 * waistCinch + 0.025 * cornerFlare);
      const ry = arcRadius;
      endX = spineStartX + Math.cos(endTheta) * rx;
      endY = shellThick * 0.5 + ry + Math.sin(endTheta) * ry;
      const rawTx = Math.sin(endTheta) * rx;
      const rawTy = -Math.cos(endTheta) * ry;
      const len = Math.hypot(rawTx, rawTy) || 1;
      tanX = rawTx / len;
      tanY = rawTy / len;
    }
    const outX = -tanY;
    const outY = tanX;
    const along = s * flapLen - edgeRoundPull * Math.pow(s, 3);
    const normalOffset =
      Math.sin(s * Math.PI) * 0.0125 * closedWeight -
      0.0145 * waistCinch * (0.28 + 0.72 * s) +
      0.014 * cornerFlare * Math.pow(s, 1.55) -
      0.017 * Math.pow(s, 2.75) * closedWeight -
      0.008 * Math.pow(s, 2) * o;

    return target.set(
      endX + tanX * along + outX * normalOffset,
      Math.max(shellThick * 0.5, endY + tanY * along + outY * normalOffset),
      z
    );
  }

  const _p0 = new THREE.Vector3();
  const _pu = new THREE.Vector3();
  const _pv = new THREE.Vector3();
  const _du = new THREE.Vector3();
  const _dv = new THREE.Vector3();
  function evalCoverNormal(u, v, open, target) {
    const eps = 0.002;
    evalCoverPoint(Math.max(0, u - eps), v, open, _p0);
    evalCoverPoint(Math.min(1, u + eps), v, open, _pu);
    _du.subVectors(_pu, _p0);
    evalCoverPoint(u, Math.max(0, v - eps), open, _p0);
    evalCoverPoint(u, Math.min(1, v + eps), open, _pv);
    _dv.subVectors(_pv, _p0);
    return target.crossVectors(_dv, _du).normalize();
  }

  // Watertight morphable leather shell geometry
  const nu = 48, nv = 18;
  const cols = nu + 1, rows = nv + 1, gridVerts = cols * rows;
  const rimQuads = nu * 2 + nv * 2;
  const positions = new Float32Array((gridVerts * 2 + rimQuads * 4) * 3);
  const uvs = new Float32Array((gridVerts * 2 + rimQuads * 4) * 2);
  const outerIndices = [], innerIndices = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const q = j * cols + i;
      uvs[q * 2] = i / nu;
      uvs[q * 2 + 1] = 1 - j / nv;
      uvs[(gridVerts + q) * 2] = i / nu;
      uvs[(gridVerts + q) * 2 + 1] = 1 - j / nv;
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols, dIdx = c + 1;
      outerIndices.push(a, c, b, b, c, dIdx);
      const ia = gridVerts + a, ib = gridVerts + b, ic = gridVerts + c, id = gridVerts + dIdx;
      innerIndices.push(ia, ib, ic, ib, id, ic);
    }
  }
  let rc = gridVerts * 2;
  for (let k = 0; k < rimQuads; k++) {
    uvs[rc * 2] = 0; uvs[rc * 2 + 1] = 0;
    uvs[(rc + 1) * 2] = 1; uvs[(rc + 1) * 2 + 1] = 0;
    uvs[(rc + 2) * 2] = 1; uvs[(rc + 2) * 2 + 1] = 1;
    uvs[(rc + 3) * 2] = 0; uvs[(rc + 3) * 2 + 1] = 1;
    innerIndices.push(rc, rc + 1, rc + 2, rc, rc + 2, rc + 3);
    rc += 4;
  }
  const shellGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  shellGeo.setAttribute('position', posAttr);
  shellGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  const idxBuf = new Uint32Array(outerIndices.length + innerIndices.length);
  idxBuf.set(outerIndices, 0);
  idxBuf.set(innerIndices, outerIndices.length);
  shellGeo.setIndex(new THREE.BufferAttribute(idxBuf, 1));
  shellGeo.addGroup(0, outerIndices.length, 0);
  shellGeo.addGroup(outerIndices.length, innerIndices.length, 1);

  const pTmp = new THREE.Vector3(), nTmp = new THREE.Vector3();
  const copyV = (dst, src) => {
    positions[dst * 3] = positions[src * 3];
    positions[dst * 3 + 1] = positions[src * 3 + 1];
    positions[dst * 3 + 2] = positions[src * 3 + 2];
  };
  function updateShell(open) {
    const halfT = shellThick * 0.5;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        evalCoverPoint(i / nu, j / nv, open, pTmp);
        evalCoverNormal(i / nu, j / nv, open, nTmp);
        const q = j * cols + i;
        positions[q * 3] = pTmp.x + nTmp.x * halfT;
        positions[q * 3 + 1] = pTmp.y + nTmp.y * halfT;
        positions[q * 3 + 2] = pTmp.z + nTmp.z * halfT;
        const iq = gridVerts + q;
        positions[iq * 3] = pTmp.x - nTmp.x * halfT;
        positions[iq * 3 + 1] = pTmp.y - nTmp.y * halfT;
        positions[iq * 3 + 2] = pTmp.z - nTmp.z * halfT;
      }
    }
    let cur = gridVerts * 2;
    const writeRim = (a, b, c, dIdx) => {
      copyV(cur, a); copyV(cur + 1, b); copyV(cur + 2, c); copyV(cur + 3, dIdx);
      cur += 4;
    };
    for (let i = 0; i < nu; i++) writeRim(i, i + 1, gridVerts + i + 1, gridVerts + i);
    for (let i = 0; i < nu; i++) { const o0 = nv * cols + i; writeRim(o0 + 1, o0, gridVerts + o0, gridVerts + o0 + 1); }
    for (let j = 0; j < nv; j++) { const o0 = j * cols; writeRim(o0 + cols, o0, gridVerts + o0, gridVerts + o0 + cols); }
    for (let j = 0; j < nv; j++) { const o0 = j * cols + nu; writeRim(o0, o0 + cols, gridVerts + o0 + cols, gridVerts + o0); }
    posAttr.needsUpdate = true;
    shellGeo.computeVertexNormals();
  }

  const pbr = spec.pbr || {};
  const outerMat = new THREE.MeshPhysicalMaterial({
    map: textures.coverAlbedo,
    normalMap: textures.coverNormal,
    normalScale: new THREE.Vector2(pbr.normalScale || 0.42, pbr.normalScale || 0.42),
    roughnessMap: textures.coverRoughness,
    roughness: 1.0,
    metalness: 0.02,
    clearcoat: pbr.clearcoat ?? 0.16,
    clearcoatRoughness: pbr.clearcoatRoughness ?? 0.42,
    sheen: pbr.sheen ?? 0.25,
    sheenColor: new THREE.Color(pbr.sheenHex || '#7A543E'),
    sheenRoughness: 0.56,
  });
  const suedeMat = new THREE.MeshStandardMaterial({ color: 0x3b251c, roughness: 0.92, metalness: 0.0 });
  const shellMesh = new THREE.Mesh(shellGeo, [outerMat, suedeMat]);
  shellMesh.castShadow = true;
  shellMesh.receiveShadow = true;
  root.add(shellMesh);

  // 2. Curved Smyth-Sewn Page Blocks + Cotton Super Spine Bridge + Non-Mirrored Turning Sheet
  const pageW = w - 0.11;
  const pageD = d - 0.09;
  const fullStackH = Math.max(0.088, h - shellThick * 2.25);

  function evalSewnProfile(u, vLayer, blockH, archFactor, throwUp) {
    const outerLift = Math.pow(u, 0.72) * Math.exp(-u * 3.1) * (0.042 + blockH * 0.42) * archFactor;
    const innerArch = Math.sin(Math.PI * Math.min(1, u / 0.24)) * throwUp * archFactor;
    const y = innerArch * (1 - vLayer) + (blockH + outerLift) * vLayer;
    const shingle = Math.pow(vLayer, 1.35) * blockH * 0.16 * (0.2 + 0.8 * archFactor) * Math.pow(u, 1.6);
    return { xFrac: Math.max(0, u - shingle), y };
  }

  function makeCurvedBlock(side) {
    const segU = 20;
    const geo = new THREE.PlaneGeometry(pageW, pageD, segU, 2);
    geo.rotateX(-Math.PI / 2);
    // Extrude thick curved slab via simple custom top/side mesh
    const boxGeo = new THREE.BoxGeometry(pageW, fullStackH, pageD, segU, 4, 2);
    const basePos = boxGeo.attributes.position.array.slice();
    const pos = boxGeo.attributes.position;
    function update(blockH, archFactor, throwUp) {
      const safeH = Math.max(0.008, blockH);
      for (let i = 0; i < pos.count; i++) {
        const bx = basePos[i * 3];
        const by = basePos[i * 3 + 1];
        const bz = basePos[i * 3 + 2];
        const u = THREE.MathUtils.clamp((bx + pageW * 0.5) / pageW, 0, 1);
        const vL = THREE.MathUtils.clamp((by + fullStackH * 0.5) / fullStackH, 0, 1);
        const prof = evalSewnProfile(u, vL, safeH, archFactor, throwUp);
        pos.setXYZ(i, side * prof.xFrac * pageW, prof.y, bz);
      }
      pos.needsUpdate = true;
      boxGeo.computeVertexNormals();
    }
    return { geo: boxGeo, update };
  }

  const edgesMat = new THREE.MeshStandardMaterial({ map: textures.pageEdges, roughness: 0.9 });
  const frontPageMat = new THREE.MeshStandardMaterial({
    map: textures.pageFront,
    roughness: 0.86,
    side: THREE.FrontSide,
  });
  const backPageMat = new THREE.MeshStandardMaterial({
    map: textures.pageBack,
    roughness: 0.88,
    side: THREE.BackSide,
  });

  const rightBlock = makeCurvedBlock(1);
  const rightBlockMesh = new THREE.Mesh(rightBlock.geo, [
    edgesMat, edgesMat, frontPageMat, edgesMat, edgesMat, edgesMat,
  ]);
  rightBlockMesh.position.y = shellThick + 0.003;
  rightBlockMesh.castShadow = true;
  rightBlockMesh.receiveShadow = true;
  root.add(rightBlockMesh);

  const leftBlock = makeCurvedBlock(-1);
  const leftBlockMesh = new THREE.Mesh(leftBlock.geo, [
    edgesMat, edgesMat, backPageMat, edgesMat, edgesMat, edgesMat,
  ]);
  leftBlockMesh.position.y = shellThick + 0.003;
  leftBlockMesh.castShadow = true;
  leftBlockMesh.receiveShadow = true;
  root.add(leftBlockMesh);

  // Two-sided turning page (FrontSide + BackSide => ZERO mirrored text!)
  const turnNu = 20, turnNv = 8;
  const turnGeo = new THREE.PlaneGeometry(pageW, pageD, turnNu, turnNv);
  const turnPos = turnGeo.attributes.position;
  const turnUv = turnGeo.attributes.uv;
  function shapeTurnSheet(theta, bend, hingeY) {
    const cosT = Math.cos(theta), sinT = Math.sin(theta);
    for (let i = 0; i < turnPos.count; i++) {
      const u = turnUv.getX(i);
      const v = turnUv.getY(i);
      const r = u * pageW;
      const z = (0.5 - v) * pageD;
      const arch = Math.sin(u * Math.PI) * (0.04 + Math.abs(bend) * 0.12);
      const x = r * cosT - arch * sinT * 0.5;
      const y = hingeY + r * sinT + arch * Math.max(0.25, Math.abs(cosT));
      turnPos.setXYZ(i, x, y, z);
    }
    turnPos.needsUpdate = true;
    turnGeo.computeVertexNormals();
  }

  const turnGroup = new THREE.Group();
  turnGroup.add(
    new THREE.Mesh(turnGeo, frontPageMat),
    new THREE.Mesh(turnGeo, backPageMat)
  );
  turnGroup.visible = false;
  root.add(turnGroup);

  // Layout Closure Hardware
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x3b1e16, roughness: 0.72 });
  const cordMesh = new THREE.Mesh(
    new THREE.TorusGeometry(w * 0.54, 0.011, 10, 48),
    cordMat
  );
  cordMesh.rotation.y = Math.PI / 2;
  cordMesh.scale.set(0.32, 1.0, 1.0);
  cordMesh.position.set(w * 0.48, h * 0.52, 0);
  cordMesh.visible = layout === 'band_wrap';
  root.add(cordMesh);

  // State & Animation Controller
  let openAmount = 0;
  let targetOpen = 0;
  let currentSheet = 1;
  let flipActive = false;
  let flipProgress = 0;
  let flipDir = 1;

  function applyPose() {
    updateShell(openAmount);
    const fracLeft = THREE.MathUtils.clamp((currentSheet - 1) / Math.max(1, totalSheets - 1), 0, 1);
    const arch = THREE.MathUtils.clamp((openAmount - 0.12) / 0.88, 0, 1);
    const rightH = fullStackH * (1 - fracLeft * 0.84 * arch);
    const leftH = fullStackH * (0.1 + fracLeft * 0.84) * arch;
    rightBlock.update(rightH, arch, 0.014);
    leftBlock.update(Math.max(0.01, leftH), arch, 0.014);
    leftBlockMesh.visible = arch > 0.08;
    cordMesh.visible = layout === 'band_wrap' && openAmount < 0.2;
    root.position.x = -w * 0.5 * (1 - openAmount);
  }
  applyPose();

  return {
    group: root,
    open() { targetOpen = 1; },
    close() { targetOpen = 0; },
    toggleOpen() { targetOpen = targetOpen < 0.5 ? 1 : 0; },
    flipNext() {
      if (targetOpen < 0.5) { targetOpen = 1; return; }
      if (currentSheet >= totalSheets) { currentSheet = 1; targetOpen = 0; return; }
      currentSheet += 1;
      flipActive = true;
      flipProgress = 0;
      flipDir = 1;
      applyPose();
    },
    flipPrev() {
      if (targetOpen < 0.5) { targetOpen = 1; return; }
      if (currentSheet <= 1) { targetOpen = 0; return; }
      currentSheet -= 1;
      flipActive = true;
      flipProgress = 0;
      flipDir = -1;
      applyPose();
    },
    getState() {
      return { open: targetOpen > 0.5, currentSheet, totalSheets };
    },
    update(dt) {
      let dirty = false;
      if (Math.abs(openAmount - targetOpen) > 0.002) {
        openAmount = THREE.MathUtils.damp(openAmount, targetOpen, 7.2, dt);
        dirty = true;
      } else if (openAmount !== targetOpen) {
        openAmount = targetOpen;
        dirty = true;
      }
      if (dirty) applyPose();

      if (flipActive) {
        flipProgress = Math.min(1, flipProgress + dt * 2.1);
        const p = flipProgress;
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const theta = flipDir === 1 ? ease * Math.PI : (1 - ease) * Math.PI;
        const bend = Math.sin(p * Math.PI) * 0.55 * flipDir;
        if (p >= 1) {
          flipActive = false;
          turnGroup.visible = false;
        } else {
          turnGroup.visible = openAmount > 0.45;
          shapeTurnSheet(theta, bend, shellThick + fullStackH * 0.65);
        }
      }
    },
    dispose() {
      shellGeo.dispose();
      rightBlock.geo.dispose();
      leftBlock.geo.dispose();
      turnGeo.dispose();
      outerMat.dispose();
      suedeMat.dispose();
      edgesMat.dispose();
      frontPageMat.dispose();
      backPageMat.dispose();
      cordMat.dispose();
    },
  };
}
`;
}

// =========================================================================
// STANDALONE ES-MODULE RIG CODE GENERATOR (BROWN 6-RING LEATHER BINDER)
// =========================================================================
function generateBrownBinderRigModule(): string {
  return `// Standalone 3D Brown Full-Grain Leather 6-Ring Binder Rig & Animation Module
// Includes: 2-Stage Articulated Fold (Full-Height Right Flap First -> Left Cover Over Top),
// Chrome 6-Ring Hardware, Curved 100-Sheet Paper Pad, and Non-Mirrored Two-Sided Page Flipping.

export function createBookRig(THREE, textures, spec) {
  const binderWingW = 0.94;
  const binderD = 1.48;
  const binderThick = 0.036;
  const spineWallW = 0.162;
  const flapRiserH = 0.118;
  const smallFlapW = 0.34;
  const totalSheets = spec.totalSheets || 100;

  const root = new THREE.Group();
  root.name = 'brown_leather_ring_binder';

  const center = new THREE.Group();
  root.add(center);

  const leatherMat = new THREE.MeshPhysicalMaterial({
    map: textures.coverAlbedo,
    normalMap: textures.coverNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.coverRoughness,
    roughness: 1.0,
    metalness: 0.02,
    sheen: 0.28,
    sheenColor: new THREE.Color(0x9b6c4a),
  });

  // Right Wing
  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(binderWingW, binderThick, binderD), leatherMat);
  rightWing.position.set(binderWingW * 0.5, binderThick * 0.5, 0);
  rightWing.castShadow = true;
  rightWing.receiveShadow = true;
  center.add(rightWing);

  // Stage 1: Full-Height Right Leather Flap
  const strapRiserPivot = new THREE.Group();
  strapRiserPivot.position.set(binderWingW, binderThick * 0.5, 0);
  center.add(strapRiserPivot);

  const riserWall = new THREE.Mesh(new THREE.BoxGeometry(flapRiserH, 0.024, binderD - 0.01), leatherMat);
  riserWall.position.set(flapRiserH * 0.5, 0, 0);
  strapRiserPivot.add(riserWall);

  const strapFlapPivot = new THREE.Group();
  strapFlapPivot.position.set(flapRiserH, 0, 0);
  strapRiserPivot.add(strapFlapPivot);

  const fullHeightFlap = new THREE.Mesh(new THREE.BoxGeometry(smallFlapW, 0.024, binderD - 0.01), leatherMat);
  fullHeightFlap.position.set(smallFlapW * 0.5, 0, 0);
  strapFlapPivot.add(fullHeightFlap);

  // Stage 2: Spine + Left Cover Wing
  const spinePivot = new THREE.Group();
  spinePivot.position.set(0, binderThick * 0.5, 0);
  center.add(spinePivot);

  const spineWall = new THREE.Mesh(new THREE.BoxGeometry(spineWallW, binderThick * 0.94, binderD), leatherMat);
  spineWall.position.set(-spineWallW * 0.5, 0, 0);
  spinePivot.add(spineWall);

  const leftPivot = new THREE.Group();
  leftPivot.position.set(-spineWallW, 0, 0);
  spinePivot.add(leftPivot);

  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(binderWingW, binderThick, binderD), leatherMat);
  leftWing.position.set(-binderWingW * 0.5, 0, 0);
  leftWing.castShadow = true;
  leftWing.receiveShadow = true;
  leftPivot.add(leftWing);

  // Chrome 6-Ring Mechanism
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6e8ec,
    metalness: 1.0,
    roughness: 0.2,
    clearcoat: 0.45,
  });
  const spineRail = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.022, binderD - 0.18), chromeMat);
  spineRail.position.set(0.01, binderThick + 0.011, 0);
  center.add(spineRail);

  const ringZs = [-0.47, -0.34, -0.21, 0.21, 0.34, 0.47];
  const ringGeo = new THREE.TorusGeometry(0.066, 0.0128, 18, 42, Math.PI * 1.18);
  for (const rz of ringZs) {
    const ring = new THREE.Mesh(ringGeo, chromeMat);
    ring.position.set(0.044, binderThick + 0.028, rz);
    center.add(ring);
  }

  // 100-Sheet Paper Pad + Non-Mirrored Two-Sided Turning Page
  const padW = 0.82;
  const padD = 1.32;
  const padH = 0.064;
  const edgesMat = new THREE.MeshStandardMaterial({ map: textures.pageEdges, roughness: 0.9 });
  const frontMat = new THREE.MeshStandardMaterial({ map: textures.pageFront, roughness: 0.86, side: THREE.FrontSide });
  const backMat = new THREE.MeshStandardMaterial({ map: textures.pageBack, roughness: 0.88, side: THREE.BackSide });

  const padGeo = new THREE.BoxGeometry(padW, padH, padD);
  const padMesh = new THREE.Mesh(padGeo, [edgesMat, edgesMat, frontMat, edgesMat, edgesMat, edgesMat]);
  padMesh.position.set(0.055 + padW * 0.5, binderThick + padH * 0.5, 0);
  padMesh.castShadow = true;
  padMesh.receiveShadow = true;
  center.add(padMesh);

  const turnGeo = new THREE.PlaneGeometry(padW, padD, 20, 8);
  const turnPos = turnGeo.attributes.position;
  const turnUv = turnGeo.attributes.uv;
  function shapeTurn(theta, bend) {
    const cosT = Math.cos(theta), sinT = Math.sin(theta);
    const hingeY = binderThick + padH + 0.02;
    for (let i = 0; i < turnPos.count; i++) {
      const u = turnUv.getX(i);
      const v = turnUv.getY(i);
      const r = u * padW;
      const z = (0.5 - v) * padD;
      const arch = Math.sin(u * Math.PI) * (0.04 + Math.abs(bend) * 0.12);
      turnPos.setXYZ(i, r * cosT - arch * sinT * 0.45, hingeY + r * sinT + arch * 0.6, z);
    }
    turnPos.needsUpdate = true;
    turnGeo.computeVertexNormals();
  }
  const turnGroup = new THREE.Group();
  turnGroup.position.set(0.055, 0, 0);
  turnGroup.add(new THREE.Mesh(turnGeo, frontMat), new THREE.Mesh(turnGeo, backMat));
  turnGroup.visible = false;
  center.add(turnGroup);

  let foldCur = 0;
  let foldTarget = 0;
  let currentSheet = 1;
  let flipActive = false;
  let flipProgress = 0;
  let flipDir = 1;

  function applyFold(f) {
    foldCur = THREE.MathUtils.clamp(f, 0, 1);
    const flapStage = THREE.MathUtils.clamp(foldCur / 0.46, 0, 1);
    const flapEase = flapStage < 0.5 ? 2 * flapStage * flapStage : 1 - Math.pow(-2 * flapStage + 2, 2) / 2;
    strapRiserPivot.rotation.z = flapEase * Math.PI * 0.5;
    strapFlapPivot.rotation.z = THREE.MathUtils.clamp((flapStage - 0.25) / 0.75, 0, 1) * Math.PI * 0.5;

    const coverStage = THREE.MathUtils.clamp((foldCur - 0.44) / 0.56, 0, 1);
    const coverEase = coverStage < 0.5 ? 2 * coverStage * coverStage : 1 - Math.pow(-2 * coverStage + 2, 2) / 2;
    spinePivot.rotation.z = -coverEase * Math.PI * 0.5;
    leftPivot.rotation.z = -coverEase * Math.PI * 0.5;
    center.position.x = -0.02 - 0.44 * coverEase;
  }
  applyFold(0);

  function syncPad() {
    const frac = Math.max(0.14, (totalSheets + 1 - currentSheet) / totalSheets);
    padMesh.scale.y = frac;
    padMesh.position.y = binderThick + (padH * frac) * 0.5;
  }

  return {
    group: root,
    open() { foldTarget = 0; },
    close() { foldTarget = 1; },
    toggleOpen() { foldTarget = foldTarget > 0.5 ? 0 : 1; },
    flipNext() {
      if (foldTarget > 0.5) { foldTarget = 0; return; }
      if (currentSheet >= totalSheets) { currentSheet = 1; foldTarget = 1; syncPad(); return; }
      currentSheet += 1;
      syncPad();
      flipActive = true;
      flipProgress = 0;
      flipDir = 1;
    },
    flipPrev() {
      if (foldTarget > 0.5) { foldTarget = 0; return; }
      if (currentSheet <= 1) { foldTarget = 1; return; }
      currentSheet -= 1;
      syncPad();
      flipActive = true;
      flipProgress = 0;
      flipDir = -1;
    },
    getState() {
      return { open: foldTarget < 0.5, currentSheet, totalSheets };
    },
    update(dt) {
      if (Math.abs(foldCur - foldTarget) > 0.002) {
        applyFold(THREE.MathUtils.damp(foldCur, foldTarget, 6.8, dt));
      } else if (foldCur !== foldTarget) {
        applyFold(foldTarget);
      }
      if (flipActive) {
        flipProgress = Math.min(1, flipProgress + dt * 2.1);
        const p = flipProgress;
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const theta = flipDir === 1 ? ease * Math.PI : (1 - ease) * Math.PI;
        const bend = Math.sin(p * Math.PI) * 0.55 * flipDir;
        if (p >= 1) {
          flipActive = false;
          turnGroup.visible = false;
        } else {
          turnGroup.visible = foldCur < 0.12;
          shapeTurn(theta, bend);
        }
      }
    },
    dispose() {
      padGeo.dispose();
      ringGeo.dispose();
      turnGeo.dispose();
      leatherMat.dispose();
      chromeMat.dispose();
      edgesMat.dispose();
      frontMat.dispose();
      backMat.dispose();
    },
  };
}
`;
}

// =========================================================================
// STANDALONE DOUBLE-CLICKABLE HTML5 3D VIEWER GENERATOR
// =========================================================================
function generateStandaloneViewerHtml(
  title: string,
  specJson: string,
  rigCode: string,
  embeddedTextures: {
    coverAlbedo: string;
    coverNormal: string;
    coverRoughness: string;
    pageFront: string;
    pageBack: string;
    pageEdges: string;
  }
): string {
  // Strip leading `export ` so index.html can run cleanly even from file:// without CORS module errors,
  // while bookRig.js inside the ZIP keeps proper `export function createBookRig(...)` for bundler/ESM use!
  const inlineRig = rigCode.replace('export function createBookRig', 'function createBookRig');
  const safeTitle = title.replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — عارض ثلاثي الأبعاد مستقل</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #1e1915; font-family: system-ui, -apple-system, sans-serif; color: #f6f1e9; }
    #stage { width: 100%; height: 100%; }
    .hud {
      position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%);
      display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: center;
      padding: 10px 14px; border-radius: 16px; background: rgba(34, 28, 24, 0.94);
      border: 1px solid #4a3f35; box-shadow: 0 12px 32px rgba(0,0,0,0.35);
    }
    .title {
      position: fixed; top: 16px; right: 16px; padding: 8px 14px; border-radius: 14px;
      background: rgba(34, 28, 24, 0.92); border: 1px solid #4a3f35; font-size: 14px; font-weight: 700; color: #f5e6ce;
    }
    button {
      height: 34px; padding: 0 14px; border-radius: 10px; border: 1px solid #594b3e;
      background: #352d26; color: #f5efe6; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    button:hover { background: #463b32; }
    button.primary { background: #c9a356; border-color: #c9a356; color: #1a140b; }
    button.primary:hover { background: #d6b164; }
    #sheetLabel { font-size: 12px; color: #d8cbb8; padding: 0 6px; }
  </style>
  <script type="importmap">
    {
      "imports": {
        "three": "https://unpkg.com/three@0.174.0/build/three.module.js",
        "three/addons/": "https://unpkg.com/three@0.174.0/examples/jsm/"
      }
    }
  </script>
</head>
<body>
  <div id="stage"></div>
  <div class="title">${safeTitle}</div>
  <div class="hud">
    <button class="primary" id="btnToggle">فتح / إغلاق الكتاب</button>
    <button id="btnNext">الورقة التالية</button>
    <button id="btnPrev">الورقة السابقة</button>
    <span id="sheetLabel">ورقة 1 / 100</span>
    <button id="btnReset">إعادة الكاميرا</button>
  </div>

  <script type="module">
    import * as THREE from 'three';
    import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

    const BOOK_SPEC = ${specJson};
    const EMBEDDED_TEX = ${JSON.stringify(embeddedTextures)};

    ${inlineRig}

    const stage = document.getElementById('stage');
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    stage.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc8c0b4);

    const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.05, 30);
    camera.position.set(0.15, 1.85, 1.45);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0.06, 0);

    const hemi = new THREE.HemisphereLight(0xf3f6fa, 0x9b8670, 0.85);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
    key.position.set(3.2, 4.2, 2.1);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0002;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xc8d8ee, 0.55);
    fill.position.set(-3.0, 2.5, 1.6);
    scene.add(fill);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshStandardMaterial({ color: 0xc9b498, roughness: 0.78 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const loader = new THREE.TextureLoader();
    const loadTex = (url, isColor) => {
      const t = loader.load(url);
      if (isColor) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      return t;
    };

    const textures = {
      coverAlbedo: loadTex(EMBEDDED_TEX.coverAlbedo, true),
      coverNormal: loadTex(EMBEDDED_TEX.coverNormal, false),
      coverRoughness: loadTex(EMBEDDED_TEX.coverRoughness, false),
      pageFront: loadTex(EMBEDDED_TEX.pageFront, true),
      pageBack: loadTex(EMBEDDED_TEX.pageBack, true),
      pageEdges: loadTex(EMBEDDED_TEX.pageEdges, true),
    };

    const rig = createBookRig(THREE, textures, BOOK_SPEC);
    scene.add(rig.group);

    const sheetLabel = document.getElementById('sheetLabel');
    const syncLabel = () => {
      const s = rig.getState();
      sheetLabel.textContent = \`ورقة \${s.currentSheet} / \${s.totalSheets}\`;
    };
    syncLabel();

    document.getElementById('btnToggle').addEventListener('click', () => { rig.toggleOpen(); syncLabel(); });
    document.getElementById('btnNext').addEventListener('click', () => { rig.flipNext(); syncLabel(); });
    document.getElementById('btnPrev').addEventListener('click', () => { rig.flipPrev(); syncLabel(); });
    document.getElementById('btnReset').addEventListener('click', () => {
      camera.position.set(0.15, 1.85, 1.45);
      controls.target.set(0, 0.06, 0);
      controls.update();
    });

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    let last = performance.now();
    function animate(now) {
      requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      rig.update(dt);
      controls.update();
      renderer.render(scene, camera);
    }
    requestAnimationFrame(animate);
  </script>
</body>
</html>
`;
}

// =========================================================================
// PUBLIC EXPORTERS: ANY LEATHER/FUR JOURNAL OR THE BROWN 6-RING BINDER
// =========================================================================
export async function exportSingleLeatherBookZip(book: SahifaBook): Promise<BookExportBundleInfo> {
  const skin = resolveBookSkin(book);
  const layout = resolveBookLayout(book);
  const sizeCode: JournalSizeCode = book.journalSize || 'A6';
  const dims = JOURNAL_SIZE_DIMS[sizeCode];
  const monogram = book.name?.trim().charAt(0) || 'ر';
  const totalSheets = book.sheetCount ?? 100;

  const cover = await bakeJournalCoverPBR(skin, monogram);
  const pageFrontCanvas = createJournalFrontPageCanvas(book);
  const pageFrontUrl = pageFrontCanvas.toDataURL('image/png');

  const reverseTex = createReverseRuledPaperTexture(4, false);
  const pageBackUrl = textureImageToDataUrl(reverseTex, '#F4EFE4');
  reverseTex.dispose();

  const edgesTex = createPageStackEdgeTexture(4);
  const pageEdgesUrl = textureImageToDataUrl(edgesTex, '#EAE3D2');
  edgesTex.dispose();

  const spec = {
    type: 'soft_leather_journal',
    id: book.id,
    name: book.name,
    subtitle: book.subtitle,
    skin,
    layout,
    size: sizeCode,
    totalSheets,
    dimensions: dims,
    pbr: cover.pbrParams,
    textures: {
      coverAlbedo: 'textures/cover-albedo.png',
      coverNormal: 'textures/cover-normal.png',
      coverRoughness: 'textures/cover-roughness.png',
      pageFront: 'textures/page-front.png',
      pageBack: 'textures/page-back.png',
      pageEdges: 'textures/page-edges.png',
    },
  };

  const specJson = JSON.stringify(spec, null, 2);
  const rigCode = generateSoftJournalRigModule();
  const viewerHtml = generateStandaloneViewerHtml(book.name, specJson, rigCode, {
    coverAlbedo: cover.albedoUrl,
    coverNormal: cover.normalUrl,
    coverRoughness: cover.roughnessUrl,
    pageFront: pageFrontUrl,
    pageBack: pageBackUrl,
    pageEdges: pageEdgesUrl,
  });

  const readme = `حزمة الكتاب المستقلة — ${book.name}
==================================================
المحتويات:
1. index.html          — افتحه مباشرة في المتصفح لمعاينة الكتاب وتحريكه (فتح/إغلاق + تقليب ١٠٠ ورقة).
2. bookRig.js          — برمجة المجسم ثلاثي الأبعاد وتحريكه وخاماته (وحدة ES Module لـ Three.js).
3. book-spec.json      — أبعاد الكتاب ونوع التقسيمة (${layout}) والخامة (${skin}) وإعدادات PBR.
4. textures/           — خامات PNG المستخرجة بدقة كاملة:
   - cover-albedo.png      (لون ونقشة الغلاف)
   - cover-normal.png      (خريطة البروز/النورمال)
   - cover-roughness.png   (خريطة الخشونة/اللمعة)
   - page-front.png        (واجهة الورقة المسطرة)
   - page-back.png         (ظهر الورقة غير المعكوس)
   - page-edges.png        (حواف ١٠٠ ورقة)
`;

  const slug = sanitizeFileSlug(book.name, book.id);
  const zipBlob = createZipBlob([
    { path: 'index.html', data: textToBytes(viewerHtml) },
    { path: 'bookRig.js', data: textToBytes(rigCode) },
    { path: 'book-spec.json', data: textToBytes(specJson) },
    { path: 'README.txt', data: textToBytes(readme) },
    { path: 'textures/cover-albedo.png', data: dataUrlToUint8Array(cover.albedoUrl) },
    { path: 'textures/cover-normal.png', data: dataUrlToUint8Array(cover.normalUrl) },
    { path: 'textures/cover-roughness.png', data: dataUrlToUint8Array(cover.roughnessUrl) },
    { path: 'textures/page-front.png', data: dataUrlToUint8Array(pageFrontUrl) },
    { path: 'textures/page-back.png', data: dataUrlToUint8Array(pageBackUrl) },
    { path: 'textures/page-edges.png', data: dataUrlToUint8Array(pageEdgesUrl) },
  ]);

  const fileName = `${slug}-3d-pack.zip`;
  triggerBlobDownload(zipBlob, fileName);
  return { fileName, bookName: book.name };
}

export async function exportBrownBinderZip(
  activeBook: SahifaBook,
  selectedDate: string
): Promise<BookExportBundleInfo> {
  const cover = await bakeBinderCoverPBR();

  const pageCanvas = document.createElement('canvas');
  pageCanvas.width = 768;
  pageCanvas.height = 1080;
  drawBinderPageToCanvas(pageCanvas, activeBook, selectedDate);
  const pageFrontUrl = pageCanvas.toDataURL('image/png');

  const reverseTex = createReverseRuledPaperTexture(4, false);
  const pageBackUrl = textureImageToDataUrl(reverseTex, '#F4EFE4');
  reverseTex.dispose();

  const edgesTex = createPageStackEdgeTexture(4);
  const pageEdgesUrl = textureImageToDataUrl(edgesTex, '#EAE3D2');
  edgesTex.dispose();

  const spec = {
    type: 'brown_sewn_notebook',
    id: 'brown_leather_binder',
    name: 'الدفتر البني الجلدي (خياطة يدوية)',
    totalSheets: 100,
    dimensions: { wingWidth: 0.94, depth: 1.48, spineWidth: 0.162, flapWidth: 0.34 },
    textures: {
      coverAlbedo: 'textures/cover-albedo.png',
      coverNormal: 'textures/cover-normal.png',
      coverRoughness: 'textures/cover-roughness.png',
      pageFront: 'textures/page-front.png',
      pageBack: 'textures/page-back.png',
      pageEdges: 'textures/page-edges.png',
    },
  };

  const specJson = JSON.stringify(spec, null, 2);
  const rigCode = generateBrownBinderRigModule();
  const viewerHtml = generateStandaloneViewerHtml(spec.name, specJson, rigCode, {
    coverAlbedo: cover.albedoUrl,
    coverNormal: cover.normalUrl,
    coverRoughness: cover.roughnessUrl,
    pageFront: pageFrontUrl,
    pageBack: pageBackUrl,
    pageEdges: pageEdgesUrl,
  });

  const readme = `حزمة الدفتر البني المستقلة — ${spec.name}
==================================================
المحتويات:
1. index.html          — عارض ثلاثي الأبعاد مستقل (طي مرحلتين: اللسان الكامل ثم الغلاف + تقليب ١٠٠ ورقة).
2. bookRig.js          — برمجة مجسم الدفتر والحلقات وتحريكها (ES Module لـ Three.js).
3. book-spec.json      — الأبعاد والمواصفات.
4. textures/           — جميع خامات الغلاف والورق والحواف بصيغة PNG.
`;

  const zipBlob = createZipBlob([
    { path: 'index.html', data: textToBytes(viewerHtml) },
    { path: 'bookRig.js', data: textToBytes(rigCode) },
    { path: 'book-spec.json', data: textToBytes(specJson) },
    { path: 'README.txt', data: textToBytes(readme) },
    { path: 'textures/cover-albedo.png', data: dataUrlToUint8Array(cover.albedoUrl) },
    { path: 'textures/cover-normal.png', data: dataUrlToUint8Array(cover.normalUrl) },
    { path: 'textures/cover-roughness.png', data: dataUrlToUint8Array(cover.roughnessUrl) },
    { path: 'textures/page-front.png', data: dataUrlToUint8Array(pageFrontUrl) },
    { path: 'textures/page-back.png', data: dataUrlToUint8Array(pageBackUrl) },
    { path: 'textures/page-edges.png', data: dataUrlToUint8Array(pageEdgesUrl) },
  ]);

  const fileName = 'brown-leather-binder-3d-pack.zip';
  triggerBlobDownload(zipBlob, fileName);
  return { fileName, bookName: spec.name };
}
