import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  COVER, DEFAULT_PARAMS, PAPER_ITEMS, PATTERN_ITEMS, applyCover, applyPattern, applyProduct, autoSpine, calc,
  linesSpec, type BookParams, type Product,
} from '../bookDesigner/engine';
import { newBookId, parseDocument, serialize, toDocument, type BookDocument, type Report } from '../bookDesigner/materialSchema';
import { BookView } from '../bookDesigner/BookView';

/* «تصميم الكتب»: Lama's Blender add-on as a RAQIM page. Same settings, same rules (bookDesigner/engine.ts),
 * same panels, and the settings copy back and forth with the add-on as JSON. */

const STORE = 'raqim.book-designer.v1';
const DOC_STORE = 'raqim.book-designer.doc';   // this book's id, material slots, construction, motion (raqim-book/2)
function loadDoc(): Partial<BookDocument> & { bookId: string } {
  try { const d = JSON.parse(localStorage.getItem(DOC_STORE) || 'null'); if (d?.bookId) return d; } catch { /* a new book */ }
  return { bookId: newBookId() };
}
/** what an import could not keep, in a sentence */
const reportText = (r: Report) => [
  r.migratedFrom ? `نُقلت من ${r.migratedFrom}` : '',
  r.missing.length ? `ما وصلت (بقيت كما هي): ${r.missing.map(k => k.replace(/^params\./, '')).join('، ')}` : '',
  r.invalid.length ? `قيم مرفوضة: ${r.invalid.join('، ')}` : '',
].filter(Boolean).join(' · ');
const MOTION: (keyof BookParams)[] = ['open', 'flap_open', 'zip_open', 'page_pos', 'f_spine', 'f_mid', 'f_corner', 'pdyn'];

const hex = (c: [number, number, number]) => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const unhex = (h: string): [number, number, number] => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

function load(): BookParams {
  try { return { ...DEFAULT_PARAMS, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch { return DEFAULT_PARAMS; }
}

type Setter = <K extends keyof BookParams>(k: K, v: BookParams[K], auto?: boolean) => void;
const Fields = React.createContext<{ p: BookParams; set: Setter }>({ p: DEFAULT_PARAMS, set: () => {} });

const Num = ({ k, label, min, max, step = 1, auto = false }: { k: keyof BookParams; label: string; min: number; max: number; step?: number; auto?: boolean }) => { const { p, set } = React.useContext(Fields); return (
  <label className="bd-row"><span>{label}</span>
    <input type="number" min={min} max={max} step={step} value={p[k] as number}
      onChange={e => { const v = Math.max(min, Math.min(max, +e.target.value)); if (Number.isFinite(v)) set(k, v as never, auto); }} />
  </label>
); };
const Slide = ({ k, label }: { k: keyof BookParams; label: string }) => { const { p, set } = React.useContext(Fields); return (
  <label className="bd-row"><span>{label}</span>
    <input type="range" min={0} max={1} step={.005} value={p[k] as number} onChange={e => set(k, +e.target.value as never)} />
    <output>{(p[k] as number).toFixed(2)}</output>
  </label>
); };
const Pick = <K extends keyof BookParams>({ k, label, items, on }: { k: K; label: string; items: [string, string][]; on?: (v: string) => void }) => { const { p, set } = React.useContext(Fields); return (
  <label className="bd-row"><span>{label}</span>
    <select value={p[k] as string} onChange={e => (on ? on(e.target.value) : set(k, e.target.value as never, true))}>
      {items.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  </label>
); };
const Color = ({ k, label }: { k: 'cover_color' | 'paper_color' | 'line_color'; label: string }) => { const { p, set } = React.useContext(Fields); return (
  <label className="bd-row"><span>{label}</span><input type="color" value={hex(p[k])} onChange={e => set(k, unhex(e.target.value))} /></label>
); };
const Section = ({ title, open = false, children }: { title: string; open?: boolean; children: React.ReactNode }) => (
  <details open={open} className="bd-section"><summary>{title}</summary><div className="bd-body">{children}</div></details>
);


export function BookDesignerPage({ onClose }: { onClose?: () => void }) {
  const [p, setP] = useState<BookParams>(load);
  const [notice, setNotice] = useState('');
  const [playing, setPlaying] = useState(false);
  const host = useRef<HTMLDivElement>(null), view = useRef<BookView | null>(null), play = useRef(0), framed = useRef(''), doc = useRef(loadDoc());
  const G = useMemo(() => (p.product === 'BOOK' ? calc(p) : null), [p]);
  const spec = useMemo(() => linesSpec(p), [p]);
  const shape = useMemo(() => JSON.stringify(Object.fromEntries(Object.entries(p).filter(([k]) => !MOTION.includes(k as keyof BookParams)))), [p]);

  useEffect(() => {
    const v = new BookView(host.current!); view.current = v;
    return () => { cancelAnimationFrame(play.current); v.dispose(); view.current = null; };
  }, []);
  // a change of shape rebuilds (after a short pause, as the add-on does); a change of motion only re-poses
  useEffect(() => {
    const id = window.setTimeout(() => { try { const key = p.product + p.pattern + p.paper; view.current?.build(p, framed.current !== key); framed.current = key; } catch (e) { setNotice('تعذر البناء: ' + String(e)); } }, 150);
    return () => window.clearTimeout(id);
  }, [shape]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { view.current?.pose(p); try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* full storage: the design still works */ } }, [p]);

  const set: Setter = (k, v, auto = false) => setP(q => (auto ? autoSpine({ ...q, [k]: v }) : { ...q, [k]: v }));
  const book = p.product === 'BOOK', outside = p.flap_kind.startsWith('outside');

  /** «حركة الفتح»: zipper / flap first, then the cover, then the pages — the add-on's keyframes at 24 fps. */
  function animate() {
    cancelAnimationFrame(play.current);
    const steps: [keyof BookParams, number][] = [];
    if (book && p.spine_type === 'zip') steps.push(['zip_open', 30]);
    if (book && outside) steps.push(['flap_open', 24]);
    if (book) steps.push(['open', 40]);
    steps.push(['page_pos', 70]);
    const reset = { ...p, zip_open: 0, flap_open: 0, open: 0, page_pos: 0 }; setP(reset); setPlaying(true);
    let i = 0, start = performance.now();
    const tick = (now: number) => {
      const [k, frames] = steps[i], f = Math.min(1, (now - start) / (frames / 24 * 1000));
      const target = k === 'page_pos' ? .5 : 1, e = f * f * (3 - 2 * f);
      setP(q => ({ ...q, [k]: target * e }));
      if (f >= 1) { i++; start = now; if (i >= steps.length) { setPlaying(false); return; } }
      play.current = requestAnimationFrame(tick);
    };
    play.current = requestAnimationFrame(tick);
  }

  async function copySettings() {
    const text = serialize(toDocument(p, doc.current.bookId, doc.current));
    try { await navigator.clipboard.writeText(text); setNotice('نُسخت الإعدادات وأسطر الكتابة — الصقيها في بليندر بـ «استيراد من الويب».'); }
    catch { download(new Blob([text], { type: "application/json" }), "raqim-book.json"); }
    try { localStorage.setItem(DOC_STORE, text); } catch { /* storage full */ }
  }
  async function pasteSettings() {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { setNotice('الحافظة ما فيها إعدادات.'); return; }
    let raw: unknown; try { raw = JSON.parse(text); } catch { setNotice('الحافظة ما فيها إعدادات.'); return; }
    const r = parseDocument(raw, p);
    if (r.doc) { doc.current = r.doc; try { localStorage.setItem(DOC_STORE, serialize(r.doc)); } catch { /* storage full */ } }
    setP(r.params);
    const why = reportText(r.report); setNotice('قُرئت الإعدادات.' + (why ? ' ' + why : ''));
  }
  function download(blob: Blob, name: string) {
    const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function coverImage(file: File | undefined) {
    if (!file) { view.current?.setCoverTexture(null); view.current?.build(p); return; }
    const url = URL.createObjectURL(file);
    new THREE.TextureLoader().load(url, tex => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2);
      view.current?.setCoverTexture(tex); view.current?.build(p); URL.revokeObjectURL(url);
    });
  }

  return (
    <Fields.Provider value={{ p, set }}>
    <div dir="rtl" className="bd-page">
      <style>{CSS}</style>
      <aside className="bd-panel">
        <header className="bd-head">
          <strong>تصميم الكتب</strong>
          {onClose && <button type="button" aria-label="إغلاق تصميم الكتب" onClick={onClose}>×</button>}
        </header>
        <div className="bd-products" role="tablist" aria-label="المنتج">
          {([['BOOK', 'الكتب'], ['NOTES', 'الملاحظات'], ['PAPER', 'الأوراق'], ['CAL', 'التقويم']] as [Product, string][]).map(([k, t]) =>
            <button key={k} type="button" role="tab" aria-selected={p.product === k} onClick={() => setP(q => applyProduct(q, k))}>{t}</button>)}
        </div>
        {book && <Pick k="pattern" label="النمط" items={PATTERN_ITEMS} on={v => setP(q => applyPattern(q, v as BookParams['pattern']))} />}
        {G && <p className={'bd-status ' + (G.h < G.need - 1e-6 ? 'bad' : '')}>
          {G.h < G.need - 1e-6 ? `الكعب ${G.h.toFixed(2)} سم أقصر من ${G.need.toFixed(2)} سم` : `المفرود ${G.flatW.toFixed(2)} × ${G.coverH.toFixed(2)} سم · الكعب ${G.h.toFixed(2)}`}
        </p>}
        <div className="bd-actions">
          <button type="button" onClick={() => { setP(q => autoSpine(q)); view.current?.build(autoSpine(p)); }}>ولّد</button>
          <button type="button" onClick={animate} disabled={playing}>{playing ? 'تتحرك…' : 'حركة الفتح'}</button>
        </div>

        <Section title="المقاس والتجليد" open>
          <Pick k="paper" label="مقاس الورقة" items={PAPER_ITEMS} />
          {book ? <Pick k="direction" label="جهة الفتح" items={[['rtl', 'يمين ← يسار (عربي)'], ['ltr', 'يسار ← يمين']]} />
            : <Pick k="binding" label="التجليد" items={[['glue', 'لصق من فوق'], ['spiral', 'سلك حلزوني من فوق'], ['none', 'أوراق سائبة']]} />}
        </Section>
        {book && <Section title="الكعب والزوايا">
          <Num k="spine_pct" label="نسبة الكعب ٪" min={1} max={80} />
          <Pick k="spine_type" label="نوع الكعب" items={[['sew', 'خياطة'], ['zip', 'سستة']]} />
          <Num k="path_round" label="مرونة زوايا المسار ٪" min={0} max={100} auto />
          <Num k="cover_round" label="مرونة زوايا الدفتر ٪" min={0} max={100} />
          <Pick k="dome" label="قبة الزاوية الحادة" items={[['none', 'بدون'], ['top', 'قبة أعلى الكعب']]} />
          <Num k="dome_d" label="قطر القبة (سم)" min={.1} max={3} step={.1} auto />
          {p.spine_type === 'zip' && <>
            <Num k="zip_margin" label="هامش السستة (سم)" min={.3} max={5} step={.1} />
            <Pick k="zip_metal" label="معدن السستة" items={[['gold', 'ذهبي'], ['silver', 'فضي'], ['black', 'أسود']]} />
          </>}
        </Section>}
        {book && <Section title="أنواع الزوائد والإغلاق">
          <Pick k="flap_kind" label="أنواع الزوائد" items={[['none', 'بدون زوائد'], ['inside', 'داخلية · 3 × الكعب'], ['outside-full', 'لسان خارجي كامل'], ['outside-angled', 'لسان خارجي مائل'], ['outside-tab', 'لسان بكبسة (حزام)']]} />
          {outside && <>
            <Num k="flap_pct" label="طول اللسان ٪" min={0} max={80} />
            <Num k="tab_pct" label="عرض اللسان ٪" min={5} max={100} />
            <Num k="panel3_pct" label="اللوح الثالث ٪" min={0} max={100} />
          </>}
          <Pick k="closure" label="الإغلاق" items={[['none', 'بدون'], ['elastic', 'خيط مطاطي']]} />
        </Section>}
        {(book || p.product === 'CAL') && <Section title="الغلاف">
          <Pick k="cover_type" label="نوع الغلاف" items={[['leather', 'جلد طبيعي'], ['pu', 'جلد صناعي PU مبطّن'], ['board', 'كرتون مقوّى (غري بورد)'], ['cloth', 'قماش على كرتون (بكرم)'], ['paper', 'غلاف ورقي مرن']]}
            on={v => setP(q => applyCover(q, v as keyof typeof COVER))} />
          <Pick k="thick" label="سمك الغلاف" items={[['0.6', '6 مم · مبطّن سميك'], ['0.4', '4 مم · مبطّن'], ['0.3', '3 مم · كرتون فاخر'], ['0.2', '2 مم · مجلّد عادي'], ['0.12', '1.2 مم · جلد طبيعي'], ['0.035', '0.35 مم · ورقي']]} />
          <Color k="cover_color" label="لون الغلاف" />
          <label className="bd-row"><span>خامة الغلاف (صورة)</span><input type="file" accept="image/*" onChange={e => coverImage(e.target.files?.[0])} /></label>
          <button type="button" className="bd-link" onClick={() => coverImage(undefined)}>إزالة الخامة</button>
        </Section>}
        <Section title="الورق">
          <Num k="pages" label="عدد الأوراق" min={1} max={400} auto />
          <Pick k="paper_type" label="نوع الورق" items={[['thin', 'رقيق · 80 جم'], ['thick', 'سميك · 120 جم'], ['xthick', 'سميك جدًا · 250 جم']]} />
          <Color k="paper_color" label="لون الورق" />
          {book && <Num k="ring_holes" label="خروم الحلقات" min={0} max={9} auto />}
        </Section>
        <Section title="خطوط الكتابة">
          <Pick k="line_style" label="الخطوط" items={[['blank', 'سادة'], ['lined', 'مسطّر'], ['grid', 'مربعات'], ['dots', 'نقاط'], ['cornell', 'كورنيل']]} />
          <Num k="line_count" label="عدد الأسطر" min={1} max={80} />
          <Num k="line_top" label="هامش علوي (سم)" min={0} max={10} step={.1} />
          <Num k="line_bottom" label="هامش سفلي (سم)" min={0} max={10} step={.1} />
          <Num k="line_margin" label="هامش جانبي (سم)" min={0} max={8} step={.1} />
          <Color k="line_color" label="لون الخط" />
          <p className="bd-note">المسافة بين الأسطر {spec.spacing_cm.toFixed(2)} سم · {spec.count} سطر</p>
        </Section>
        <Section title="الحركة" open>
          {book && <>
            {p.spine_type === 'zip' && <Slide k="zip_open" label="فتح السستة" />}
            {outside && <Slide k="flap_open" label="فتح اللسان الخارجي" />}
            <Slide k="open" label="فتح الغلاف" />
            <p className="bd-note">المرونة: الكعب صلب · الوسط متوسط · الطرف مرن</p>
            <Slide k="f_spine" label="مرونة الكعب" />
            <Slide k="f_mid" label="مرونة الوسط" />
            <Slide k="f_corner" label="مرونة الطرف" />
          </>}
          <Pick k="pdyn" label="ديناميكية الورق" items={[['thin', 'رقيق مرن'], ['thick', 'سميك ناعم'], ['xthick', 'سميك جدًا ثقيل'], ['card', 'كرتوني شبه صلب'], ['ring', 'حلقات']]} on={v => set('pdyn', v as BookParams['pdyn'])} />
          <Slide k="page_pos" label="موضع الفتح (الأوراق)" />
          <p className="bd-note">{book && p.spine_type === 'zip' ? 'افتحي السستة أولاً، ثم الغلاف، ثم قلّبي الأوراق. ' : book ? 'افتحي الغلاف أولاً ثم قلّبي الأوراق. ' : ''}«حركة الفتح» تشغّلها كلها بالترتيب.</p>
        </Section>
        <Section title="النشر والتصدير">
          <div className="bd-actions">
            <button type="button" onClick={() => void copySettings()}>نسخ لبليندر</button>
            <button type="button" onClick={() => void pasteSettings()}>استيراد من بليندر</button>
          </div>
          <div className="bd-actions">
            <button type="button" onClick={() => void view.current?.exportGlb().then(b => download(b, 'raqim-book.glb')).catch(() => setNotice('تعذر التصدير'))}>تنزيل المجسم ‎.glb</button>
            <button type="button" onClick={() => { const url = view.current?.snapshot(); if (url) { const a = document.createElement('a'); a.href = url; a.download = 'raqim-book.png'; a.click(); } }}>صورة ‎.png</button>
          </div>
        </Section>
        {notice && <p role="status" className="bd-note">{notice}</p>}
      </aside>
      <div ref={host} className="bd-view" aria-label="معاينة الكتاب ثلاثية الأبعاد — اسحبي للدوران، وعجلة الفأرة للتقريب" />
    </div>
    </Fields.Provider>
  );
}

const CSS = `
.bd-page{position:fixed;inset:0;z-index:90;display:flex;background:#ece6dc;color:#2e2620;font-size:12.5px}
.bd-panel{width:min(340px,92vw);flex-shrink:0;overflow-y:auto;background:#faf7f1;border-left:1px solid #d8cfc2;padding:10px 12px 24px;display:flex;flex-direction:column;gap:8px}
.bd-head{display:flex;justify-content:space-between;align-items:center;font-size:15px}
.bd-head button{width:30px;height:30px;border-radius:8px;font-size:20px;line-height:1}
.bd-head button:hover{background:#eee6da}
.bd-products{display:grid;grid-template-columns:repeat(4,1fr);gap:3px;background:#efe8dd;border-radius:9px;padding:3px}
.bd-products button{padding:5px 0;border-radius:7px}
.bd-products button[aria-selected=true]{background:#fff;box-shadow:0 1px 2px #0002;font-weight:600}
.bd-status{padding:6px 8px;border-radius:8px;background:#e7f0e3;color:#2f5130}
.bd-status.bad{background:#f6e1dc;color:#8a2c1c}
.bd-actions{display:flex;gap:6px}
.bd-actions button{flex:1;padding:7px 6px;border-radius:8px;background:#5b4636;color:#fff6e9}
.bd-actions button:disabled{opacity:.6}
.bd-section{border:1px solid #e1d8cb;border-radius:9px;background:#fff}
.bd-section summary{cursor:pointer;padding:7px 9px;font-weight:600}
.bd-body{display:flex;flex-direction:column;gap:6px;padding:2px 9px 9px}
.bd-row{display:grid;grid-template-columns:1fr minmax(0,1.2fr) auto;align-items:center;gap:6px}
.bd-row select,.bd-row input[type=number]{width:100%;border:1px solid #d8cfc2;border-radius:6px;padding:3px 5px;background:#fff}
.bd-row input[type=range]{width:100%;accent-color:#7b5a3f}
.bd-row output{min-width:30px;text-align:left;font-variant-numeric:tabular-nums;color:#7a6a5a}
.bd-row input[type=color]{width:42px;height:24px;border:0;background:none}
.bd-row input[type=file]{font-size:11px;max-width:100%}
.bd-note{color:#7a6a5a;font-size:11.5px;margin:0}
.bd-link{align-self:flex-start;color:#7b5a3f;text-decoration:underline;font-size:11.5px}
.bd-view{flex:1;min-width:0;position:relative}
@media (max-width:700px){.bd-page{flex-direction:column-reverse}.bd-panel{width:100%;height:52%}.bd-view{height:48%}}
`;
