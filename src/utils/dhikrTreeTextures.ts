import * as THREE from 'three';

const canvasOf = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, x: c.getContext('2d') as CanvasRenderingContext2D };
};
const chance = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** غصين بأحد عشر ورقة ذات عروق وظل: صورة لونه، وصورة شكله للشفافية */
export function leafTextures(): { color: THREE.CanvasTexture; shape: THREE.CanvasTexture } {
  const N = 512, rnd = chance(77), col = canvasOf(N, N), cut = canvasOf(N, N);
  col.x.fillStyle = '#4d7f33'; col.x.fillRect(0, 0, N, N);
  cut.x.fillStyle = '#000'; cut.x.fillRect(0, 0, N, N);
  const outline = (x: CanvasRenderingContext2D, l: number, w: number) => {
    x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(w * 0.75, -l * 0.18, w * 0.62, -l * 0.7, 0, -l); x.bezierCurveTo(-w * 0.62, -l * 0.7, -w * 0.75, -l * 0.18, 0, 0); x.closePath();
  };
  const leaf = (px: number, py: number, turn: number, l: number) => {
    const w = l * 0.56, light = rnd();
    [col.x, cut.x].forEach((x) => { x.save(); x.translate(px, py); x.rotate(turn); });
    cut.x.fillStyle = '#fff'; outline(cut.x, l, w); cut.x.fill();
    const x = col.x;
    // ظل خفيف على الورق الذي تحتها
    x.save(); x.translate(3, 7); x.fillStyle = 'rgba(16,34,12,.38)'; outline(x, l, w * 1.06); x.fill(); x.restore();
    const g = x.createLinearGradient(-w / 2, 0, w / 2, 0), h = 88 + light * 14, k = 27 + light * 12;
    g.addColorStop(0, `hsl(${h} 46% ${k + 9}%)`); g.addColorStop(0.47, `hsl(${h} 47% ${k + 3}%)`); g.addColorStop(0.53, `hsl(${h + 4} 48% ${k - 6}%)`); g.addColorStop(1, `hsl(${h + 2} 46% ${k + 1}%)`);
    outline(x, l, w); x.fillStyle = g; x.fill(); x.save(); x.clip();
    x.strokeStyle = 'rgba(214,232,160,.5)'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -l); x.stroke();
    x.lineWidth = 1.1; x.strokeStyle = 'rgba(210,230,160,.3)';
    for (let i = 1; i < 7; i++) { const y = -l * (i / 7.4); x.beginPath(); x.moveTo(-w * 0.5, y - l * 0.13); x.quadraticCurveTo(-w * 0.2, y - l * 0.02, 0, y); x.quadraticCurveTo(w * 0.2, y - l * 0.02, w * 0.5, y - l * 0.13); x.stroke(); }
    x.restore();
    [col.x, cut.x].forEach((q) => q.restore());
  };
  [col.x, cut.x].forEach((x, i) => { x.strokeStyle = i ? '#fff' : '#6d5a35'; x.lineWidth = 7; x.beginPath(); x.moveTo(N / 2, N); x.quadraticCurveTo(N * 0.53, N * 0.6, N / 2, N * 0.34); x.stroke(); });
  for (let i = 0; i < 5; i++) {
    const y = N * (0.9 - i * 0.125), size = N * (0.36 - i * 0.012);
    leaf(N / 2, y, 1.12 - i * 0.07 + (rnd() - 0.5) * 0.25, size);
    leaf(N / 2, y - N * 0.05, -1.12 + i * 0.07 + (rnd() - 0.5) * 0.25, size);
  }
  leaf(N / 2, N * 0.37, (rnd() - 0.5) * 0.2, N * 0.35);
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
