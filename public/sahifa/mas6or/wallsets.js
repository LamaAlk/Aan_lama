/* «مسطور» — ready layouts for notes and photo frames on the board or the wall (Lama's references: pinned
 * polaroids, photos clipped on a string, a monthly grid, scattered sticky notes, a mood board, a timeline).
 * She picks a layout, it is laid out on the zone she chose, and each frame waits for her photo (tap it) and each
 * note for her words. Real sizes (5 units = 1 m): a polaroid 8.8 × 10.7 cm, a sticky note 7.6 cm.
 * Layout coordinates are normalised inside the zone: x 0 (left) → 1 (right), y 0 (bottom) → 1 (top). */
export const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const NOTE_COLORS = ['#f6d860', '#f7a9a8', '#a8d8c8', '#b8c8f0', '#f4c27a', '#d9c2f0', '#c9e39a'];
const PIN_COLORS = ['#c0392b', '#2c6fbb', '#e2a72e', '#2e8b57', '#8e44ad', '#d35400'];
const U = 5;   // units per metre
const cm = v => v * U / 100;

const T = {
  pinned: { name: 'بولارويد مثبّتة', items: (() => { const out = []; [.72, .28].forEach((y, row) => [.2, .5, .8].forEach((x, col) => out.push({ t: 'polaroid', x, y, r: ((row * 3 + col) % 3 - 1) * 3.5 + (col === 1 ? 1.5 : 0), pin: PIN_COLORS[(row * 3 + col) % PIN_COLORS.length] }))); return out; })() },
  string: { name: 'حبل الذكريات', strings: [{ y: .9, sag: .07 }, { y: .44, sag: .07 }],
    items: [...[.16, .38, .62, .84].map((x, i) => ({ t: 'polaroid', x, y: .9, hang: true, r: [-4, 3, -2, 5][i], clip: true })),
            ...[.27, .5, .73].map((x, i) => ({ t: 'polaroid', x, y: .44, hang: true, r: [3, -3, 2][i], clip: true }))] },
  months: { name: 'شبكة الشهور', items: MONTHS.map((m, i) => ({ t: 'frame', x: .14 + (i % 4) * .24, y: .8 - Math.floor(i / 4) * .3, label: m, size: 8 })) },
  stickies: { name: 'ملاحظات متناثرة', items: [[.18, .74, -6], [.42, .8, 4], [.68, .72, -3], [.86, .55, 7], [.28, .38, 5], [.55, .42, -5], [.78, .22, 3]].map(([x, y, r], i) => ({ t: 'note', x, y, r, color: NOTE_COLORS[i % NOTE_COLORS.length], tape: i % 3 === 0, pin: i % 3 ? PIN_COLORS[i % PIN_COLORS.length] : null })) },
  mood: { name: 'لوحة إلهام', items: [
    { t: 'photo', x: .27, y: .55, w: 22, h: 16, r: -2, tape: true },
    { t: 'photo', x: .66, y: .7, w: 14, h: 10, r: 3, tape: true },
    { t: 'polaroid', x: .62, y: .28, r: -4, pin: PIN_COLORS[1] },
    { t: 'note', x: .86, y: .4, r: 5, color: NOTE_COLORS[0], tape: true },
    { t: 'note', x: .14, y: .18, r: -6, color: NOTE_COLORS[2], pin: PIN_COLORS[0] },
    { t: 'photo', x: .4, y: .17, w: 11, h: 8, r: 2, tape: true }] },
  timeline: { name: 'خط زمني', line: { y: .5 }, items: [.12, .31, .5, .69, .88].flatMap((x, i) => [
    { t: 'dot', x, y: .5 },
    i % 2 ? { t: 'note', x, y: .24, r: (i % 3 - 1) * 3, color: NOTE_COLORS[(i + 2) % NOTE_COLORS.length], pin: PIN_COLORS[i % PIN_COLORS.length] }
          : { t: 'polaroid', x, y: .77, r: (i % 3 - 1) * 3, pin: PIN_COLORS[i % PIN_COLORS.length] }]) },
};
export const TEMPLATES = T;
export const TEMPLATE_ORDER = ['pinned', 'string', 'months', 'stickies', 'mood', 'timeline'];

/** the real size (units) of an item */
function sizeOf(it) {
  if (it.t === 'polaroid') return [cm(8.8), cm(10.7)];
  if (it.t === 'note') return [cm(7.6), cm(7.6)];
  if (it.t === 'frame') { const s = cm((it.size || 8) + 1.2); return [s, s + cm(2.2)]; }
  if (it.t === 'photo') return [cm(it.w || 12), cm(it.h || 9)];
  if (it.t === 'dot') return [cm(1.4), cm(1.4)];
  return [cm(5), cm(5)];
}
/** the scale that fits a template in a zone (never larger than real size × 1.6) */
export function fitScale(tpl, zone) {
  let w = 0, h = 0;
  for (const it of tpl.items) { const [a, b] = sizeOf(it), y = it.hang ? it.y - .13 : it.y; w = Math.max(w, a / Math.max(.08, Math.min(it.x, 1 - it.x) * 2)); h = Math.max(h, b / Math.max(.08, Math.min(y, 1 - y) * 2)); }
  return Math.min(1.6, zone.w / w, zone.h / h);
}

// ── an SVG thumbnail of a layout, for the gallery ──────────────────────────
export function thumbSVG(id) {
  const tpl = T[id], W = 160, H = 100, s = fitScale(tpl, { w: 1.6, h: 1 });
  const px = v => v / 1.6 * W;
  let g = `<rect width="${W}" height="${H}" rx="8" fill="#6b4f37"/><rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="6" fill="#b88a5c"/>`;
  for (const st of tpl.strings || []) { const y = (1 - st.y) * H; g += `<path d="M6 ${y} Q ${W / 2} ${y + st.sag * H * 1.4} ${W - 6} ${y}" stroke="#3b2a1d" stroke-width="1.2" fill="none"/>`; }
  if (tpl.line) g += `<line x1="8" x2="${W - 8}" y1="${(1 - tpl.line.y) * H}" y2="${(1 - tpl.line.y) * H}" stroke="#2b1f16" stroke-width="2"/>`;
  for (const it of tpl.items) {
    const [w0, h0] = sizeOf(it), w = px(w0 * s), h = px(h0 * s) , x = it.x * W, y = (1 - it.y) * H + (it.hang ? h / 2 + 2 : 0);
    const tr = `transform="rotate(${-(it.r || 0)} ${x} ${y})"`;
    if (it.t === 'dot') { g += `<circle cx="${x}" cy="${y}" r="3" fill="#2b1f16"/>`; continue; }
    const fill = it.t === 'note' ? it.color : it.t === 'frame' ? '#2a211a' : '#f6f1e7';
    g += `<g ${tr}><rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" fill="${fill}" rx="1" stroke="#0003" stroke-width=".5"/>`;
    if (it.t === 'polaroid') g += `<rect x="${x - w * .42}" y="${y - h * .42}" width="${w * .84}" height="${w * .84}" fill="#8aa1b4"/>`;
    if (it.t === 'frame') g += `<rect x="${x - w * .4}" y="${y - h * .42}" width="${w * .8}" height="${w * .8}" fill="#8aa1b4"/>`;
    if (it.t === 'photo') g += `<rect x="${x - w * .46}" y="${y - h * .44}" width="${w * .92}" height="${h * .88}" fill="#8aa1b4"/>`;
    if (it.pin) g += `<circle cx="${x}" cy="${y - h / 2 + 2.5}" r="2" fill="${it.pin}"/>`;
    if (it.tape) g += `<rect x="${x - w * .22}" y="${y - h / 2 - 2}" width="${w * .44}" height="4" fill="#fff8" />`;
    if (it.clip) g += `<rect x="${x - 1.5}" y="${y - h / 2 - 4}" width="3" height="6" fill="#c89a63"/>`;
    g += '</g>';
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" aria-hidden="true">${g}</svg>`;
}

// ── textures ────────────────────────────────────────────────────────────────
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
/** a waiting frame: soft paper grey with a plus and «صورتك» */
function placeholder(aspect) {
  const W = 512, H = Math.round(512 / aspect), c = canvas(W, H), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#b9c3c9'); gr.addColorStop(1, '#8e9ba4'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#ffffffaa'; g.lineWidth = 10; g.lineCap = 'round'; const m = Math.min(W, H) * .1;
  g.beginPath(); g.moveTo(W / 2 - m, H / 2 - m * .4); g.lineTo(W / 2 + m, H / 2 - m * .4); g.moveTo(W / 2, H / 2 - m * 1.4); g.lineTo(W / 2, H / 2 + m * .6); g.stroke();
  g.fillStyle = '#ffffffdd'; g.font = `600 ${Math.round(Math.min(W, H) * .1)}px "Noto Naskh Arabic", Tahoma, sans-serif`; g.textAlign = 'center'; g.direction = 'rtl'; g.fillText('صورتك', W / 2, H / 2 + m * 1.8);
  return c;
}
/** the photo cropped to cover the frame (no stretching) */
function coverCrop(img, aspect) {
  const W = Math.min(4096, img.width), H = Math.round(W / aspect), c = canvas(W, H), g = c.getContext('2d');
  const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k;
  g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); return c;
}
/** a sticky note with her words, in a handwriting-like Arabic face */
function noteCanvas(color, text) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, S, S);
  const sh = g.createLinearGradient(0, 0, 0, S); sh.addColorStop(0, '#ffffff22'); sh.addColorStop(.85, '#00000000'); sh.addColorStop(1, '#0000001c'); g.fillStyle = sh; g.fillRect(0, 0, S, S);
  if (text) {
    g.fillStyle = '#2b2118'; g.textAlign = 'center'; g.direction = 'rtl'; g.textBaseline = 'middle';
    const words = String(text).split(/\s+/); let size = 64, lines;
    for (; size >= 26; size -= 4) {
      g.font = `${size}px "Aref Ruqaa", "Noto Naskh Arabic", Tahoma, serif`; lines = []; let line = '';
      for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > S * .82 && line) { lines.push(line); line = w; } else line = t; }
      if (line) lines.push(line); if (lines.length * size * 1.25 < S * .8) break;
    }
    lines.forEach((l, i) => g.fillText(l, S / 2, S / 2 + (i - (lines.length - 1) / 2) * size * 1.25));
  }
  return c;
}
/** a frame's month label strip */
function labelCanvas(text) {
  const c = canvas(512, 128), g = c.getContext('2d'); g.fillStyle = '#f3ede2'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#3a2d22'; g.font = '600 70px "Noto Naskh Arabic", Tahoma, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText(text, 256, 66); return c;
}
const loadImage = src => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src; });

/** builds one layout on a zone ({ cx, cy, w, h, z } in world units, facing +z); returns { group, slots } */
export async function buildWallSet(THREE, set, zone, { anisotropy = 8 } = {}) {
  const tpl = T[set.template]; if (!tpl) return null;
  const s = fitScale(tpl, zone), group = new THREE.Group(); group.name = `wallset-${set.id}`;
  const X = x => zone.cx + (x - .5) * zone.w, Y = y => zone.cy + (y - .5) * zone.h;
  const tex = (cv, srgb = true) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; return t; };
  const paper = new THREE.MeshPhysicalMaterial({ color: '#f6f1e7', roughness: .78, sheen: .3, sheenRoughness: .8 });
  const dark = new THREE.MeshStandardMaterial({ color: '#2a211a', roughness: .55, metalness: .05 });
  const tapeMat = new THREE.MeshPhysicalMaterial({ color: '#fbf5e6', roughness: .6, transparent: true, opacity: .62, transmission: 0 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#c89a63', roughness: .7 });
  const cordMat = new THREE.MeshStandardMaterial({ color: '#4a3626', roughness: .9 });
  const metal = new THREE.MeshStandardMaterial({ color: '#cfc6b8', roughness: .3, metalness: .9 });
  const slots = [], depth = .004 * s;
  const z0 = zone.z + .006;
  // strings (a hanging cord with a nail at each end) and the timeline's rule
  for (const st of tpl.strings || []) {
    const a = new THREE.Vector3(X(.03), Y(st.y), z0 + .01), b = new THREE.Vector3(X(.97), Y(st.y), z0 + .01), sag = st.sag * zone.h;
    const pts = []; for (let i = 0; i <= 32; i++) { const t = i / 32; pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t, a.y - sag * 4 * t * (1 - t), a.z + .004 * Math.sin(t * Math.PI))); }
    const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, .0045 * Math.max(1, s), 6), cordMat); cord.castShadow = true; group.add(cord);
    for (const p of [a, b]) { const n = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .03, 10), metal); n.rotation.x = Math.PI / 2; n.position.copy(p); group.add(n); }
    st._curve = (x) => { const t = (X(x) - a.x) / (b.x - a.x); return a.y - sag * 4 * t * (1 - t); };
  }
  if (tpl.line) { const r = new THREE.Mesh(new THREE.BoxGeometry(zone.w * .92, .012 * Math.max(1, s), .006), dark); r.position.set(zone.cx, Y(tpl.line.y), z0 + .003); r.castShadow = true; group.add(r); }

  for (const [i, it] of tpl.items.entries()) {
    const [w0, h0] = sizeOf(it), w = w0 * s, h = h0 * s, node = new THREE.Group();
    let y = Y(it.y);
    if (it.hang) { const st = (tpl.strings || []).find(q => Math.abs(q.y - it.y) < .01); if (st?._curve) y = st._curve(it.x); y -= h / 2 + .012 * s; }
    node.position.set(X(it.x), y, z0 + depth / 2 + i * .0006); node.rotation.z = -(it.r || 0) * Math.PI / 180;
    const data = set.slots?.[i] || {};
    if (it.t === 'dot') { const d = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, .008, 24), dark); d.rotation.x = Math.PI / 2; node.add(d); group.add(node); continue; }
    if (it.t === 'note') {
      const m = new THREE.MeshPhysicalMaterial({ map: tex(noteCanvas(data.color || it.color, data.text || '')), roughness: .82, sheen: .2 });
      const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth * .6), [paper, paper, paper, paper, m, paper]); q.material[0] = q.material[1] = q.material[2] = q.material[3] = q.material[5] = new THREE.MeshStandardMaterial({ color: data.color || it.color, roughness: .85 });
      q.castShadow = q.receiveShadow = true; q.userData.wallSlot = { setId: set.id, index: i, type: 'note' }; node.add(q); slots.push(q);
    } else {
      // the card (white border) or the dark frame, and the photo face on top of it
      const card = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), it.t === 'frame' ? dark : paper); card.castShadow = card.receiveShadow = true; node.add(card);
      const pw = it.t === 'photo' ? w * .92 : it.t === 'frame' ? w * .8 : w * .86, ph = it.t === 'photo' ? h * .88 : pw;
      const py = it.t === 'photo' ? 0 : h / 2 - (w - pw) / 2 - ph / 2;
      const aspect = pw / ph;
      let img = null; if (data.src) img = await loadImage(data.src).catch(() => null);
      const faceMat = new THREE.MeshStandardMaterial({ map: tex(img ? coverCrop(img, aspect) : placeholder(aspect)), roughness: .38 });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), faceMat); face.position.set(0, py, depth / 2 + .0006); face.receiveShadow = true;
      face.userData.wallSlot = { setId: set.id, index: i, type: 'photo' }; card.userData.wallSlot = face.userData.wallSlot; node.add(face); slots.push(face, card);
      if (it.t === 'frame' && it.label) {
        const lab = new THREE.Mesh(new THREE.PlaneGeometry(w * .8, h * .14), new THREE.MeshStandardMaterial({ map: tex(labelCanvas(data.label || it.label)), roughness: .8 }));
        lab.position.set(0, -h / 2 + h * .1, depth / 2 + .0006); node.add(lab);
      }
    }
    if (it.pin) { // a push pin: a coloured head and a short steel needle
      const head = new THREE.Mesh(new THREE.CylinderGeometry(.018 * s, .022 * s, .02 * s, 18), new THREE.MeshPhysicalMaterial({ color: it.pin, roughness: .25, clearcoat: .8 }));
      head.rotation.x = Math.PI / 2; head.position.set(0, h / 2 - .035 * s, depth + .012 * s); head.castShadow = true; node.add(head);
    }
    if (it.tape) { const tp = new THREE.Mesh(new THREE.BoxGeometry(w * .42, .045 * s, .0015), tapeMat); tp.position.set(0, h / 2, depth / 2 + .0012); tp.rotation.z = .06; node.add(tp); }
    if (it.clip) { // a wooden peg on the cord
      const peg = new THREE.Mesh(new THREE.BoxGeometry(.016 * s, .07 * s, .014 * s), woodMat); peg.position.set(0, h / 2 + .012 * s, depth / 2 + .008 * s); peg.castShadow = true; node.add(peg);
      const spring = new THREE.Mesh(new THREE.TorusGeometry(.007 * s, .0018 * s, 6, 14), metal); spring.position.set(0, h / 2 + .02 * s, depth / 2 + .016 * s); node.add(spring);
    }
    group.add(node);
  }
  group.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  return { group, slots };
}
