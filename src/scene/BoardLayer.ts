import * as THREE from 'three';
import { stickyNote } from './StickyNotes';

/** What the 3D board shows: two pages (personal on cork, practical on light paper), each with its own
 *  notes, free text, pictures and one vector layout layer. Kept in this browser. */
export type BoardLayout = 'dots' | 'grid' | 'mind' | 'wheel' | 'polar' | 'group';
export type BoardTone = 'beige' | 'grey';
type BoardItem =
  | { kind: 'note'; text: string; color: string; x: number; y: number; turn: number }
  | { kind: 'text'; text: string; x: number; y: number; turn: number }
  | { kind: 'image'; url: string; aspect: number; x: number; y: number; turn: number };
type BoardDraft = BoardItem extends infer T ? T extends BoardItem ? Omit<T, 'x' | 'y' | 'turn'> : never : never;
type BoardPage = { layout: BoardLayout | null; items: BoardItem[] };
export type BoardState = { page: 1 | 2; tone: BoardTone; pages: Record<1 | 2, BoardPage> };

const storageKey = 'raqim.board3d.v1';
export const noteColors = ['#f6d860', '#f5a3b5', '#9fd6c2', '#a9c8f0', '#f7b97a'];
const tones: Record<BoardTone, string> = { beige: '#efe7da', grey: '#dcdcd8' };

function defaultState(): BoardState {
  return {
    page: 1, tone: 'beige',
    pages: {
      1: { layout: null, items: [
        { kind: 'note', text: 'خطة الأسبوع', color: '#f6d860', x: -.3, y: .55, turn: -.05 },
        { kind: 'note', text: 'أفكار', color: '#f5a3b5', x: -.18, y: .62, turn: .06 },
        { kind: 'note', text: 'مواعيد', color: '#9fd6c2', x: .28, y: .5, turn: .03 },
      ] },
      2: { layout: 'grid', items: [] },
    },
  };
}

export function readBoardState(): BoardState {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (saved?.pages?.[1] && saved?.pages?.[2]) return saved;
  } catch {}
  return defaultState();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

type TextStyle = Pick<import('../types').CalendarStylePreferences,'contentFontCss'|'contentFontSizePx'|'contentLineHeightPx'|'contentTextOffsetPx'>;
function textCanvas(text: string, width: number, height: number, background: string | null, size: number, typography: TextStyle = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  if (background) {
    ctx.fillStyle = background; ctx.fillRect(0, 0, width, height);
    // The glued strip at the top is a touch darker, like real note paper.
    const glue = ctx.createLinearGradient(0, 0, 0, height * .22);
    glue.addColorStop(0, 'rgba(0,0,0,.08)'); glue.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glue; ctx.fillRect(0, 0, width, height * .22);
  }
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#2b2118';
  const scale=size/15;
  const lineHeight=(typography.contentLineHeightPx??28)*scale;
  const target=Math.min(typography.contentFontSizePx??15,typography.contentLineHeightPx??28)*scale;
  const family=typography.contentFontCss || '"Noto Naskh Arabic", "Segoe UI", Tahoma, sans-serif';
  ctx.textBaseline='alphabetic';
  ctx.font='100px '+family;
  const sample=ctx.measureText('أبجد هَوِيّ حُروف 0123456789');
  const glyphHeight=sample.actualBoundingBoxAscent+sample.actualBoundingBoxDescent;
  ctx.font=`${glyphHeight>0?target*100/glyphHeight:target}px ${family}`;
  const lines=wrap(ctx,text,width*.84);
  const offset=(typography.contentTextOffsetPx??0)*scale;
  lines.forEach((line,i)=>{
    const m=ctx.measureText(line);
    const center=height/2+(i-(lines.length-1)/2)*lineHeight;
    ctx.save();
    ctx.beginPath();ctx.rect(0,center-lineHeight/2,width,lineHeight);ctx.clip();
    ctx.fillText(line,width/2,center+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2-offset);
    ctx.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function layoutTexture(kind: BoardLayout, aspect: number, light: boolean) {
  const width = 2048, height = Math.round(width / aspect);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const ink = light ? 'rgba(255,246,228,' : 'rgba(55,45,36,';
  const cx = width / 2, cy = height / 2, r = height * .44;
  ctx.lineCap = 'round';
  if (kind === 'dots' || kind === 'grid') {
    const step = 64;
    for (let x = step; x < width; x += step) for (let y = step; y < height; y += step) {
      const major = (Math.round(x / step) % 5 === 0) && (Math.round(y / step) % 5 === 0);
      if (kind === 'dots') { ctx.fillStyle = `${ink}${major ? 1 : .8})`; ctx.beginPath(); ctx.arc(x, y, major ? 8 : 5, 0, Math.PI * 2); ctx.fill(); }
    }
    if (kind === 'grid') {
      for (let x = step, i = 1; x < width; x += step, i++) { ctx.strokeStyle = `${ink}${i % 5 ? .4 : .75})`; ctx.lineWidth = i % 5 ? 2.5 : 5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
      for (let y = step, i = 1; y < height; y += step, i++) { ctx.strokeStyle = `${ink}${i % 5 ? .4 : .75})`; ctx.lineWidth = i % 5 ? 2.5 : 5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
    }
  } else if (kind === 'mind') {
    ctx.strokeStyle = `${ink}.85)`; ctx.lineWidth = 6;
    const small = r * .3, ring = r * .66;
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + Math.PI / 6, x = cx + Math.cos(a) * ring * 1.35, y = cy + Math.sin(a) * ring;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * small, cy + Math.sin(a) * small); ctx.lineTo(x - Math.cos(a) * small, y - Math.sin(a) * small); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, small, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(cx, cy, small, 0, Math.PI * 2); ctx.stroke();
  } else if (kind === 'wheel') {
    ctx.strokeStyle = `${ink}.9)`; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r * .3, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * .3, cy + Math.sin(a) * r * .3); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke(); }
  } else if (kind === 'polar') {
    ctx.strokeStyle = `${ink}.55)`; ctx.lineWidth = 2;
    for (let i = 1; i <= 8; i++) { ctx.beginPath(); ctx.arc(cx, cy, r * i / 8, 0, Math.PI * 2); ctx.stroke(); }
    for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r / 8, cy + Math.sin(a) * r / 8); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.stroke(); }
  } else {
    // Group space: coloured lanes with a header each, for a shared session.
    const lanes = [['#e2574c', 'المشكلة'], ['#f2994a', 'المبادئ'], ['#d4a72c', 'الجمهور'], ['#3fae8c', 'الاحتياج'], ['#3d8f95', 'الميزات'], ['#5b6b86', 'القيمة'], ['#8a4fa0', 'صوت العميل']] as const;
    const gap = 22, top = 60, laneWidth = (width - gap * (lanes.length + 1)) / lanes.length;
    lanes.forEach(([color, label], i) => {
      const x = width - gap - (i + 1) * laneWidth - i * gap;
      ctx.fillStyle = color + '55'; ctx.fillRect(x, top, laneWidth, height - top - 50);
      ctx.fillStyle = color + 'dd'; ctx.fillRect(x, top, laneWidth, 120);
      ctx.fillStyle = '#fff'; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 54px "Noto Naskh Arabic", "Segoe UI", Tahoma, sans-serif';
      ctx.fillText(label, x + laneWidth / 2, top + 60);
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export class BoardLayer {
  readonly group = new THREE.Group();
  state = readBoardState();
  private paper: THREE.MeshPhysicalMaterial;
  private corkMaterial: THREE.Material | THREE.Material[];
  onChange?: (state: BoardState) => void;

  constructor(private readonly panel: THREE.Mesh, private readonly width: number, private readonly height: number, front: number) {
    this.corkMaterial = panel.material;
    this.paper = new THREE.MeshPhysicalMaterial({ color: tones[this.state.tone], roughness: 1, specularIntensity: .15 });
    this.group.position.z = front;
    this.render();
  }

  private save() {
    try { localStorage.setItem(storageKey, JSON.stringify(this.state)); return true; }
    catch { return false; }
    finally { this.onChange?.(this.state); }
  }

  private get current() { return this.state.pages[this.state.page]; }

  private clear() {
    for (const child of [...this.group.children]) {
      child.removeFromParent();
      child.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const material = object.material as THREE.MeshStandardMaterial;
        material.map?.dispose(); material.dispose();
      });
    }
  }

  private typography: TextStyle = {};
  setTypography(value: TextStyle = {}) { this.typography=value; this.render(); }

  private render() {
    this.clear();
    const page = this.current, onCork = this.state.page === 1;
    this.paper.color.set(tones[this.state.tone]);
    this.panel.material = onCork ? this.corkMaterial : this.paper;
    const half = { x: this.width / 2, y: this.height / 2 };
    if (page.layout) {
      const layer = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshStandardMaterial({
        map: layoutTexture(page.layout, this.width / this.height, onCork), transparent: true, roughness: .7, depthWrite: false,
      }));
      layer.position.z = .001;
      layer.receiveShadow = true;
      this.group.add(layer);
    }
    page.items.forEach((item, i) => {
      let object: THREE.Mesh;
      if (item.kind === 'note') {
        object = stickyNote(item.color, .46, .05, i + 1);
        if (item.text) {
          const material = object.material as THREE.MeshPhysicalMaterial;
          material.map = textCanvas(item.text, 512, 512, item.color, 82, this.typography);
          material.color.set('#ffffff');
        }
      } else if (item.kind === 'text') {
        object = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .4), new THREE.MeshStandardMaterial({
          map: textCanvas(item.text, 1200, 400, null, 120, this.typography), transparent: true, roughness: .6, depthWrite: false,
        }));
        if (onCork) (object.material as THREE.MeshStandardMaterial).color.set('#fff8ec');
      } else {
        const h = .62, w = h * item.aspect;
        object = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ roughness: .55 }));
        new THREE.TextureLoader().loadAsync(item.url).then(map => {
          map.colorSpace = THREE.SRGBColorSpace;
          const material = object.material as THREE.MeshStandardMaterial;
          material.map = map; material.needsUpdate = true;
        }).catch(() => {});
        object.castShadow = true;
      }
      object.position.set(item.x * half.x, item.y * half.y, .004 + i * .0015);
      object.rotation.z = item.turn;
      this.group.add(object);
    });
  }

  /** A free spot, in -1…1 board coordinates, away from what is already pinned. */
  private spot() {
    const taken = this.current.items.map(item => [item.x, item.y]);
    for (let row = 0; row < 4; row++) for (let column = 0; column < 7; column++) {
      const x = .78 - column * .26, y = .62 - row * .4;
      if (taken.every(([tx, ty]) => Math.abs(tx - x) > .18 || Math.abs(ty - y) > .28)) return { x, y };
    }
    return { x: (Math.random() - .5) * 1.4, y: (Math.random() - .5) * 1.2 };
  }

  private add(item: BoardDraft) {
    const turn = (Math.random() - .5) * .14;
    this.current.items.push({ ...item, ...this.spot(), turn } as BoardItem);
    const saved = this.save();
    this.render();
    return saved;
  }

  setPage(page: 1 | 2) { this.state.page = page; this.save(); this.render(); }
  setTone(tone: BoardTone) { this.state.tone = tone; this.save(); this.render(); }
  setLayout(layout: BoardLayout | null) { this.current.layout = layout; this.save(); this.render(); }
  addNote(text: string, color: string) { return this.add({ kind: 'note', text, color }); }
  addText(text: string) { return this.add({ kind: 'text', text }); }
  undo() { this.current.items.pop(); this.save(); this.render(); }

  async addImage(file: File) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', .86);
    return this.add({ kind: 'image', url, aspect: canvas.width / canvas.height });
  }

  dispose() { this.clear(); this.paper.dispose(); this.panel.material = this.corkMaterial; }
}
