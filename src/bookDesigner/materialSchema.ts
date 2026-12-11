/* raqim-book/2 — one versioned document for a designed book, shared by the web designer, the Blender add-on
 * and Sahifa. Appearance (materials, slots) is kept apart from construction (substrate, layers) and motion
 * (the RGB stiffness map + hinge frame): a velvet finish on a rigid board stays rigid.
 *
 * Every field of BookParams is kept, so export → import loses nothing. A raqim-book/1 file is migrated with the
 * current defaults, and every field it did not carry is reported instead of being invented. */
import {
  COVER, DEFAULT_PARAMS, PAPER, PRESETS, calc, profile, linesSpec, type BookParams, type Pattern, type Product,
} from './engine';

export type Slot = 'front' | 'back' | 'spine' | 'flap' | 'lining' | 'rim' | 'paperFace' | 'paperEdge' | 'stitch' | 'elastic' | 'zipTape' | 'hardware';
export type Finish = 'paper' | 'cardboard' | 'leather' | 'pu' | 'crocodile' | 'velvet' | 'cutpile' | 'tufted' | 'fluffy' | 'hair' | 'woven' | 'gold_foil' | 'metal';
export type Substrate = 'rigid_board' | 'flexible_leather' | 'flexible_pu' | 'cloth' | 'paper';
export type MapKind = 'albedo' | 'normal' | 'height' | 'roughness' | 'ao' | 'metalness' | 'sheenColor' | 'sheenRoughness' | 'clearcoat'
  | 'clearcoatRoughness' | 'clearcoatNormal' | 'anisotropy' | 'fiberDirection' | 'density' | 'thickness' | 'stiffness';
export interface MapRef { assetId: string; uv: 'artwork' | 'physicalTile' | 'motion'; tileCm?: [number, number]; offset?: [number, number]; rotationRad?: number; channel?: 'r' | 'g' | 'b' | 'rgb' }
export interface FinishSpec {
  id: string; kind: Finish; maps: Partial<Record<MapKind, MapRef>>;
  baseColorSRGB: [number, number, number]; roughness: number; metalness: number; ior?: number;
  specularIntensity?: number; normalStrength?: number; clearcoat?: number; clearcoatRoughness?: number;
  sheen?: number; sheenColorSRGB?: [number, number, number]; sheenRoughness?: number; anisotropy?: number; reliefMm?: number; pileMm?: number;
}
export interface Construction { substrate: Substrate; structuralThicknessMm: number; finishThicknessMm: number; liningThicknessMm: number; densityKgM3?: number; youngModulusPa?: number; poissonRatio?: number }
export interface MotionSpec {
  stiffnessMap?: MapRef; stiffnessEncoding: 'RGB_BLUE_STIFF_RED_MEDIUM_GREEN_FLEX'; stiffnessSpace: 'hingeLocal';
  mapLayout: 'hinge-left' | 'hinge-right'; minBendRadiusMm: number; dampingRatio: number;
}
export interface BookDocument {
  format: 'raqim-book/2'; bookId: string; units: 'cm';
  params: BookParams; slots: Partial<Record<Slot, string>>; materials: Record<string, FinishSpec>;
  construction: Construction; motion: MotionSpec; assets: Record<string, { path: string; sha256: string; mime: string }>;
  /** read-only, for consumers (Sahifa, the writing app): recomputed on every export, ignored on import */
  derived?: { profile_cm?: [number, number][]; derived_cm?: Record<string, number>; writing_lines?: unknown };
}

export const SLOTS: Slot[] = ['front', 'back', 'spine', 'flap', 'lining', 'rim', 'paperFace', 'paperEdge', 'stitch', 'elastic', 'zipTape', 'hardware'];
export const FINISHES: Finish[] = ['paper', 'cardboard', 'leather', 'pu', 'crocodile', 'velvet', 'cutpile', 'tufted', 'fluffy', 'hair', 'woven', 'gold_foil', 'metal'];
export const SUBSTRATES: Substrate[] = ['rigid_board', 'flexible_leather', 'flexible_pu', 'cloth', 'paper'];
const MAP_KINDS: MapKind[] = ['albedo', 'normal', 'height', 'roughness', 'ao', 'metalness', 'sheenColor', 'sheenRoughness', 'clearcoat', 'clearcoatRoughness', 'clearcoatNormal', 'anisotropy', 'fiberDirection', 'density', 'thickness', 'stiffness'];

/** the generator's «نوع الغلاف» is the construction (the board or skin under any finish) */
export const SUBSTRATE_OF: Record<string, Substrate> = { board: 'rigid_board', leather: 'flexible_leather', pu: 'flexible_pu', cloth: 'cloth', paper: 'paper' };
const COVER_OF: Record<Substrate, string> = { rigid_board: 'board', flexible_leather: 'leather', flexible_pu: 'pu', cloth: 'cloth', paper: 'paper' };
/** the finish a substrate shows when nothing else was chosen (appearance only; never used for motion) */
const DEFAULT_FINISH: Record<Substrate, Finish> = { rigid_board: 'cardboard', flexible_leather: 'leather', flexible_pu: 'pu', cloth: 'woven', paper: 'paper' };

/* ── the enumerated BookParams fields, for validation ── */
const ENUMS: Partial<Record<keyof BookParams, readonly string[]>> = {
  product: ['BOOK', 'NOTES', 'PAPER', 'CAL'], pattern: Object.keys(PRESETS), paper: Object.keys(PAPER), direction: ['rtl', 'ltr'],
  spine_type: ['sew', 'zip'], dome: ['none', 'top'], zip_metal: ['gold', 'silver', 'black'],
  flap_kind: ['none', 'inside', 'outside-full', 'outside-angled', 'outside-tab'], closure: ['none', 'elastic'],
  cover_type: Object.keys(COVER), thick: ['0.035', '0.12', '0.2', '0.3', '0.4', '0.6'], paper_type: ['thin', 'thick', 'xthick'],
  binding: ['glue', 'spiral', 'none'], pdyn: ['thin', 'thick', 'xthick', 'card', 'ring'], line_style: ['blank', 'lined', 'grid', 'dots', 'cornell'],
};
const RANGES: Partial<Record<keyof BookParams, [number, number]>> = {   // the same limits as the page and the add-on
  spine_pct: [1, 80], ring_holes: [0, 9], path_round: [0, 100], cover_round: [0, 100], dome_d: [.1, 3], zip_margin: [.3, 5],
  flap_pct: [0, 80], tab_pct: [5, 100], panel3_pct: [0, 100], pages: [1, 400], f_spine: [0, 1], f_mid: [0, 1], f_corner: [0, 1],
  open: [0, 1], flap_open: [0, 1], zip_open: [0, 1], page_pos: [0, 1], line_count: [1, 80], line_top: [0, 10], line_bottom: [0, 10], line_margin: [0, 8],
};
const COLORS: (keyof BookParams)[] = ['line_color', 'paper_color', 'cover_color'];

export type Report = { migratedFrom?: string; missing: string[]; invalid: string[]; ignored: string[] };
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const rgb3 = (v: unknown): v is [number, number, number] => Array.isArray(v) && v.length === 3 && v.every(x => finite(x) && x >= 0 && x <= 1);

/** read params field by field: a valid value is kept, an invalid one is reported and the base value stays */
function readParams(src: Record<string, unknown>, base: BookParams, report: Report, prefix = 'params.'): BookParams {
  const out: BookParams = { ...base };
  for (const key of Object.keys(DEFAULT_PARAMS) as (keyof BookParams)[]) {
    if (!(key in src)) { report.missing.push(prefix + key); continue; }
    const v = src[key];
    const bad = () => report.invalid.push(`${prefix}${key} = ${JSON.stringify(v)}`);
    if (ENUMS[key]) {
      const val = key === 'thick' && finite(v) ? String(v) : v;
      if (typeof val === 'string' && ENUMS[key]!.includes(val)) (out as any)[key] = val; else bad();
    } else if (COLORS.includes(key)) { if (rgb3(v)) (out as any)[key] = [...v]; else bad(); }
    else if (RANGES[key]) { const [lo, hi] = RANGES[key]!; if (finite(v) && v >= lo && v <= hi) (out as any)[key] = v; else bad(); }
    else if (typeof v === typeof (DEFAULT_PARAMS as any)[key]) (out as any)[key] = v; else bad();
  }
  for (const k of Object.keys(src)) if (!(k in DEFAULT_PARAMS)) report.ignored.push(prefix + k);
  return out;
}

/** the document for the current design: everything needed to rebuild it, plus read-only derived data */
export function toDocument(p: BookParams, bookId: string, prev?: Partial<BookDocument>): BookDocument {
  const substrate = SUBSTRATE_OF[p.cover_type] ?? 'flexible_pu';
  const t = parseFloat(p.thick) * 10;  // cm → mm
  const coverId = `cover-${DEFAULT_FINISH[substrate]}`, paperId = 'paper-default';
  const materials: Record<string, FinishSpec> = {
    [coverId]: { id: coverId, kind: DEFAULT_FINISH[substrate], maps: {}, baseColorSRGB: [...p.cover_color], roughness: substrate === 'rigid_board' ? .86 : .62, metalness: 0 },
    [paperId]: { id: paperId, kind: 'paper', maps: {}, baseColorSRGB: [...p.paper_color], roughness: .9, metalness: 0, ior: 1.46 },
    'zip-metal': { id: 'zip-metal', kind: 'metal', maps: {}, baseColorSRGB: { gold: [.83, .6, .2], silver: [.8, .8, .82], black: [.03, .03, .03] }[p.zip_metal] as [number, number, number], roughness: .3, metalness: .9 },
    ...(prev?.materials ?? {}),
  };
  const slots: Partial<Record<Slot, string>> = {
    front: coverId, back: coverId, spine: coverId, flap: coverId, lining: coverId, rim: coverId,
    paperFace: paperId, paperEdge: paperId, hardware: 'zip-metal', zipTape: 'zip-metal', elastic: coverId,
    ...(prev?.slots ?? {}),
  };
  const doc: BookDocument = {
    format: 'raqim-book/2', bookId, units: 'cm', params: { ...p }, slots, materials,
    construction: prev?.construction ?? { substrate, structuralThicknessMm: +t.toFixed(3), finishThicknessMm: 0, liningThicknessMm: 0 },
    motion: prev?.motion ?? { stiffnessEncoding: 'RGB_BLUE_STIFF_RED_MEDIUM_GREEN_FLEX', stiffnessSpace: 'hingeLocal', mapLayout: p.direction === 'rtl' ? 'hinge-right' : 'hinge-left', minBendRadiusMm: substrate === 'rigid_board' ? Infinity : 2, dampingRatio: .35 },
    assets: prev?.assets ?? {},
  };
  if (p.product === 'BOOK') {
    const G = calc(p), [P] = profile(G), derived: Record<string, number> = {};
    for (const [k, v] of Object.entries(G)) if (typeof v === 'number') derived[k] = +v.toFixed(3);
    doc.derived = { profile_cm: P.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]), derived_cm: derived, writing_lines: linesSpec(p) };
  } else doc.derived = { writing_lines: linesSpec(p) };
  return doc;
}

/** JSON can't hold Infinity: a rigid board's bend radius is written as null and read back as Infinity */
export const serialize = (d: BookDocument) => JSON.stringify(d, (_, v) => (v === Infinity ? null : v), 1);

/** read a raqim-book/1 or /2 document. Never throws: what could not be read is in the report. */
export function parseDocument(raw: unknown, base: BookParams = DEFAULT_PARAMS): { params: BookParams; doc?: BookDocument; report: Report } {
  const report: Report = { missing: [], invalid: [], ignored: [] };
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  if (d.format === 'raqim-book/2') return readV2(d, base, report);
  if (d.format === 'raqim-book/1' || d.inputs || d.pattern) return { params: migrateV1(d, base, report), report };
  report.invalid.push('format: not a raqim-book document'); return { params: base, report };
}

function readV2(d: Record<string, any>, base: BookParams, report: Report) {
  const params = readParams(d.params ?? {}, base, report);
  const assets: BookDocument['assets'] = {};
  for (const [id, a] of Object.entries<any>(d.assets ?? {})) {
    if (typeof a?.path !== 'string' || /(^|[\\/])\.\.([\\/]|$)|^[\\/]|^[a-z]:/i.test(a.path) || !/^[0-9a-f]{64}$/i.test(a?.sha256 ?? '') || typeof a?.mime !== 'string' || !/^image\//.test(a.mime)) report.invalid.push(`assets.${id}`);
    else assets[id] = { path: a.path, sha256: a.sha256.toLowerCase(), mime: a.mime };
  }
  const materials: Record<string, FinishSpec> = {};
  for (const [id, m] of Object.entries<any>(d.materials ?? {})) {
    const errs: string[] = [];
    if (!FINISHES.includes(m?.kind)) errs.push('kind');
    if (!rgb3(m?.baseColorSRGB)) errs.push('baseColorSRGB');
    for (const k of ['roughness', 'metalness']) if (!finite(m?.[k]) || m[k] < 0 || m[k] > 1) errs.push(k);
    for (const [kind, ref] of Object.entries<any>(m?.maps ?? {})) {
      if (!MAP_KINDS.includes(kind as MapKind)) errs.push(`maps.${kind}`);
      else if (!assets[ref?.assetId]) errs.push(`maps.${kind}: missing asset ${ref?.assetId}`);
      else if (ref.uv === 'physicalTile' && !(Array.isArray(ref.tileCm) && ref.tileCm.every((x: unknown) => finite(x) && (x as number) > 0))) errs.push(`maps.${kind}.tileCm`);
    }
    if (errs.length) report.invalid.push(`materials.${id}: ${errs.join(', ')}`); else materials[id] = { ...m, id };
  }
  const slots: Partial<Record<Slot, string>> = {};
  for (const [s, id] of Object.entries<any>(d.slots ?? {})) {
    if (!SLOTS.includes(s as Slot)) report.ignored.push(`slots.${s}`);
    else if (!materials[id]) report.invalid.push(`slots.${s} → unknown material ${id}`);
    else slots[s as Slot] = id;
  }
  const c = d.construction ?? {};
  let construction: Construction | undefined;
  if (!SUBSTRATES.includes(c.substrate) || ![c.structuralThicknessMm, c.finishThicknessMm, c.liningThicknessMm].every(x => finite(x) && x >= 0)) report.invalid.push('construction');
  else construction = { ...c };
  // substrate and «نوع الغلاف» are the same thing; the document's construction wins
  if (construction) params.cover_type = COVER_OF[construction.substrate];
  const m = d.motion ?? {};
  let motion: MotionSpec | undefined;
  if (m.stiffnessEncoding !== 'RGB_BLUE_STIFF_RED_MEDIUM_GREEN_FLEX' || !['hinge-left', 'hinge-right'].includes(m.mapLayout) || !(finite(m.dampingRatio) && m.dampingRatio >= 0) || !(m.minBendRadiusMm === null || (finite(m.minBendRadiusMm) && m.minBendRadiusMm >= 0))) report.invalid.push('motion');
  else {
    motion = { ...m, stiffnessSpace: 'hingeLocal', minBendRadiusMm: m.minBendRadiusMm ?? Infinity };
    if (m.stiffnessMap && !assets[m.stiffnessMap.assetId]) { report.invalid.push(`motion.stiffnessMap: missing asset ${m.stiffnessMap.assetId}`); delete motion!.stiffnessMap; }
  }
  const bookId = typeof d.bookId === 'string' && /^[\w-]{1,64}$/.test(d.bookId) ? d.bookId : (report.invalid.push('bookId'), newBookId());
  const doc = toDocument(params, bookId, { materials, slots, construction, motion, assets });
  return { params, doc, report };
}

/** raqim-book/1 (the add-on's «نسخ للويب»): pattern, sizes and a few inputs. The rest is reported as missing. */
function migrateV1(d: Record<string, any>, base: BookParams, report: Report): BookParams {
  report.migratedFrom = 'raqim-book/1';
  let p: BookParams = { ...base };
  const take = <K extends keyof BookParams>(k: K, v: unknown) => { const r: Report = { missing: [], invalid: [], ignored: [] }; const q = readParams({ [k]: v }, p, r, ''); if (r.invalid.length) report.invalid.push(...r.invalid); else p = q; };
  if (d.product) take('product', d.product as Product);
  if (d.pattern) { if ((d.pattern as Pattern) in PRESETS) { const pr = PRESETS[d.pattern as Pattern]; take('pattern', d.pattern); Object.assign(p, { paper: pr.paper, cover_type: pr.cover_type, path_round: pr.path_round, cover_round: pr.cover_round, flap_kind: pr.flap_kind, spine_type: pr.spine_type }); } else report.invalid.push(`pattern = ${d.pattern}`); }
  for (const k of ['paper', 'direction', 'spine_type', 'zip_metal', 'flap_kind', 'closure', 'cover_type', 'binding', 'paper_type'] as const) if (k in d) take(k, d[k]);
  const I = d.inputs ?? {};
  if ('thick' in I) take('thick', String(I.thick));
  if ('pages' in I) take('pages', Math.round(I.pages));
  if ('spinePct' in I) take('spine_pct', Math.round(I.spinePct));
  if ('pathRound' in I) take('path_round', I.pathRound);
  if ('coverRound' in I) take('cover_round', I.coverRound);
  if ('pages' in d) take('pages', d.pages);
  const M = d.motion ?? {};
  if ('spine' in M) take('f_spine', M.spine); if ('middle' in M) take('f_mid', M.middle); if ('corner' in M) take('f_corner', M.corner); if ('paper' in M) take('pdyn', M.paper);
  const C = d.colors ?? {};
  if (C.cover) take('cover_color', C.cover); if (C.paper) take('paper_color', C.paper); if (C.line) take('line_color', C.line);
  const W = d.writing_lines ?? {};
  if (W.style) take('line_style', W.style); if ('count' in W) take('line_count', W.count);
  if ('top_cm' in W) take('line_top', W.top_cm); if ('bottom_cm' in W) take('line_bottom', W.bottom_cm); if ('margin_x_cm' in W) take('line_margin', W.margin_x_cm);
  // what /1 never carried (kept at the current values, listed so nothing is silently invented)
  for (const k of ['ring_holes', 'dome', 'dome_d', 'zip_margin', 'flap_pct', 'tab_pct', 'panel3_pct'] as const) report.missing.push(k);
  for (const [k, w] of [['line_top', 'top_cm'], ['line_bottom', 'bottom_cm'], ['line_margin', 'margin_x_cm']] as const) if (!(w in W)) report.missing.push(k);
  report.missing.push('materials', 'slots', 'construction', 'motion', 'assets');
  return p;
}

export const newBookId = () => (globalThis.crypto?.randomUUID?.() ?? `book-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
