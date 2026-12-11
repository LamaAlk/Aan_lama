import * as E from '../../src/bookDesigner/engine';
const cases: any[] = [];
const R = (a: any): any => Array.isArray(a) ? a.map(R) : typeof a === 'number' ? +a.toFixed(9) : a;
for (const [pat] of E.PATTERN_ITEMS) for (const direction of ['rtl', 'ltr'] as const) for (const cover_round of [0, 50]) for (const open of [0, .5, 1]) for (const page_pos of [0, .5]) {
  const p = { ...E.applyPattern({ ...E.DEFAULT_PARAMS }, pat), direction, cover_round, open, page_pos, zip_open: 1, flap_open: open };
  const st = E.buildState(p), c = E.poseCover(p, st);
  const G: Record<string, number> = {}; for (const [k, v] of Object.entries(E.calc(p))) if (typeof v === 'number') G[k] = v;
  cases.push({ p, G: R(G), P: R(st.P), T: st.T, S: R(st.S), NF: st.NF, x0: st.x0, W: st.W, c: st.c, ce: st.ce, cover: R(c.points), leaves: R(E.poseLeaves(p, st, c.open > .97)) });
}
for (const product of ['NOTES', 'PAPER', 'CAL'] as const) for (const page_pos of [0, .3, .8]) { const p = { ...E.applyProduct({ ...E.DEFAULT_PARAMS }, product), page_pos }; const st = E.buildState(p); cases.push({ p, leaves: R(E.poseLeaves(p, st, true)) }); }
console.log(JSON.stringify(cases));
