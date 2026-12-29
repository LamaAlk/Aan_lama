/**
 * ذكر فلو — the «+» frame, in two parts:
 *  - the finding side, four tabs: إضافة (نص أو صورة) · البحث من القرآن · البحث من الأذكار · الأدعية.
 *    Picking is multi-select: + picks a card (✓), pressing again drops it.
 *  - the strip on the right: what was picked, short, each with its repetitions box; drag to reorder,
 *    a title for the file, then «إنشاء الملف» (a new ذكر فلو file) or «إلى آخر ملف».
 */
import React, { useMemo, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Check, GripVertical, Minus, Plus, Search, X } from 'lucide-react';
import type { AyahFlowItem } from '../../types';
import type { DraggedVerse } from '../AyahFlowCanvas';
import { SURAHS_META } from '../../utils/quranData';
import FlowImageImport from '../FlowImageImport';
import type { SharedNotebook } from '../../utils/notebookCode';
import { NotebookFromCode } from './NotebookFromCode';

export type FlowAddTab = 'add' | 'quran' | 'azkar' | 'duas';

export interface SavedDhikr { key: string; title: string; text: string; repetitions: number; group: 'dhikr' | 'dua' }

interface Picked { key: string; label: string; item: AyahFlowItem }

const TABS: Array<[FlowAddTab, string]> = [['add', 'إضافة'], ['quran', 'البحث من القرآن'], ['azkar', 'البحث من الأذكار'], ['duas', 'الأدعية']];
const KINDS: Array<['dua' | 'note', string]> = [['dua', 'ذكر / دعاء'], ['note', 'ملاحظة']];
const plain = (t: string) => t.replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const makeId = () => 'fi_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const short = (t: string) => { const w = t.trim().split(/\s+/); return w.slice(0, 5).join(' ') + (w.length > 5 ? '…' : ''); };
const verseKey = (v: DraggedVerse) => `q:${v.surahNumber}:${v.ayahNumber}-${v.ayahEnd ?? ''}`;

function verseItem(v: DraggedVerse): Picked | null {
  const meta = SURAHS_META.find((m) => m.number === v.surahNumber);
  if (!meta) return null;
  const whole = v.ayahNumber === 1 && v.ayahEnd === meta.versesCount;
  const label = whole ? `سورة ${meta.name}` : v.ayahEnd ? `${meta.name} ${toAr(v.ayahNumber)}–${toAr(v.ayahEnd)}` : `${meta.name} ${toAr(v.ayahNumber)}`;
  return {
    key: verseKey(v),
    label,
    item: { id: makeId(), kind: 'ayah', surahNumber: v.surahNumber, ayahNumber: v.ayahNumber, ...(v.ayahEnd ? { ayahEnd: v.ayahEnd } : {}), surahName: meta.name, text: v.ayahEnd ? '' : v.text, repetitions: v.ayahEnd ? 1 : 3 },
  };
}

function Reps({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <span className="inline-flex items-center rounded-full bg-[#F1F0EC] dark:bg-[#2A2723] shrink-0">
      <button type="button" aria-label="أقل" onClick={() => onChange(Math.max(1, value - 1))} className="w-5 h-5 grid place-items-center cursor-pointer"><Minus size={11} /></button>
      <input value={value} inputMode="numeric" aria-label="عدد التكرار"
        onChange={(e) => onChange(Math.max(1, Math.min(999, Number(e.target.value.replace(/\D/g, '')) || 1)))}
        className="w-7 text-[11px] bg-transparent text-center font-bold tabular-nums focus:outline-none" />
      <button type="button" aria-label="أكثر" onClick={() => onChange(Math.min(999, value + 1))} className="w-5 h-5 grid place-items-center cursor-pointer"><Plus size={11} /></button>
    </span>
  );
}

export function FlowAddPopup({
  saved,
  duasIcon,
  renderQuran,
  onCreateFile,
  onAddToLast,
  onNotebook,
  onClose,
}: {
  saved: SavedDhikr[];
  /** the duas' hands icon, beside «الأدعية» */
  duasIcon?: React.ReactNode;
  /** the Quran search, given how to pick a verse and whether it is picked */
  renderQuran: (pick: (v: DraggedVerse) => void, isPicked: (v: DraggedVerse) => boolean) => React.ReactNode;
  onCreateFile: (title: string, items: AyahFlowItem[]) => void;
  onAddToLast: (items: AyahFlowItem[]) => void;
  /** دفتر نزل بكود */
  onNotebook: (book: SharedNotebook) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<FlowAddTab>('add');
  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('');
  const [kind, setKind] = useState<'dua' | 'note'>('dua');
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [picked, setPicked] = useState<Picked[]>([]);
  const [done, setDone] = useState('');

  const has = (key: string) => picked.some((p) => p.key === key);
  const toggle = (p: Picked) => setPicked((cur) => (cur.some((x) => x.key === p.key) ? cur.filter((x) => x.key !== p.key) : [...cur, p]));
  const setReps = (key: string, n: number) => setPicked((cur) => cur.map((p) => (p.key === key ? { ...p, item: { ...p.item, repetitions: n } } : p)));

  const found = useMemo(() => {
    const t = plain(q.trim());
    const list = saved.filter((d) => d.group === (tab === 'duas' ? 'dua' : 'dhikr'));
    return (t ? list.filter((d) => plain(d.title + ' ' + d.text).includes(t)) : list).slice(0, 80);
  }, [q, saved, tab]);

  const addText = () => {
    const t = text.trim();
    if (!t) return;
    toggle({ key: 't:' + makeId(), label: short(t), item: { id: makeId(), kind, text: t, surahNumber: 0, ayahNumber: 0, surahName: kind === 'note' ? 'ملاحظة' : 'دعاء', repetitions: 1 } });
    setText('');
  };

  // drag to reorder the picked list (mouse and touch)
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const startDrag = (e: ReactPointerEvent, from: number) => {
    e.preventDefault();
    const d = { from, over: from };
    setDrag(d);
    const mv = (ev: PointerEvent) => {
      const el = document.elementsFromPoint(ev.clientX, ev.clientY).find((x) => (x as HTMLElement).dataset?.pickIndex) as HTMLElement | undefined;
      if (el) { d.over = Number(el.dataset.pickIndex); setDrag({ ...d }); }
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (d.over !== d.from) setPicked((cur) => { const list = [...cur]; const [m] = list.splice(d.from, 1); list.splice(d.over, 0, m); return list; });
      setDrag(null);
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  };

  const finish = (asNew: boolean) => {
    const items = picked.map((p) => ({ ...p.item, id: makeId() }));
    if (!items.length) return;
    const name = title.trim() || 'ملف جديد';
    if (asNew) onCreateFile(name, items); else onAddToLast(items);
    setDone(asNew ? `أُنشئ الملف «${name}» بـ${toAr(items.length)} بطاقة` : `أُضيفت ${toAr(items.length)} بطاقة إلى آخر ملف`);
    setPicked([]);
    setTitle('');
  };

  return (
    <div dir="rtl" role="dialog" aria-label="إضافة إلى ذكر فلو"
      className="aan-add-sheet absolute z-40 top-14 bottom-3 left-3 w-[50%] min-w-[560px] max-w-[860px] flex max-md:top-2 max-md:bottom-2 max-md:right-3 max-md:w-auto max-md:min-w-0 max-md:flex-col-reverse rounded-[22px] bg-white dark:bg-[#191816] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.35)] overflow-hidden">

      {/* ── the right strip: what was picked ── */}
      <aside aria-label="المحدد" className="w-[236px] max-md:w-full max-md:max-h-[42%] shrink-0 flex flex-col bg-[#F6F5F2] dark:bg-[#1F1D1A]">
        <div className="p-2.5 space-y-1.5">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="عنوان الملف" aria-label="عنوان ملف ذكر فلو"
            className="w-full rounded-full bg-white dark:bg-[#24211D] px-3 py-1.5 text-xs font-bold focus:outline-none" />
          <div className="text-[11px] text-[#8A857C]">المحدد ({toAr(picked.length)}) — السحب للترتيب</div>
        </div>
        <ol className="flex-1 min-h-0 overflow-y-auto px-2 space-y-1">
          {picked.length === 0 && <li className="py-6 text-center text-[11px] text-[#A39E95]">الضغط على + في أي بطاقة لتحديدها</li>}
          {picked.map((p, i) => (
            <li key={p.key} data-pick-index={i}
              className={`flex items-center gap-1 rounded-xl bg-white dark:bg-[#24211D] pl-1 pr-0.5 py-1 ${drag && i === drag.from ? 'opacity-40' : ''} ${drag && i === drag.over && drag.over !== drag.from ? 'ring-2 ring-[#5B85CF]' : ''}`}>
              <span onPointerDown={(e) => startDrag(e, i)} aria-label={'السحب لترتيب ' + p.label} className="p-0.5 text-[#B5B0A7] cursor-grab active:cursor-grabbing touch-none"><GripVertical size={13} /></span>
              <span className="text-[10px] text-[#A39E95] tabular-nums">{toAr(i + 1)}</span>
              <span className="flex-1 min-w-0 text-[11px] truncate" title={p.item.text || p.label}>{p.label}</span>
              <Reps value={p.item.repetitions || 1} onChange={(n) => setReps(p.key, n)} />
              <button type="button" onClick={() => toggle(p)} aria-label={'إزالة ' + p.label} className="w-5 h-5 grid place-items-center rounded-full text-[#A39E95] hover:text-[#4A4742] cursor-pointer"><X size={11} /></button>
            </li>
          ))}
        </ol>
        <div className="p-2.5 space-y-1.5">
          <button type="button" disabled={!picked.length} onClick={() => finish(true)}
            className="w-full rounded-full bg-[#161513] dark:bg-[#F3EFE7] text-white dark:text-[#161513] py-2 text-xs font-bold disabled:opacity-40 cursor-pointer">إنشاء الملف</button>
          <button type="button" disabled={!picked.length} onClick={() => finish(false)}
            className="w-full rounded-full bg-[#EDEBE6] dark:bg-[#2A2723] py-1.5 text-[11px] disabled:opacity-40 cursor-pointer">إلى آخر ملف</button>
          {done && <p role="status" className="text-[10px] text-center text-[#165645]">{done}</p>}
        </div>
      </aside>

      {/* ── the finding side ── */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        <div className="flex items-center gap-1 p-2">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => { setTab(id); setQ(''); }} aria-pressed={tab === id}
              className={`flex-1 inline-flex items-center justify-center gap-1 rounded-full px-1.5 py-1.5 text-[11px] font-bold whitespace-nowrap cursor-pointer ${tab === id ? 'bg-[#161513] text-white dark:bg-[#F3EFE7] dark:text-[#161513]' : 'text-[#686259] hover:bg-[#F3F1EC] dark:hover:bg-[#24211D]'}`}>
              {id === 'duas' && duasIcon}
              {label}
            </button>
          ))}
          <button type="button" onClick={onClose} aria-label="إغلاق" className="w-7 h-7 grid place-items-center rounded-full text-[#8A857C] hover:bg-[#F3F1EC] dark:hover:bg-[#24211D] cursor-pointer"><X size={14} /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          {tab === 'add' && (
            <div className="p-3 space-y-3">
              <NotebookFromCode onNotebook={(b) => { onNotebook(b); onClose(); }} />
              <div className="flex gap-1 rounded-full bg-[#F3F1EC] dark:bg-[#24211D] p-1">
                {(['text', 'image'] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
                    className={`flex-1 rounded-full py-1 text-xs cursor-pointer ${mode === m ? 'bg-white dark:bg-[#191816] font-bold shadow-sm' : 'text-[#686259]'}`}>
                    {m === 'text' ? 'نص' : 'صورة'}
                  </button>
                ))}
              </div>
              {mode === 'text' ? (
                <>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} placeholder="كتابة الذكر أو الدعاء أو الملاحظة"
                    className="w-full rounded-xl bg-[#F6F5F2] dark:bg-[#24211D] p-3 text-sm leading-8 focus:outline-none" />
                  <div className="flex gap-1">
                    {KINDS.map(([k, label]) => (
                      <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
                        className={`rounded-full px-2.5 py-1 text-[11px] cursor-pointer ${kind === k ? 'bg-[#161513] text-white dark:bg-[#F3EFE7] dark:text-[#161513] font-bold' : 'bg-[#F3F1EC] dark:bg-[#24211D] text-[#686259]'}`}>{label}</button>
                    ))}
                  </div>
                  <button type="button" disabled={!text.trim()} onClick={addText}
                    className="w-full rounded-full bg-[#161513] dark:bg-[#F3EFE7] text-white dark:text-[#161513] py-2 text-xs font-bold disabled:opacity-40 cursor-pointer">إلى المحدد</button>
                </>
              ) : (
                <FlowImageImport onImport={(t, items) => {
                  if (!title.trim() && t) setTitle(t);
                  setPicked((cur) => [...cur, ...items.map((it) => ({ key: 'i:' + it.id, label: it.surahNumber ? `${it.surahName} ${toAr(it.ayahNumber)}` : short(it.text), item: it }))]);
                }} />
              )}
            </div>
          )}

          {tab === 'quran' && (
            <div className="h-full">
              {renderQuran((v) => { const p = verseItem(v); if (p) toggle(p); }, (v) => has(verseKey(v)))}
            </div>
          )}

          {(tab === 'azkar' || tab === 'duas') && (
            <div className="p-3 space-y-2">
              <label className="flex items-center gap-2 rounded-full bg-[#F6F5F2] dark:bg-[#24211D] px-3 py-1.5">
                <Search size={14} className="text-[#8A857C]" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === 'duas' ? 'ابحثي في الأدعية' : 'ابحثي في الأذكار المحفوظة والمضافة'} className="flex-1 bg-transparent text-xs focus:outline-none" />
              </label>
              {found.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#8A857C]">{q.trim() ? 'لا نتائج' : tab === 'duas' ? 'لا توجد أدعية محفوظة بعد' : 'لا توجد أذكار محفوظة بعد'}</p>
              ) : found.map((d) => {
                const on = has(d.key);
                return (
                  <div key={d.key} className={`rounded-xl p-2.5 ${on ? 'bg-[#EEF3F0] dark:bg-[#1E2723]' : 'bg-[#F6F5F2] dark:bg-[#24211D]'}`}>
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        {d.title && <div className="text-[11px] font-bold text-[#686259] dark:text-[#A69E91] mb-0.5">{d.title}</div>}
                        <p className="text-[13px] leading-7 line-clamp-3">{d.text}</p>
                      </div>
                      <button type="button" aria-pressed={on} aria-label={on ? 'إلغاء التحديد' : 'تحديد'}
                        onClick={() => toggle({ key: d.key, label: d.title || short(d.text), item: { id: makeId(), kind: 'dua', text: d.text, surahNumber: 0, ayahNumber: 0, surahName: 'دعاء', repetitions: d.repetitions || 1 } })}
                        className={`shrink-0 w-7 h-7 grid place-items-center rounded-full cursor-pointer ${on ? 'bg-[#1F4E37] text-white' : 'bg-[#161513] dark:bg-[#F3EFE7] text-white dark:text-[#161513]'}`}>
                        {on ? <Check size={14} /> : <Plus size={14} />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
