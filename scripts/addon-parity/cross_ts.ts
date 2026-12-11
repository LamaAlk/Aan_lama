// step 1: web documents for Python; step 2: read Python's documents back
import fs from 'fs';
import * as E from '../../src/bookDesigner/engine';
import { parseDocument, serialize, toDocument } from '../../src/bookDesigner/materialSchema';
const mode = process.argv[2];
if (mode === 'write') {
  const docs = E.PATTERN_ITEMS.map(([pat], i) => { const d = toDocument({ ...E.applyPattern({ ...E.DEFAULT_PARAMS }, pat), direction: i % 2 ? 'ltr' : 'rtl', cover_round: 10 * i, ring_holes: i % 4, open: .25 }, `bk-${pat}`);
    d.assets.a = { path: 'tex/a.webp', sha256: 'b'.repeat(64), mime: 'image/webp' }; d.materials.custom = { id: 'custom', kind: 'velvet', maps: { albedo: { assetId: 'a', uv: 'physicalTile', tileCm: [3, 3] } }, baseColorSRGB: [.2, .5, .3], roughness: .9, metalness: 0, sheen: .8 }; d.slots.front = 'custom'; return JSON.parse(serialize(d)); });
  fs.writeFileSync('web_docs.json', JSON.stringify(docs));
} else {
  const web = JSON.parse(fs.readFileSync('web_docs.json', 'utf8')), py = JSON.parse(fs.readFileSync('py_docs.json', 'utf8'));
  let fails = 0;
  py.forEach((d: any, i: number) => {
    const r = parseDocument(d), w = web[i]; const probs = [...r.report.invalid, ...r.report.missing];
    const same = JSON.stringify(r.params) === JSON.stringify(w.params) && r.doc!.bookId === w.bookId && JSON.stringify(r.doc!.slots) === JSON.stringify(w.slots) && JSON.stringify(r.doc!.materials.custom) === JSON.stringify(w.materials.custom) && r.doc!.assets.a.sha256 === w.assets.a.sha256 && JSON.stringify(r.doc!.construction) === JSON.stringify(w.construction);
    const ok = same && !probs.length; if (!ok) fails++;
    console.log((ok ? 'PASS ' : 'FAIL ') + `${w.params.pattern}: web → Blender → web keeps params, id, slots, finish, asset hash${probs.length ? ' · ' + probs.join(',') : ''}`);
  });
  process.exit(fails ? 1 : 0);
}
