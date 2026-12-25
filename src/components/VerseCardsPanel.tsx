/**
 * Verse cards, one under the other, waiting to be placed on the Ayah Flow:
 * drag a card onto a group, or press + to add it to the last group.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Check, GripVertical, LayoutList, Plus, Search, Heart, BookOpen } from 'lucide-react';
import { SURAHS_META } from '../utils/quranData';
import { QuranHit, searchQuran } from '../utils/quranSearch';
import { LibraryVerseItem } from '../data/libraryData';
import { DraggedVerse, VERSE_DRAG_MIME } from './AyahFlowCanvas';

interface Props {
  verses: LibraryVerseItem[];
  onAdd: (verse: DraggedVerse) => void;
  onOpenClassicView: () => void;
  favoriteSurahs?: number[];
  favoriteIds?: string[];
  onToggleSurah?: (number: number) => void;
  onSaveVerse?: (verse: DraggedVerse) => Promise<void>;
  onToggleSavedVerse?: (id: string) => void;
  /** multi-select (the «+» frame): a picked card shows ✓, and + toggles it */
  isPicked?: (verse: DraggedVerse) => boolean;
}

function toDragged(v: LibraryVerseItem): DraggedVerse | null {
  if (!v.surahNumber || !v.ayahNumber) return null;
  return {
    surahNumber: v.surahNumber,
    ayahNumber: v.ayahNumber,
    surahName: v.surahName || v.surahRef || '',
    text: v.text,
  };
}

export const VerseCardsPanel: React.FC<Props> = ({ verses, onAdd, onOpenClassicView, favoriteSurahs=[], favoriteIds=[], onToggleSurah, onSaveVerse, onToggleSavedVerse, isPicked }) => {
  const pickIcon = (v: DraggedVerse | null, size = 'w-3.5 h-3.5') => v && isPicked?.(v) ? <Check className={size} /> : <Plus className={size} />;
  const [q, setQ] = useState('');
  const [added, setAdded] = useState<string | null>(null);
  // the whole Quran: found by words or by a reference («2:255» / «البقرة 255»)
  const [hits, setHits] = useState<QuranHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saveStatus,setSaveStatus]=useState('');
  const [favoritesOnly,setFavoritesOnly]=useState(false);
  const save=async(v:DraggedVerse)=>{try{setSaveStatus('');await onSaveVerse?.(v);setSaveStatus('حُفظت الآية في محفوظ، دون إضافتها للمسار.')}catch{setSaveStatus('تعذر جلب نص الآية من المصحف. تلزم إعادة المحاولة.')}};
  const normalized=(t:string)=>t.replace(/[ً-ٰٟـ]/g,'').replace(/[أإآٱ]/g,'ا').replace(/^سورة\s*/,'').trim();
  const surahs=SURAHS_META.filter(m=>favoritesOnly?favoriteSurahs.includes(m.number):!!q.trim()&&normalized(m.name).includes(normalized(q)));
  // «إلى آية»: when a number is written, the card adds the run from its verse to that one
  const [toAyah, setToAyah] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) {
      setHits([]);
      setSearching(false);
      setFailed(false);
      return;
    }
    const ctl = new AbortController();
    setSearching(true);
    setFailed(false);
    const timer = window.setTimeout(() => {
      searchQuran(t, ctl.signal)
        .then((r) => {if(!ctl.signal.aborted)setHits(r)})
        .catch((e) => {
          if (e?.name === 'AbortError') return;
          setHits([]);
          setFailed(true);
        })
        .finally(() => !ctl.signal.aborted && setSearching(false));
    }, 380);
    return () => {
      window.clearTimeout(timer);
      ctl.abort();
    };
  }, [q]);

  const addFromQuran = async (h: QuranHit) => {
    const key = `${h.surahNumber}:${h.ayahNumber}`;
    const end = Number(toAyah[key]);
    const max=SURAHS_META.find(m=>m.number===h.surahNumber)?.versesCount??h.ayahNumber;
    const last=Math.min(max,Math.max(h.ayahNumber,Math.floor(end)||h.ayahNumber));
    onAdd({surahNumber:h.surahNumber,ayahNumber:h.ayahNumber,ayahEnd:last>h.ayahNumber?last:undefined,surahName:h.surahName,text:''});
    if (!isPicked) setAdded(`q-${key}`);
    window.setTimeout(() => setAdded((cur) => (cur === `q-${key}` ? null : cur)), 1200);
  };

  const list = useMemo(() => {
    const t = q.trim();
    const available=favoritesOnly?verses.filter(v=>favoriteIds.includes(v.id)||v.id.startsWith('quran-saved-')):verses;
    if (!t) return available;
    return available.filter(
      (v) => v.text.includes(t) || (v.surahRef || '').includes(t) || (v.surahName || '').includes(t) || v.groupLabel.includes(t)
    );
  }, [verses, q, favoritesOnly, favoriteIds]);

  return (
    <section
      aria-label="بطاقات الآيات"
      className="h-full flex flex-col bg-[#FAF9F6]/90 dark:bg-[#191816]/90 border-r border-[#E5E1D8] dark:border-[#2C2A26]"
    >
      <header className="shrink-0 px-3 pt-12 pb-2 space-y-2 border-b border-[#E5E1D8] dark:border-[#2C2A26]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-alexandria font-bold text-[#161513] dark:text-[#F3EFE7]">مكتبة القرآن ({verses.length})</h2>
            <p className="text-[10px] text-[#8A8275]">اسحب البطاقة إلى مجموعة في الفلو، أو اضغط +</p>
          </div>
          <button
            type="button"
            onClick={onOpenClassicView}
            className="h-7 px-2.5 rounded-lg border border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#211F1B] text-[10.5px] font-alexandria text-[#686259] dark:text-[#A69E91] hover:border-[#8B6F47] flex items-center gap-1 cursor-pointer"
          >
            <LayoutList className="w-3 h-3" /> المحفوظات
          </button>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#8A8275] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ابحث في الآيات… أو في القرآن كله (كلمات، أو 2:255)"
            className="w-full h-8 pr-8 pl-2 rounded-lg bg-[#FFFFFF] dark:bg-[#201D1A] border border-[#E5E1D8] dark:border-[#2E2A25] text-xs focus:outline-none focus:border-[#964112]"
          />
        </div>
        <button type="button" aria-pressed={favoritesOnly} onClick={()=>setFavoritesOnly(v=>!v)} className="flex items-center gap-1 border rounded px-2 py-1 text-xs"><Heart size={14} fill={favoritesOnly?'currentColor':'none'}/> المفضلة فقط</button>
        <p role="status" className="text-[10px]">{saveStatus}</p>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
        {surahs.map(m=>{const payload:DraggedVerse={surahNumber:m.number,ayahNumber:1,ayahEnd:m.versesCount,surahName:m.name,text:''};return <article key={m.number} draggable onDragStart={e=>{e.dataTransfer.setData(VERSE_DRAG_MIME,JSON.stringify(payload));e.dataTransfer.effectAllowed='copy'}} className="rounded-lg border p-2 flex items-center gap-2 cursor-grab"><div className="w-12 h-16 bg-neutral-900 text-white rounded-sm border-2 border-double flex items-center justify-center"><BookOpen size={18}/></div><div className="flex-1"><strong className="text-xs">سورة {m.name}</strong><p className="text-[10px]">{m.versesCount} آية</p></div><button type="button" aria-label={'حفظ سورة '+m.name} aria-pressed={favoriteSurahs.includes(m.number)} onClick={()=>onToggleSurah?.(m.number)}><Heart size={17} fill={favoriteSurahs.includes(m.number)?'currentColor':'none'}/></button><button type="button" aria-label="إضافة السورة للمسار" aria-pressed={!!isPicked?.(payload)} onClick={()=>onAdd(payload)}>{pickIcon(payload,'w-4 h-4')}</button></article>})}
        {list.length === 0 ? (
          <div className="text-xs text-center py-8 text-[#8A8275]">لا توجد آيات</div>
        ) : (
          list.map((v) => {
            const dragged = toDragged(v);
            return (
              <article
                key={v.id}
                draggable={Boolean(dragged)}
                onDragStart={(e) => {
                  if (!dragged) return;
                  e.dataTransfer.setData(VERSE_DRAG_MIME, JSON.stringify(dragged));
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                className={`group rounded-xl bg-[#FFFFFF] dark:bg-[#211F1B] border border-[#E5E1D8] dark:border-[#2C2A26] p-2.5 flex items-start gap-2 ${
                  dragged ? 'cursor-grab active:cursor-grabbing hover:border-[#C5A572]' : 'opacity-70'
                }`}
              >
                <GripVertical className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#B5AC9E]" aria-hidden="true" />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="text-[10px] font-alexandria font-bold text-[#964112] dark:text-[#C5A572]">
                    {v.surahRef || v.surahName || v.groupLabel}
                  </div>
                  <p className="font-quran text-[13px] leading-relaxed text-[#161513] dark:text-[#F3EFE7] line-clamp-3">{v.text}</p>
                </div>
                <button type="button" aria-label="حفظ الآية في المفضلة" aria-pressed={favoriteIds.includes(v.id)||v.id.startsWith('quran-saved-')} onClick={()=>onToggleSavedVerse?.(v.id)}><Heart size={16} fill={favoriteIds.includes(v.id)||v.id.startsWith('quran-saved-')?'currentColor':'none'}/></button>
                <button
                  type="button"
                  disabled={!dragged}
                  onClick={() => {
                    if (!dragged) return;
                    onAdd(dragged);
                    if (!isPicked) setAdded(v.id);
                    window.setTimeout(() => setAdded((cur) => (cur === v.id ? null : cur)), 1200);
                  }}
                  aria-label="إضافة للفلو"
                  title={dragged ? 'إضافة لآخر مجموعة في الفلو' : 'هذه الآية بلا رقم سورة/آية'}
                  aria-pressed={!!(dragged && isPicked?.(dragged))}
                  className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center cursor-pointer disabled:cursor-not-allowed ${
                    added === v.id || (dragged && isPicked?.(dragged))
                      ? 'bg-[#1F4E37] text-white'
                      : 'bg-[#EFECE5] dark:bg-[#24211D] text-[#1A1917] dark:text-[#F3EFE7] hover:bg-[#1A1917] hover:text-[#FAF9F6] dark:hover:bg-[#C5A572] dark:hover:text-[#141311]'
                  }`}
                >
                  {pickIcon(dragged)}
                </button>
              </article>
            );
          })
        )}

        {!favoritesOnly && q.trim().length >= 2 && (
          <div className="pt-2 space-y-2">
            <div className="text-[10.5px] font-alexandria font-bold text-[#686259] dark:text-[#A69E91] border-t border-[#E5E1D8] dark:border-[#2C2A26] pt-2">
              من القرآن {searching && <span className="font-normal text-[#8A8275]">… يبحث</span>}
            </div>
            {failed && <div className="text-[11px] text-[#9A2626]">تعذّر الوصول إلى البحث في القرآن، يلزم التحقق من الاتصال.</div>}
            {!searching && !failed && hits.length === 0 && <div className="text-[11px] text-[#8A8275]">ما لقيت آية بهذي الكلمات.</div>}
            {hits.map((h) => {
              const key = `${h.surahNumber}:${h.ayahNumber}`;
              const end=Math.min(SURAHS_META.find(m=>m.number===h.surahNumber)?.versesCount??h.ayahNumber,Math.max(h.ayahNumber,Math.floor(Number(toAyah[key]))||h.ayahNumber));
              const dragged: DraggedVerse = { surahNumber: h.surahNumber, ayahNumber: h.ayahNumber, ayahEnd:end>h.ayahNumber?end:undefined,surahName: h.surahName, text: '' };
              return (
                <article
                  key={key}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(VERSE_DRAG_MIME, JSON.stringify(dragged));
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className="rounded-xl bg-[#FFFFFF] dark:bg-[#211F1B] border border-[#E5E1D8] dark:border-[#2C2A26] p-2.5 flex items-start gap-2 cursor-grab active:cursor-grabbing hover:border-[#C5A572]"
                >
                  <GripVertical className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#B5AC9E]" aria-hidden="true" />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="text-[10px] font-alexandria font-bold text-[#964112] dark:text-[#C5A572]">
                      {h.surahName}: {h.ayahNumber}
                    </div>
                    <p className="font-quran text-[13px] leading-relaxed text-[#161513] dark:text-[#F3EFE7] line-clamp-3">{h.text}</p>
                    <label className="flex items-center gap-1 text-[10px] text-[#8A8275]">
                      <span>الآية لحالها، أو إلى آية</span>
                      <input
                        type="number"
                        min={h.ayahNumber + 1}
                        inputMode="numeric"
                        value={toAyah[key] || ''}
                        onChange={(e) => setToAyah((m) => ({ ...m, [key]: e.target.value }))}
                        aria-label="إلى آية رقم"
                        placeholder="—"
                        className="w-12 h-5 rounded border border-[#E5E1D8] dark:border-[#2E2A25] bg-transparent text-center text-[11px] focus:outline-none focus:border-[#964112]"
                      />
                    </label>
                  </div>
                  <button type="button" aria-label="حفظ الآية أو النطاق في محفوظ" onClick={()=>void save(dragged)}><Heart size={17} fill={favoriteIds.includes('quran-saved-'+key)?'currentColor':'none'}/></button>
                  <button
                    type="button"
                    onClick={() => void addFromQuran(h)}
                    aria-label="إضافة للفلو"
                    title="إضافة لآخر مجموعة في الفلو"
                    aria-pressed={!!isPicked?.(dragged)}
                    className={`w-7 h-7 shrink-0 rounded-lg flex items-center justify-center cursor-pointer ${
                      added === `q-${key}` || isPicked?.(dragged)
                        ? 'bg-[#1F4E37] text-white'
                        : 'bg-[#EFECE5] dark:bg-[#24211D] text-[#1A1917] dark:text-[#F3EFE7] hover:bg-[#1A1917] hover:text-[#FAF9F6] dark:hover:bg-[#C5A572] dark:hover:text-[#141311]'
                    }`}
                  >
                    {pickIcon(dragged)}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
