// raqim-book/2: round trip, /1 migration, validation (engineering addendum §2, §7, §8 tests 4–5)
declare const process: { exit(code: number): never };
import * as E from '../src/bookDesigner/engine';
import { parseDocument, serialize, toDocument } from '../src/bookDesigner/materialSchema';
let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const sha = 'a'.repeat(64);
// 1. every param of every pattern, both directions, survives export → import
let lost: string[] = [];
for (const [pat] of E.PATTERN_ITEMS) for (const direction of ['rtl', 'ltr'] as const) {
  const p: E.BookParams = { ...E.applyPattern({ ...E.DEFAULT_PARAMS }, pat), direction, open: .3, page_pos: .4, ring_holes: 3, cover_round: 37, line_color: [.1, .2, .3] };
  const back = parseDocument(JSON.parse(serialize(toDocument(p, 'book-1'))), E.DEFAULT_PARAMS);
  for (const k of Object.keys(p) as (keyof E.BookParams)[]) if (JSON.stringify(p[k]) !== JSON.stringify(back.params[k])) lost.push(`${pat}/${direction}/${k}`);
  if (back.report.invalid.length || back.report.missing.length) lost.push(`${pat}: ${back.report.invalid.concat(back.report.missing).join(',')}`);
}
ok(!lost.length, `all ${Object.keys(E.DEFAULT_PARAMS).length} params × 7 patterns × 2 directions round-trip${lost.length ? ': ' + lost.slice(0, 4).join(' ') : ''}`);
for (const product of ['NOTES', 'PAPER', 'CAL'] as const) { const p = E.applyProduct({ ...E.DEFAULT_PARAMS }, product); const b = parseDocument(JSON.parse(serialize(toDocument(p, 'x')))); ok(JSON.stringify(b.params) === JSON.stringify(p), `${product} round-trips`); }
// 2. manual material changes, slots and asset hashes survive; the book id stays
{ const p = E.applyPattern({ ...E.DEFAULT_PARAMS }, 'travel'); const d = toDocument(p, 'travel-7');
  d.assets.cow = { path: 'textures/cowhide.webp', sha256: sha, mime: 'image/webp' };
  d.materials['cowhide-1'] = { id: 'cowhide-1', kind: 'hair', maps: { albedo: { assetId: 'cow', uv: 'artwork' }, normal: { assetId: 'cow', uv: 'physicalTile', tileCm: [4, 4] } }, baseColorSRGB: [1, 1, 1], roughness: .88, metalness: 0, sheen: .7, pileMm: 3.5 };
  d.slots.front = 'cowhide-1'; d.slots.back = 'cowhide-1';
  const b = parseDocument(JSON.parse(serialize(d)));
  ok(b.doc?.bookId === 'travel-7' && b.doc.slots.front === 'cowhide-1' && b.doc.slots.lining === d.slots.lining && b.doc.assets.cow?.sha256 === sha && b.doc.materials['cowhide-1'].pileMm === 3.5 && !b.report.invalid.length, 'slots, a custom finish, its maps and the asset hash survive');
  // 3. changing the finish keeps construction and motion; changing the substrate keeps the finishes
  const finishOnly = toDocument(b.params, b.doc!.bookId, { ...b.doc!, slots: { ...b.doc!.slots, front: d.slots.lining } });
  ok(JSON.stringify(finishOnly.construction) === JSON.stringify(b.doc!.construction) && JSON.stringify(finishOnly.motion) === JSON.stringify(b.doc!.motion), 'a finish change leaves construction and motion alone');
  const board = { ...b.doc!, construction: { ...b.doc!.construction, substrate: 'rigid_board' as const } };
  const c = parseDocument(JSON.parse(serialize(board)));
  ok(c.params.cover_type === 'board' && c.doc!.slots.front === 'cowhide-1', 'a substrate change (→ board) keeps the cowhide finish on the front'); }
// 4. rigid board: an infinite bend radius survives JSON
{ const d = toDocument({ ...E.DEFAULT_PARAMS, cover_type: 'board' }, 'b'); const b = parseDocument(JSON.parse(serialize(d))); ok(d.motion.minBendRadiusMm === Infinity && b.doc!.motion.minBendRadiusMm === Infinity, 'rigid board bend radius: Infinity → null → Infinity'); }
// 5. validation: bad values, unsafe paths and missing assets are reported and not applied
{ const d: any = JSON.parse(serialize(toDocument(E.DEFAULT_PARAMS, 'v')));
  d.params.pages = -4; d.params.pattern = 'nope'; d.params.cover_color = [2, 0, 0]; d.params.open = NaN;
  d.assets.evil = { path: '../../etc/passwd', sha256: sha, mime: 'image/png' }; d.assets.abs = { path: 'C:/x.png', sha256: sha, mime: 'image/png' };
  d.materials.m = { kind: 'velvet', maps: { albedo: { assetId: 'ghost', uv: 'artwork' } }, baseColorSRGB: [1, 1, 1], roughness: .9, metalness: 0 };
  d.slots.front = 'm';
  const b = parseDocument(d, E.DEFAULT_PARAMS), inv = b.report.invalid.join(' | ');
  ok(b.params.pages === E.DEFAULT_PARAMS.pages && b.params.pattern === E.DEFAULT_PARAMS.pattern && b.params.cover_color === E.DEFAULT_PARAMS.cover_color, 'invalid params keep their previous values');
  ok(/pages/.test(inv) && /pattern/.test(inv) && /cover_color/.test(inv) && /open/.test(inv) && /assets.evil/.test(inv) && /assets.abs/.test(inv) && /ghost/.test(inv) && /slots.front/.test(inv), 'each problem is reported (range, enum, colour, NaN, ../ path, absolute path, missing asset, dangling slot)'); }
// 6. raqim-book/1 from the add-on: what it carries is applied, the rest is listed as missing
{ const v1 = { format: 'raqim-book/1', product: 'BOOK', pattern: 'file', direction: 'ltr', spine_type: 'sew', cover_type: 'leather', paper: 'A5', inputs: { thick: .12, pages: 40, spinePct: 9, pathRound: 30, coverRound: 15 }, motion: { spine: .3, middle: .6, corner: .9, paper: 'thin' }, colors: { cover: [.2, .3, .4], paper: [1, 1, 1], line: [0, 0, 0] }, writing_lines: { style: 'grid', count: 20, top_cm: 2, bottom_cm: 1, margin_x_cm: 2 } };
  const b = parseDocument(v1);
  ok(b.report.migratedFrom === 'raqim-book/1' && b.params.pattern === 'file' && b.params.direction === 'ltr' && b.params.pages === 40 && b.params.cover_round === 15 && b.params.pdyn === 'thin' && b.params.line_style === 'grid' && b.params.cover_color[2] === .4, '/1 applies its pattern, inputs, motion, colours and lines');
  ok(['ring_holes', 'flap_pct', 'materials', 'motion'].every(k => b.report.missing.includes(k)) && !b.report.missing.includes('line_top'), `/1 lists what it never carried: ${b.report.missing.join(', ')}`); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
