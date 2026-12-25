import * as THREE from 'three';

const canvasOf = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, x: c.getContext('2d') as CanvasRenderingContext2D };
};
const chance = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** غصين بخمس وعشرين ورقة ذات عروق وظل: صورة لونه، وصورة شكله للشفافية */
export function leafTextures(): { color: THREE.CanvasTexture; shape: THREE.CanvasTexture } {
  const N = 512, rnd = chance(77), col = canvasOf(N, N), cut = canvasOf(N, N);
  col.x.fillStyle = '#4d7f33'; col.x.fillRect(0, 0, N, N);
  cut.x.fillStyle = '#000'; cut.x.fillRect(0, 0, N, N);
  const outline = (x: CanvasRenderingContext2D, l: number, w: number) => {
    x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(w * 0.75, -l * 0.18, w * 0.62, -l * 0.7, 0, -l); x.bezierCurveTo(-w * 0.62, -l * 0.7, -w * 0.75, -l * 0.18, 0, 0); x.closePath();
  };
  const leaf = (px: number, py: number, turn: number, l: number) => {
    const w = l * 0.72, light = rnd();
    [col.x, cut.x].forEach((x) => { x.save(); x.translate(px, py); x.rotate(turn); });
    cut.x.fillStyle = '#fff'; outline(cut.x, l, w); cut.x.fill();
    const x = col.x;
    // ظل خفيف على الورق الذي تحتها
    x.save(); x.translate(2, 4); x.fillStyle = 'rgba(16,34,12,.38)'; outline(x, l, w * 1.06); x.fill(); x.restore();
    const g = x.createLinearGradient(-w / 2, 0, w / 2, 0), h = 88 + light * 14, k = 27 + light * 12;
    g.addColorStop(0, `hsl(${h} 46% ${k + 9}%)`); g.addColorStop(0.47, `hsl(${h} 47% ${k + 3}%)`); g.addColorStop(0.53, `hsl(${h + 4} 48% ${k - 6}%)`); g.addColorStop(1, `hsl(${h + 2} 46% ${k + 1}%)`);
    outline(x, l, w); x.fillStyle = g; x.fill(); x.save(); x.clip();
    x.strokeStyle = 'rgba(214,232,160,.5)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -l); x.stroke();
    x.lineWidth = 0.7; x.strokeStyle = 'rgba(210,230,160,.3)';
    for (let i = 1; i < 7; i++) { const y = -l * (i / 7.4); x.beginPath(); x.moveTo(-w * 0.5, y - l * 0.13); x.quadraticCurveTo(-w * 0.2, y - l * 0.02, 0, y); x.quadraticCurveTo(w * 0.2, y - l * 0.02, w * 0.5, y - l * 0.13); x.stroke(); }
    x.restore();
    [col.x, cut.x].forEach((q) => q.restore());
  };
  // عود رئيسي وأربعة فروع جانبية
  const twig = (x0: number, y0: number, x1: number, y1: number, w: number) => [col.x, cut.x].forEach((x, i) => { x.strokeStyle = i ? '#fff' : '#6d5a35'; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); });
  const arms: Array<[number, number, number, number, number]> = [[0.5, 0.84, 0.17, 0.66, 5], [0.5, 0.76, 0.84, 0.58, 5], [0.5, 0.56, 0.21, 0.32, 5], [0.5, 0.5, 0.78, 0.25, 5]];
  twig(N / 2, N, N / 2, N * 0.22, 7);
  arms.forEach(([a, b, c, d]) => twig(a * N, b * N, c * N, d * N, 4));
  // خمس أوراق على كل فرع جانبي، وخمس على العود الرئيسي: 25
  for (const [a, b, c, d, n] of [...arms, [0.5, 0.62, 0.5, 0.2, 5] as [number, number, number, number, number]]) {
    const along = Math.atan2(c - a, -(d - b));
    for (let i = 0; i < n; i++) {
      const last = i === n - 1, t = last ? 1 : 0.3 + 0.2 * i, side = last ? 0 : (i % 2 ? 1 : -1) * (0.95 + rnd() * 0.25);
      leaf((a + (c - a) * t) * N, (b + (d - b) * t) * N, along + side + (rnd() - 0.5) * 0.2, N * (0.17 + rnd() * 0.03));
    }
  }
  const color = new THREE.CanvasTexture(col.c), shape = new THREE.CanvasTexture(cut.c);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = 4;
  return { color, shape };
}

/** لحاء بشقوق طولية، يتكرر حول الجذع بلا فاصل */
export function barkTexture(): THREE.CanvasTexture {
  const W = 256, H = 512, rnd = chance(31), { c, x } = canvasOf(W, H);
  x.fillStyle = '#c9b9a6'; x.fillRect(0, 0, W, H);
  const stroke = (color: string, count: number, w0: number, w1: number, len: number) => {
    x.strokeStyle = color; x.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const px = rnd() * W, py = rnd() * H, l = len * (0.4 + rnd()), a = (rnd() - 0.5) * 26, b = (rnd() - 0.5) * 26;
      x.lineWidth = w0 + rnd() * (w1 - w0);
      for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.bezierCurveTo(px + a + ox, py + l * 0.33 + oy, px + b + ox, py + l * 0.66 + oy, px + (a + b) / 3 + ox, py + l + oy); x.stroke(); }
    }
  };
  stroke('rgba(235,222,204,.4)', 70, 4, 11, 150);
  stroke('rgba(120,96,74,.35)', 90, 3, 9, 130);
  stroke('rgba(58,42,30,.62)', 80, 1.5, 5, 140);
  stroke('rgba(32,22,16,.6)', 46, 1, 2.6, 90);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** عشب قصير من أعلى، وقناع دائري تذوب به أطراف الأرض */
export function groundTextures(): { color: THREE.CanvasTexture; shape: THREE.CanvasTexture } {
  const N = 1024, rnd = chance(53), col = canvasOf(N, N), cut = canvasOf(256, 256);
  col.x.fillStyle = '#8ba653'; col.x.fillRect(0, 0, N, N);
  for (let i = 0; i < 90; i++) {
    const px = rnd() * N, py = rnd() * N, rr = 40 + rnd() * 120, g = col.x.createRadialGradient(px, py, 0, px, py, rr);
    g.addColorStop(0, i % 3 ? 'rgba(108,140,58,.28)' : 'rgba(176,190,104,.26)'); g.addColorStop(1, 'rgba(120,150,70,0)');
    col.x.fillStyle = g; col.x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
  }
  for (let i = 0; i < 9000; i++) {
    const px = rnd() * N, py = rnd() * N, a = rnd() * 6.3, l = 4 + rnd() * 9;
    col.x.strokeStyle = ['rgba(86,118,42,.5)', 'rgba(170,192,98,.45)', 'rgba(116,148,60,.5)'][i % 3];
    col.x.lineWidth = 1 + rnd(); col.x.beginPath(); col.x.moveTo(px, py); col.x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); col.x.stroke();
  }
  const fade = cut.x.createRadialGradient(128, 128, 0, 128, 128, 127);
  fade.addColorStop(0, '#fff'); fade.addColorStop(0.38, '#e6e6e6'); fade.addColorStop(0.7, '#6a6a6a'); fade.addColorStop(1, '#000');
  cut.x.fillStyle = fade; cut.x.fillRect(0, 0, 256, 256);
  const color = new THREE.CanvasTexture(col.c), shape = new THREE.CanvasTexture(cut.c);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = 8;
  return { color, shape };
}
