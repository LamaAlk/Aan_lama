/** إضافة من القرآن: اختيار سور أو آيات مفضلة، وكل مختار يقف كتابًا على رف القرآن. */
import React, { useEffect, useState } from 'react';
import { Check, Loader2, Plus, Search, X } from 'lucide-react';
import { SURAHS_META } from '../../utils/quranData';
import { searchQuran, type QuranHit } from '../../utils/quranSearch';
import { PINNED_SURAHS, type QuranFav } from './SurahShelf';

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const plain = (t: string) => t.replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/^سوره\s*/, '').trim();

function Mark({ on, busy }: { on: boolean; busy?: boolean }) {
  return (
    <span aria-hidden="true" className={`shrink-0 w-6 h-6 grid place-items-center rounded-full ${on ? 'bg-[#1F4E37] text-white' : 'bg-[#EFEEEB] dark:bg-[#2A2723]'}`}>
      {busy ? <Loader2 size={13} className="animate-spin" /> : on ? <Check size={13} /> : <Plus size={13} />}
    </span>
  );
}

export function QuranFavPicker({ favs, onSurah, onAyah, onClose }: {
  favs: QuranFav[];
  onSurah: (surah: number) => void;
  /** يضيف الآية أو يزيلها */
  onAyah: (surah: number, ayah: number, on: boolean) => Promise<void> | void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<QuranHit[]>([]);
  const [state, setState] = useState<'' | 'searching' | 'failed'>('');
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const t = q.trim();
  useEffect(() => {
    setHits([]);
    if (t.length < 2) { setState(''); return; }
    const ctl = new AbortController();
    setState('searching');
    const timer = window.setTimeout(() => {
      searchQuran(t, ctl.signal)
        .then((r) => { if (!ctl.signal.aborted) { setHits(r); setState(''); } })
        .catch(() => { if (!ctl.signal.aborted) setState('failed'); });
    }, 380);
    return () => { window.clearTimeout(timer); ctl.abort(); };
  }, [t]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const has = (surah: number, ayah?: number) => favs.some((f) => f.surah === surah && f.ayah === ayah);
  const surahs = SURAHS_META.filter((m) => !t || plain(m.name).includes(plain(t)));
  const saved = favs.filter((f) => f.ayah);
  const ayahRow = (surah: number, ayah: number, text: string) => {
    const on = has(surah, ayah), key = `${surah}:${ayah}`, name = SURAHS_META.find((m) => m.number === surah)?.name;
    return (
      <button key={key} type="button" aria-pressed={on} disabled={busy === key} className="w-full rounded-xl px-3 py-2 flex items-center gap-2 text-right cursor-pointer bg-[#F6F5F2] dark:bg-[#24211D]"
        onClick={async () => { setError(''); setBusy(key); try { await onAyah(surah, ayah, on); } catch { setError('تعذّر جلب الآية، يلزم التحقق من الاتصال.'); } setBusy(''); }}>
        <span className="flex-1 min-w-0">
          <span className="block text-[11px] font-bold">{name} {toAr(ayah)}</span>
          {text && <span className="block font-quran text-[13px] leading-7 line-clamp-2">{text}</span>}
        </span>
        <Mark on={on} busy={busy === key} />
      </button>
    );
  };
  return (
    <div dir="rtl" role="dialog" aria-label="إضافة من القرآن"
      className="aan-add-sheet absolute z-40 top-2 bottom-2 left-3 right-3 md:top-14 md:bottom-3 md:right-auto md:w-[400px] flex flex-col rounded-[22px] overflow-hidden font-tajawal bg-white dark:bg-[#191816] text-[#161513] dark:text-[#F3EFE7] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45)]">
      <div className="shrink-0 flex items-center gap-2 px-4 pt-3 pb-2">
        <h2 className="flex-1 text-[14px] font-bold">إضافة من القرآن</h2>
        <button type="button" onClick={onClose} aria-label="إغلاق" className="w-8 h-8 grid place-items-center rounded-full cursor-pointer"><X size={16} /></button>
      </div>
      <label className="shrink-0 mx-3 mb-2 flex items-center gap-2 rounded-full bg-[#F6F5F2] dark:bg-[#24211D] px-3 h-9">
        <Search size={14} className="opacity-50" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم سورة، أو كلمات من آية، أو 2:255" className="flex-1 min-w-0 bg-transparent text-[13px] focus:outline-none" />
      </label>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 space-y-3">
        {error && <p role="alert" className="text-[11px] text-[#9A2626]">{error}</p>}
        {!t && saved.length > 0 && <div className="space-y-1.5"><p className="text-[11px] opacity-60">آيات على الرف</p>{saved.map((f) => ayahRow(f.surah, f.ayah!, ''))}</div>}
        {surahs.length > 0 && (
          <div className="grid grid-cols-2 gap-1.5">
            {surahs.map((m) => {
              const pinned = PINNED_SURAHS.includes(m.number), on = pinned || has(m.number);
              return (
                <button key={m.number} type="button" aria-pressed={on} disabled={pinned} onClick={() => onSurah(m.number)}
                  className="rounded-xl px-3 h-11 flex items-center gap-2 text-right cursor-pointer disabled:cursor-default disabled:opacity-50 bg-[#F6F5F2] dark:bg-[#24211D]">
                  <span className="flex-1 min-w-0 truncate text-[13px]">{m.name}</span>
                  <Mark on={on} />
                </button>
              );
            })}
          </div>
        )}
        {t.length >= 2 && (
          <div className="space-y-1.5">
            {state === 'searching' && <p className="py-3 grid place-items-center"><Loader2 size={16} className="animate-spin opacity-50" /></p>}
            {state === 'failed' && <p className="text-[11px] text-[#9A2626]">تعذّر البحث في الآيات، يلزم التحقق من الاتصال.</p>}
            {!state && !hits.length && !surahs.length && <p className="py-6 text-center text-[12px] opacity-60">لا نتائج</p>}
            {hits.map((h) => ayahRow(h.surahNumber, h.ayahNumber, h.text))}
          </div>
        )}
      </div>
    </div>
  );
}
