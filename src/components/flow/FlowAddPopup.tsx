/**
 * ذكر فلو — the «+» frame: three tabs
 *   إضافة (نص أو صورة) · البحث من القرآن · البحث من الأذكار (what was saved or added before) · الأدعية
 * It replaces the side panel that stood beside the flow; it is 70% of that panel's width.
 */
import React, { useMemo, useState } from 'react';
import { Minus, Plus, Search, X } from 'lucide-react';
import type { AyahFlowItem } from '../../types';
import FlowImageImport from '../FlowImageImport';

export type FlowAddTab = 'add' | 'quran' | 'azkar' | 'duas';

export interface SavedDhikr { key: string; title: string; text: string; repetitions: number; group: 'dhikr' | 'dua' }

const TABS: Array<[FlowAddTab, string]> = [['add', 'إضافة'], ['quran', 'البحث من القرآن'], ['azkar', 'البحث من الأذكار'], ['duas', 'الأدعية']];
const KINDS: Array<['dua' | 'note', string]> = [['dua', 'ذكر / دعاء'], ['note', 'ملاحظة']];
const plain = (t: string) => t.replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const makeId = () => 'fi_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

function Reps({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[#D9D5CC] dark:border-[#34302A]">
      <button type="button" aria-label="أقل" onClick={() => onChange(Math.max(1, value - 1))} className="w-6 h-6 grid place-items-center cursor-pointer"><Minus size={12} /></button>
      <span className="min-w-[34px] text-center text-xs font-bold tabular-nums">{value} X</span>
      <button type="button" aria-label="أكثر" onClick={() => onChange(Math.min(999, value + 1))} className="w-6 h-6 grid place-items-center cursor-pointer"><Plus size={12} /></button>
    </span>
  );
}

export function FlowAddPopup({
  saved,
  duasIcon,
  quranPanel,
  onAddItems,
  onClose,
}: {
  saved: SavedDhikr[];
  /** the duas' hands icon, beside «الأدعية» */
  duasIcon?: React.ReactNode;
  /** the Quran search (the verse cards that stood in the side panel) */
  quranPanel: React.ReactNode;
  onAddItems: (items: AyahFlowItem[], title?: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<FlowAddTab>('add');
  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('');
  const [kind, setKind] = useState<'dua' | 'note'>('dua');
  const [reps, setReps] = useState(1);
  const [q, setQ] = useState('');
  const [done, setDone] = useState('');

  const found = useMemo(() => {
    const t = plain(q.trim());
    const list = saved.filter((d) => d.group === (tab === 'duas' ? 'dua' : 'dhikr'));
    return (t ? list.filter((d) => plain(d.title + ' ' + d.text).includes(t)) : list).slice(0, 80);
  }, [q, saved, tab]);

  const addText = () => {
    const t = text.trim();
    if (!t) return;
    onAddItems([{ id: makeId(), kind, text: t, surahNumber: 0, ayahNumber: 0, surahName: kind === 'note' ? 'ملاحظة' : 'دعاء', repetitions: reps }]);
    setText('');
    setDone('أُضيف إلى آخر ملف');
  };

  return (
    <div dir="rtl" role="dialog" aria-label="إضافة إلى ذكر فلو"
      className="absolute z-40 top-14 bottom-3 left-3 w-[35%] min-w-[300px] max-w-[560px] flex flex-col rounded-[22px] bg-white dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.35)] overflow-hidden">
      <div className="flex items-center gap-1 p-2 border-b border-[#EFECE5] dark:border-[#2C2A26]">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => { setTab(id); setDone(''); setQ(''); }} aria-pressed={tab === id}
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
                <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} placeholder="اكتبي الذكر أو الدعاء أو الملاحظة"
                  className="w-full rounded-xl border border-[#D9D5CC] dark:border-[#34302A] bg-transparent p-3 text-sm leading-8 focus:outline-none" />
                <div className="flex items-center justify-between gap-2">
                  <span className="flex gap-1">
                    {KINDS.map(([k, label]) => (
                      <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
                        className={`rounded-full border px-2.5 py-1 text-[11px] cursor-pointer ${kind === k ? 'border-[#161513] dark:border-[#F3EFE7] font-bold' : 'border-[#D9D5CC] dark:border-[#34302A] text-[#686259]'}`}>{label}</button>
                    ))}
                  </span>
                  <Reps value={reps} onChange={setReps} />
                </div>
                <button type="button" disabled={!text.trim()} onClick={addText}
                  className="w-full rounded-full bg-[#161513] dark:bg-[#F3EFE7] text-white dark:text-[#161513] py-2 text-xs font-bold disabled:opacity-40 cursor-pointer">إضافة</button>
                <p className="text-[11px] text-[#8A857C]">الآيات تُضاف من «البحث من القرآن» حتى تُطابق المصحف وتُشغَّل بالقراء.</p>
              </>
            ) : (
              <FlowImageImport onImport={(title, items) => { onAddItems(items, title); setDone('أُضيفت البطاقات'); }} />
            )}
          </div>
        )}

        {tab === 'quran' && <div className="h-full">{quranPanel}</div>}

        {(tab === 'azkar' || tab === 'duas') && (
          <div className="p-3 space-y-2">
            <label className="flex items-center gap-2 rounded-full border border-[#D9D5CC] dark:border-[#34302A] px-3 py-1.5">
              <Search size={14} className="text-[#8A857C]" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === 'duas' ? 'ابحثي في الأدعية' : 'ابحثي في الأذكار المحفوظة والمضافة'} className="flex-1 bg-transparent text-xs focus:outline-none" />
            </label>
            {found.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#8A857C]">{q.trim() ? 'لا نتائج' : tab === 'duas' ? 'لا توجد أدعية محفوظة بعد' : 'لا توجد أذكار محفوظة بعد'}</p>
            ) : found.map((d) => (
              <div key={d.key} className="rounded-xl border border-[#EFECE5] dark:border-[#2C2A26] p-2.5">
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    {d.title && <div className="text-[11px] font-bold text-[#686259] dark:text-[#A69E91] mb-0.5">{d.title}</div>}
                    <p className="text-[13px] leading-7 line-clamp-3">{d.text}</p>
                  </div>
                  <button type="button" aria-label="إضافة إلى المسار" title="إضافة إلى آخر ملف"
                    onClick={() => { onAddItems([{ id: makeId(), kind: 'dua', text: d.text, surahNumber: 0, ayahNumber: 0, surahName: 'دعاء', repetitions: d.repetitions || 1 }]); setDone('أُضيف إلى آخر ملف'); }}
                    className="shrink-0 w-7 h-7 grid place-items-center rounded-full bg-[#161513] dark:bg-[#F3EFE7] text-white dark:text-[#161513] cursor-pointer"><Plus size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {done && <div role="status" className="px-3 py-1.5 text-[11px] text-center text-[#165645] border-t border-[#EFECE5] dark:border-[#2C2A26]">{done}</div>}
    </div>
  );
}
