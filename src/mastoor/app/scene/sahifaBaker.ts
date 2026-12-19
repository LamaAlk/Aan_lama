import * as THREE from 'three';
import type { StudioLightingPreset } from '../types/sahifa';

// =========================================================================
// 1. CINEMATIC MULTI-SOFTBOX HDRI ENVIRONMENT (AAA Metallic, Glass & Leather Reflections)
// =========================================================================
export function createStudioHDRIEnvironment(
  renderer: THREE.WebGLRenderer,
  preset: StudioLightingPreset
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();

  const isNoir = preset === 'noir';
  const isEvening = preset === 'evening';
  const isGolden = preset === 'golden';

  // Deep architectural study cyclorama (authentic dark-room vs softly-lit tonal rolloff, zero blown glare!)
  const domeMat = new THREE.MeshBasicMaterial({
    color: isNoir ? 0x030304 : isEvening ? 0x080706 : isGolden ? 0x1a1612 : 0x262421,
    side: THREE.BackSide,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(18, 28, 18), domeMat);
  envScene.add(dome);

  // Subtle Desk Floor Bounce
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({
      color: isNoir ? 0x050506 : isEvening ? 0x0e0b08 : isGolden ? 0x2d241c : 0x42382e,
      side: THREE.DoubleSide,
    })
  );
  floorBounce.rotation.x = Math.PI / 2;
  floorBounce.position.y = -4;
  envScene.add(floorBounce);

  // Restrained Studio Window Softbox (calibrated for crisp specular catchlights without washing out paper/boards)
  const windowColor = isNoir
    ? new THREE.Color(0.75, 0.82, 0.96)
    : isEvening
      ? new THREE.Color(1.05, 0.72, 0.42)
      : isGolden
        ? new THREE.Color(2.15, 1.58, 1.02)
        : new THREE.Color(2.45, 2.32, 2.12);

  const windowGroup = new THREE.Group();
  windowGroup.position.set(8.4, 5.0, 2.0);
  windowGroup.lookAt(0, 0, 0);
  const paneMat = new THREE.MeshBasicMaterial({ color: windowColor, side: THREE.DoubleSide });
  if (isNoir) {
    for (let s = -3; s <= 3; s++) {
      const slat = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 0.34), paneMat);
      slat.position.set(0, s * 1.16, 0);
      windowGroup.add(slat);
    }
  } else {
    for (const [px, py] of [
      [-2.75, 2.05],
      [2.75, 2.05],
      [-2.75, -2.05],
      [2.75, -2.05],
    ]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 3.6), paneMat);
      pane.position.set(px, py, 0);
      windowGroup.add(pane);
    }
  }
  envScene.add(windowGroup);

  // Overhead Softbox Diffuser Strip
  const topStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(10.5, 3.2),
    new THREE.MeshBasicMaterial({
      color: isNoir
        ? new THREE.Color(0.11, 0.12, 0.15)
        : isEvening
          ? new THREE.Color(0.28, 0.22, 0.16)
          : isGolden
            ? new THREE.Color(0.68, 0.62, 0.54)
            : new THREE.Color(0.95, 0.92, 0.88),
      side: THREE.DoubleSide,
    })
  );
  topStrip.position.set(0.8, 9.8, 0.8);
  topStrip.lookAt(0, 0, 0);
  envScene.add(topStrip);

  // Cool Architectural Skylight Fill on Left
  const coolFill = new THREE.Mesh(
    new THREE.PlaneGeometry(10.5, 7.8),
    new THREE.MeshBasicMaterial({
      color: isNoir
        ? new THREE.Color(0.08, 0.1, 0.14)
        : isEvening
          ? new THREE.Color(0.16, 0.21, 0.3)
          : isGolden
            ? new THREE.Color(0.38, 0.46, 0.58)
            : new THREE.Color(0.55, 0.64, 0.76),
      side: THREE.DoubleSide,
    })
  );
  coolFill.position.set(-9.4, 4.4, 2.6);
  coolFill.lookAt(0, 0, 0);
  envScene.add(coolFill);

  // Subtle Warm Tungsten Lamp Specular Disc
  const tungstenDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.4, 28),
    new THREE.MeshBasicMaterial({
      color: isNoir
        ? new THREE.Color(1.45, 0.78, 0.28)
        : isEvening
          ? new THREE.Color(2.1, 1.25, 0.52)
          : new THREE.Color(1.85, 1.32, 0.72),
      side: THREE.DoubleSide,
    })
  );
  tungstenDisc.position.set(6.8, 1.85, -1.6);
  tungstenDisc.lookAt(0, 0, 0);
  envScene.add(tungstenDisc);

  // Deep Studio Negative-Fill Baffles (gives polished metals, brass bevels & optical glass razor-sharp specular contrast!)
  const negFillMat = new THREE.MeshBasicMaterial({
    color: isEvening ? 0x090808 : 0x1c1916,
    side: THREE.DoubleSide,
  });
  const negFillFront = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), negFillMat);
  negFillFront.position.set(-2.5, 2.2, 9.5);
  negFillFront.lookAt(0, 0, 0);
  envScene.add(negFillFront);

  const negFillBack = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), negFillMat);
  negFillBack.position.set(-4.5, 5.8, -8.5);
  negFillBack.lookAt(0, 0, 0);
  envScene.add(negFillBack);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromScene(envScene, 0.025);
  pmrem.dispose();

  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });

  return envRT;
}

// =========================================================================
// 2. BAKED DESK GLOBAL ILLUMINATION, CONTACT AO & SUNLIGHT BLOOM LIGHTMAP
// =========================================================================
// Maps world desk XZ (deskW = 8.4, deskD = 3.35, center z = 0.12) into a 1024x512 baked lightmap!
export interface DeskOccluderSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  rotY?: number;
  elevation?: number; // taller objects cast slightly longer soft penumbra shadows to the left
  shape?: 'rect' | 'circle';
}

export interface BakedDeskMaps {
  aoMap: THREE.CanvasTexture;
  lightMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function bakeDeskLightingMaps(
  deskW: number,
  deskD: number,
  deskCenterZ: number,
  preset: StudioLightingPreset,
  lampOn: boolean,
  occluders: DeskOccluderSpec[],
  anisotropy: number
): BakedDeskMaps {
  const cw = 1536;
  const ch = 768;
  const isEvening = preset === 'evening' || preset === 'noir';
  const isGolden = preset === 'golden';

  const toU = (wx: number) => ((wx + deskW / 2) / deskW) * cw;
  const toV = (wz: number) => ((wz - (deskCenterZ - deskD / 2)) / deskD) * ch;
  const scaleX = cw / deskW;
  const scaleZ = ch / deskD;

  // --- MAP A: BAKED AMBIENT OCCLUSION + MULTI-LAYER GROUNDED CONTACT SHADOWS ---
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = cw;
  aoCanvas.height = ch;
  const aoCtx = aoCanvas.getContext('2d')!;

  aoCtx.fillStyle = '#FFFFFF';
  aoCtx.fillRect(0, 0, cw, ch);

  // Cinematic architectural room falloff (rich tonal gradient across desk depth & flanks)
  const roomFalloff = aoCtx.createLinearGradient(0, ch * 0.12, cw * 0.78, ch * 0.78);
  roomFalloff.addColorStop(0, isEvening ? 'rgba(22, 18, 16, 0.56)' : 'rgba(54, 46, 40, 0.3)');
  roomFalloff.addColorStop(0.38, isEvening ? 'rgba(26, 22, 20, 0.32)' : 'rgba(58, 50, 44, 0.14)');
  roomFalloff.addColorStop(0.72, 'rgba(54, 46, 40, 0.03)');
  roomFalloff.addColorStop(1, 'rgba(54, 46, 40, 0)');
  aoCtx.fillStyle = roomFalloff;
  aoCtx.fillRect(0, 0, cw, ch);

  // Grounded rear wall & overhanging walnut-ledge ambient occlusion band
  const rearAO = aoCtx.createLinearGradient(0, 0, 0, ch * 0.34);
  rearAO.addColorStop(0, 'rgba(38, 28, 20, 0.48)');
  rearAO.addColorStop(0.42, 'rgba(46, 36, 28, 0.18)');
  rearAO.addColorStop(1, 'rgba(46, 36, 28, 0)');
  aoCtx.fillStyle = rearAO;
  aoCtx.fillRect(0, 0, cw, ch * 0.34);

  // Subtle front bevel edge vignette
  const frontAO = aoCtx.createLinearGradient(0, ch * 0.86, 0, ch);
  frontAO.addColorStop(0, 'rgba(36, 26, 18, 0)');
  frontAO.addColorStop(1, 'rgba(36, 26, 18, 0.24)');
  aoCtx.fillStyle = frontAO;
  aoCtx.fillRect(0, ch * 0.86, cw, ch * 0.14);

  // Multi-layer grounded contact AO beneath every desk object (wide soft bounce shadow + crisp dark contact rim)
  for (const occ of occluders) {
    const cx = toU(occ.x);
    const cy = toV(occ.z);
    const rw = occ.w * scaleX;
    const rd = occ.d * scaleZ;
    const elev = occ.elevation ?? 0.1;

    // Layer 1: Feathered directional penumbra shadow
    aoCtx.save();
    aoCtx.translate(cx - elev * 135, cy + elev * 34);
    aoCtx.rotate(-(occ.rotY || 0));
    aoCtx.filter = `blur(${Math.round(24 + elev * 52)}px)`;
    aoCtx.fillStyle = 'rgba(44, 32, 22, 0.24)';
    if (occ.shape === 'circle') {
      aoCtx.beginPath();
      aoCtx.ellipse(0, 0, rw * 0.56, rd * 0.54, 0, 0, Math.PI * 2);
      aoCtx.fill();
    } else {
      aoCtx.beginPath();
      aoCtx.roundRect(-rw / 2, -rd / 2, rw, rd, 16);
      aoCtx.fill();
    }
    aoCtx.restore();

    // Layer 2: Tight AAA contact crease occlusion directly hugging object footprint
    aoCtx.save();
    aoCtx.translate(cx - elev * 18, cy + elev * 6);
    aoCtx.rotate(-(occ.rotY || 0));
    aoCtx.filter = 'blur(8px)';
    aoCtx.fillStyle = 'rgba(30, 20, 13, 0.44)';
    if (occ.shape === 'circle') {
      aoCtx.beginPath();
      aoCtx.ellipse(0, 0, rw * 0.495, rd * 0.495, 0, 0, Math.PI * 2);
      aoCtx.fill();
    } else {
      aoCtx.beginPath();
      aoCtx.roundRect(-rw / 2, -rd / 2, rw, rd, 10);
      aoCtx.fill();
    }
    aoCtx.restore();
  }

  const aoMap = new THREE.CanvasTexture(aoCanvas);
  aoMap.channel = 1;
  aoMap.anisotropy = Math.max(1, anisotropy);
  aoMap.needsUpdate = true;

  // --- MAP B: BAKED GLOBAL ILLUMINATION + DIAGONAL BEDROOM WINDOW SUN-SHAFT ---
  const lmCanvas = document.createElement('canvas');
  lmCanvas.width = cw;
  lmCanvas.height = ch;
  const lmCtx = lmCanvas.getContext('2d')!;

  const isNoir = preset === 'noir';
  // Rich interior shadow-to-light gradient (authentic dark room vs gentle soft light)
  const baseGrad = lmCtx.createLinearGradient(0, 0, cw, ch * 0.65);
  if (isNoir) {
    baseGrad.addColorStop(0, '#030304');
    baseGrad.addColorStop(0.55, '#070606');
    baseGrad.addColorStop(1, lampOn ? '#18110A' : '#090808');
  } else if (isEvening) {
    baseGrad.addColorStop(0, '#070606');
    baseGrad.addColorStop(0.55, '#120E0A');
    baseGrad.addColorStop(1, lampOn ? '#2B1D10' : '#14100C');
  } else if (isGolden) {
    baseGrad.addColorStop(0, '#13100D');
    baseGrad.addColorStop(0.48, '#281F17');
    baseGrad.addColorStop(0.82, '#4E3B28');
    baseGrad.addColorStop(1, '#684E35');
  } else {
    baseGrad.addColorStop(0, '#1C1E22');
    baseGrad.addColorStop(0.45, '#333230');
    baseGrad.addColorStop(0.78, '#5E584E');
    baseGrad.addColorStop(1, '#7D7466');
  }
  lmCtx.fillStyle = baseGrad;
  lmCtx.fillRect(0, 0, cw, ch);

  // Subtle Diagonal Window Light Shafts (restrained so wood & paper never wash out)
  if (!isEvening && !isNoir) {
    lmCtx.save();
    lmCtx.globalCompositeOperation = 'screen';
    lmCtx.translate(cw * 0.72, ch * 0.48);
    lmCtx.rotate(-0.32);
    lmCtx.filter = 'blur(30px)';

    const pane1 = lmCtx.createLinearGradient(-220, -240, 260, 240);
    pane1.addColorStop(0, 'rgba(255, 240, 214, 0)');
    pane1.addColorStop(0.32, isGolden ? 'rgba(240, 194, 134, 0.22)' : 'rgba(248, 240, 224, 0.28)');
    pane1.addColorStop(0.64, isGolden ? 'rgba(244, 202, 146, 0.3)' : 'rgba(250, 244, 232, 0.34)');
    pane1.addColorStop(1, 'rgba(255, 240, 214, 0.05)');
    lmCtx.fillStyle = pane1;
    lmCtx.fillRect(-160, -220, 460, 210);
    lmCtx.fillRect(-110, 42, 430, 195);
    lmCtx.restore();
  }

  // Restrained Desk Lamp Pool (only brightens when lampOn is actually enabled!)
  const sunX = toU(2.85);
  const sunY = toV(0.42);
  const sunRad = cw * 0.34;
  const sunBloom = lmCtx.createRadialGradient(sunX, sunY, cw * 0.012, sunX, sunY, sunRad);
  if (isNoir) {
    sunBloom.addColorStop(0, lampOn ? 'rgba(235, 168, 96, 0.42)' : 'rgba(0, 0, 0, 0)');
    sunBloom.addColorStop(0.45, lampOn ? 'rgba(195, 122, 60, 0.16)' : 'rgba(0, 0, 0, 0)');
    sunBloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else if (isEvening) {
    sunBloom.addColorStop(0, lampOn ? 'rgba(245, 184, 112, 0.54)' : 'rgba(160, 115, 70, 0.04)');
    sunBloom.addColorStop(0.45, lampOn ? 'rgba(210, 138, 72, 0.2)' : 'rgba(0, 0, 0, 0)');
    sunBloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else if (isGolden) {
    sunBloom.addColorStop(0, lampOn ? 'rgba(245, 204, 148, 0.42)' : 'rgba(240, 198, 144, 0.22)');
    sunBloom.addColorStop(0.48, 'rgba(220, 174, 118, 0.12)');
    sunBloom.addColorStop(1, 'rgba(220, 174, 118, 0)');
  } else {
    sunBloom.addColorStop(0, lampOn ? 'rgba(248, 238, 218, 0.38)' : 'rgba(246, 236, 218, 0.24)');
    sunBloom.addColorStop(0.46, 'rgba(238, 226, 206, 0.14)');
    sunBloom.addColorStop(1, 'rgba(238, 226, 206, 0)');
  }
  lmCtx.save();
  lmCtx.globalCompositeOperation = 'screen';
  lmCtx.fillStyle = sunBloom;
  lmCtx.fillRect(0, 0, cw, ch);
  lmCtx.restore();

  // Mask out baked sunlight underneath occluders so directional shadows stay dark & crisp even inside the sunbeam!
  for (const occ of occluders) {
    const cx = toU(occ.x);
    const cy = toV(occ.z);
    const rw = occ.w * scaleX;
    const rd = occ.d * scaleZ;
    const elev = occ.elevation ?? 0.1;

    lmCtx.save();
    lmCtx.translate(cx - elev * 88, cy + elev * 22);
    lmCtx.rotate(-(occ.rotY || 0));
    lmCtx.filter = 'blur(13px)';
    lmCtx.fillStyle = 'rgba(0, 0, 0, 0.74)';
    if (occ.shape === 'circle') {
      lmCtx.beginPath();
      lmCtx.ellipse(0, 0, rw * 0.5, rd * 0.5, 0, 0, Math.PI * 2);
      lmCtx.fill();
    } else {
      lmCtx.beginPath();
      lmCtx.roundRect(-rw / 2, -rd / 2, rw, rd, 8);
      lmCtx.fill();
    }
    lmCtx.restore();
  }

  const lightMap = new THREE.CanvasTexture(lmCanvas);
  lightMap.channel = 1;
  lightMap.colorSpace = THREE.SRGBColorSpace;
  lightMap.anisotropy = Math.max(1, anisotropy);
  lightMap.needsUpdate = true;

  return {
    aoMap,
    lightMap,
    dispose() {
      aoMap.dispose();
      lightMap.dispose();
    },
  };
}

// =========================================================================
// 3. MATTE WHITE PAINTED PLASTER WALL («جدار بوهيه بيضا») + ROLLER STIPPLE BUMP
// =========================================================================
export function bakePlasterWallTexture(
  presetOrEvening: StudioLightingPreset | boolean,
  anisotropy: number
): THREE.CanvasTexture {
  const isNoir = presetOrEvening === 'noir';
  const isEvening = presetOrEvening === true || presetOrEvening === 'evening';
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Clean pure architectural matte white painted wall («جدار أبيض ناصع»)
  const wallGrad = ctx.createLinearGradient(0, 0, w, h * 0.85);
  wallGrad.addColorStop(0, '#FFFFFF');
  wallGrad.addColorStop(0.5, '#FDFDFC');
  wallGrad.addColorStop(1, '#F9F9F7');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, h);

  // Ultra-subtle matte white plaster grain so the wall feels tactile yet unmistakably pure white
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  let seed = 41927;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const grainAmp = 2.0;
  for (let i = 0; i < d.length; i += 4) {
    const n = (nextRand() - 0.5) * grainAmp;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(imgData, 0, 0);

  // Soft architectural contact shadow behind wooden wall board & walnut ledge
  ctx.save();
  ctx.filter = 'blur(26px)';
  ctx.fillStyle =
    isNoir || isEvening
      ? 'rgba(140, 138, 134, 0.14)'
      : 'rgba(150, 148, 144, 0.10)';
  ctx.fillRect(w * 0.24, h * 0.4, w * 0.48, h * 0.28);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tileable fine matte paint-roller stipple bump map («ملمس بوية جدار مطفية»)
 * Linear data texture (NoColorSpace) for realistic micro-pebble light scatter.
 */
export function createWhitePaintBumpTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Deterministic two-octave tileable roller-stipple noise
  const hash2 = (x: number, y: number) => {
    const xi = ((x % size) + size) % size;
    const yi = ((y % size) + size) % size;
    let h = (xi * 374761393 + yi * 668265263) ^ 0x5bf03635;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Coarse roller dimples (4px cell) + fine emulsion grain (1px cell)
      const cx = Math.floor(x / 3);
      const cy = Math.floor(y / 3);
      const coarse =
        (hash2(cx, cy) +
          hash2(cx + 1, cy) +
          hash2(cx, cy + 1) +
          hash2(cx + 1, cy + 1)) *
        0.25;
      const fine = hash2(x, y);
      const v = Math.round(128 + (coarse - 0.5) * 72 + (fine - 0.5) * 44);
      const idx = (y * size + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 7);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

// =========================================================================
// 4. BAKED RECESSED CORKBOARD FRAME AO MAP
// =========================================================================
export function bakeCorkboardAOTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  // Inner recessed shadow cast by the dark walnut frame & right-side directional light
  const topShadow = ctx.createLinearGradient(0, 0, 0, 42);
  topShadow.addColorStop(0, 'rgba(58, 38, 22, 0.52)');
  topShadow.addColorStop(1, 'rgba(58, 38, 22, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, w, 42);

  const botShadow = ctx.createLinearGradient(0, h - 38, 0, h);
  botShadow.addColorStop(0, 'rgba(58, 38, 22, 0)');
  botShadow.addColorStop(1, 'rgba(58, 38, 22, 0.45)');
  ctx.fillStyle = botShadow;
  ctx.fillRect(0, h - 38, w, 38);

  const rightShadow = ctx.createLinearGradient(w - 46, 0, w, 0);
  rightShadow.addColorStop(0, 'rgba(58, 38, 22, 0)');
  rightShadow.addColorStop(1, 'rgba(58, 38, 22, 0.52)');
  ctx.fillStyle = rightShadow;
  ctx.fillRect(w - 46, 0, 46, h);

  const leftShadow = ctx.createLinearGradient(0, 0, 26, 0);
  leftShadow.addColorStop(0, 'rgba(58, 38, 22, 0.3)');
  leftShadow.addColorStop(1, 'rgba(58, 38, 22, 0)');
  ctx.fillStyle = leftShadow;
  ctx.fillRect(0, 0, 26, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

// =========================================================================
// 5. MICRO-STRIATED REAL PAPER PAGE-STACK EDGE TEXTURE + NORMAL MAP (100-Sheet Relief!)
// =========================================================================
export function createPageStackEdgeTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm archival cotton-rag ivory base (stays bright and readable even under cover overhang shadow!)
  ctx.fillStyle = '#FBF6EC';
  ctx.fillRect(0, 0, w, h);

  // Crisp layered 100-sheet paper edge striations + authentic Smyth-sewn signature micro-grooves
  let seed = 8821;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let y = 0; y < h; y += 2) {
    const isSigGap = y % 42 === 0;
    const isSubGroup = y % 14 === 0;
    const isLeafLine = y % 4 === 0;
    const shade = isSigGap
      ? 0.34
      : isSubGroup
        ? 0.17
        : isLeafLine
          ? 0.1 + rnd() * 0.05
          : 0.045 + rnd() * 0.045;
    ctx.fillStyle = `rgba(92, 72, 48, ${shade})`;
    ctx.fillRect(0, y, w, isSigGap ? 2 : 1);
    if (!isSigGap) {
      ctx.fillStyle = `rgba(255, 253, 247, ${0.32 + rnd() * 0.24})`;
      ctx.fillRect(0, y + 1, w, 1);
    }
  }

  // Subtle horizontal deckle & paper-fiber tonal modulation so the block feels hand-cut
  for (let i = 0; i < 820; i++) {
    ctx.fillStyle = rnd() > 0.48 ? 'rgba(138, 115, 86, 0.055)' : 'rgba(255, 252, 244, 0.08)';
    ctx.fillRect(rnd() * w, rnd() * h, 14 + rnd() * 48, 1.5);
  }

  // Soft calibrated top & bottom cover overhang AO (keeps paper edge unmistakably ivory!)
  const topAO = ctx.createLinearGradient(0, 0, 0, 34);
  topAO.addColorStop(0, 'rgba(38, 24, 12, 0.28)');
  topAO.addColorStop(0.5, 'rgba(38, 24, 12, 0.08)');
  topAO.addColorStop(1, 'rgba(38, 24, 12, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, w, 34);

  const botAO = ctx.createLinearGradient(0, h - 28, 0, h);
  botAO.addColorStop(0, 'rgba(38, 24, 12, 0)');
  botAO.addColorStop(0.55, 'rgba(38, 24, 12, 0.07)');
  botAO.addColorStop(1, 'rgba(38, 24, 12, 0.22)');
  ctx.fillStyle = botAO;
  ctx.fillRect(0, h - 28, w, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createPageStackEdgeNormalMap(anisotropy: number): THREE.DataTexture {
  const w = 128;
  const h = 256;
  const data = new Uint8Array(w * h * 4);
  let seed = 4129;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const rowSlope = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    const phase = (y % 4) / 4;
    const sigBoost = y % 21 === 0 ? 2.1 : 1.0;
    rowSlope[y] = Math.sin(phase * Math.PI * 2) * 0.62 * sigBoost + (rnd() - 0.5) * 0.16;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (rnd() - 0.5) * 0.09;
      const dy = rowSlope[y];
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const o = (y * w + x) * 4;
      data[o] = Math.round((dx * inv * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}
