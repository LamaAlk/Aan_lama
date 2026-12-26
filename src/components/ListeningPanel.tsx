import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { GripVertical, Heart, Pause, Volume1, Volume2, VolumeX, X } from 'lucide-react';
import type { AppState } from '../types';
import { ALL_FLOW_RECITERS, createDefaultAyahFlowState, getAyahAudioUrls, type FlowReciterSpec } from '../data/reciterGroups';

const toAr = (n: number) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
/** The sample: the first verse of al-Ikhlas. */
const SAMPLE_SURAH = 112;
const SAMPLE_AYAH = 1;

/** «القرّاء» — one button (the headphones): the volume, the favourites in order (drag to reorder),
 *  and every reciter; a tap on a reciter plays a short sample of his voice.
 *  The same favourites list drives ذكر فلو, and «في كل قراءة» makes it the reciter order everywhere. */
export function ListeningPanel({ state, onUpdateState, onClose }: {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  onClose: () => void;
}) {
  const playback = (state.ayahFlow || createDefaultAyahFlowState()).playback;
  const favorites = playback.favoriteReciterIds;
  const volume = playback.volume ?? 1;
  const [playing, setPlaying] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  const run = useRef(0);

  const stop = () => { run.current++; audio.current?.pause(); setPlaying(null); };
  useEffect(() => () => { run.current++; audio.current?.pause(); }, []);
  useEffect(() => { if (audio.current) audio.current.volume = volume; }, [volume]);

  const playSample = async (reciter: FlowReciterSpec) => {
    if (playing === reciter.id) { stop(); return; }
    stop();
    const token = ++run.current;
    setNotice('');
    setPlaying(reciter.id);
    for (const url of getAyahAudioUrls(SAMPLE_SURAH, SAMPLE_AYAH, reciter)) {
      if (token !== run.current) return;
      const el = audio.current ?? (audio.current = new Audio());
      el.src = url;
      el.volume = volume;
      el.playbackRate = reciter.playbackRate;
      try {
        await el.play();
        await new Promise<void>((resolve, reject) => { el.onended = () => resolve(); el.onerror = () => reject(Error('audio')); });
        if (token === run.current) setPlaying(null);
        return;
      } catch { /* try the next folder */ }
    }
    if (token === run.current) { setNotice('تعذر تشغيل صوت هذا القارئ الآن.'); setPlaying(null); }
  };

  const update = (patch: Partial<typeof playback>) => onUpdateState(prev => {
    const flow = prev.ayahFlow || createDefaultAyahFlowState();
    return { ...prev, ayahFlow: { ...flow, playback: { ...flow.playback, ...patch } } };
  });
  const toggle = (id: string) => update({ favoriteReciterIds: favorites.includes(id) ? favorites.filter(f => f !== id) : [...favorites, id] });
  const favoriteSpecs = favorites.map(id => ALL_FLOW_RECITERS.find(r => r.id === id)).filter((r): r is FlowReciterSpec => !!r);

  // drag to reorder the favourites (mouse and touch)
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const startDrag = (e: ReactPointerEvent, from: number) => {
    e.preventDefault();
    const d = { from, over: from };
    setDrag(d);
    const move = (ev: PointerEvent) => {
      const el = document.elementsFromPoint(ev.clientX, ev.clientY).find(x => (x as HTMLElement).dataset?.favIndex) as HTMLElement | undefined;
      if (el) { d.over = Number(el.dataset.favIndex); setDrag({ ...d }); }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (d.over !== d.from) {
        const list = [...favorites];
        const [m] = list.splice(d.from, 1);
        list.splice(d.over, 0, m);
        update({ favoriteReciterIds: list });
      }
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const row = (r: FlowReciterSpec, ordered?: number) => (
    <li key={r.id} data-fav-index={ordered}
      className={`flex items-center gap-1.5 rounded-xl border px-1.5 py-1.5 transition-colors text-[#161513] dark:text-[#F3EFE7] ${
        playing === r.id ? 'border-[#165645] bg-[#165645]/5' : 'border-[#E5E1D8] dark:border-[#2C2A26] bg-white dark:bg-[#191816]'
      } ${drag && ordered === drag.from ? 'opacity-40' : ''} ${drag && ordered === drag.over && drag.over !== drag.from ? 'ring-2 ring-[#5B85CF]' : ''}`}>
      {ordered != null && (
        <span onPointerDown={e => startDrag(e, ordered)} aria-label={'السحب لترتيب ' + r.nameAr} title="السحب للترتيب"
          className="p-1 text-[#A39E95] cursor-grab active:cursor-grabbing touch-none"><GripVertical size={14} /></span>
      )}
      <button type="button" onClick={() => void playSample(r)} aria-label={(playing === r.id ? 'إيقاف ' : 'عيّنة من صوت ') + r.nameAr}
        className="min-w-0 flex-1 text-right cursor-pointer">
        <p className="text-[13px] font-medium truncate">{ordered != null && <span className="opacity-60">{toAr(ordered + 1)}. </span>}{r.nameAr}</p>
        <p className="text-[10px] text-[#686259] dark:text-[#A69E91] truncate">{playing === r.id ? 'يُسمِعك عيّنة…' : r.styleLabelAr}</p>
      </button>
      {playing === r.id && <Pause size={13} className="shrink-0 text-[#165645]" />}
      <button type="button" aria-pressed={favorites.includes(r.id)} aria-label={(favorites.includes(r.id) ? 'إزالة ' : 'إضافة ') + r.nameAr + ' للمفضلين'}
        onClick={() => toggle(r.id)} className="p-1 text-[#964112] dark:text-[#D48A5A] cursor-pointer">
        <Heart size={15} fill={favorites.includes(r.id) ? 'currentColor' : 'none'} />
      </button>
    </li>
  );

  const VolIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  return (
    <div dir="rtl" role="dialog" aria-label="القرّاء"
      className="fixed z-[60] left-14 top-14 bottom-4 w-[320px] flex flex-col rounded-[20px] bg-[#FAF9F6] dark:bg-[#141311] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.35)] overflow-hidden">
      <div className="flex items-center justify-between px-3 pt-3">
        <h2 className="text-sm font-bold">القرّاء</h2>
        <button type="button" onClick={() => { stop(); onClose(); }} aria-label="إغلاق" className="w-7 h-7 grid place-items-center rounded-full text-[#8A857C] hover:bg-[#EFECE5] dark:hover:bg-[#24211D] cursor-pointer"><X size={14} /></button>
      </div>
      <label className="flex items-center gap-2 px-3 py-2">
        <VolIcon size={16} className="shrink-0 text-[#686259]" />
        <input type="range" min={0} max={1} step={0.05} value={volume} aria-label="ارتفاع الصوت"
          onChange={e => update({ volume: Number(e.target.value) })} className="flex-1 accent-[#165645]" />
        <span className="w-9 text-left text-[11px] tabular-nums">{toAr(Math.round(volume * 100))}٪</span>
      </label>
      {notice && <p role="status" className="px-3 text-[11px] text-[#B42318]">{notice}</p>}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-3 space-y-3">
        <section className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold">المفضلون ({toAr(favoriteSpecs.length)})</h3>
            <label className="flex items-center gap-1 text-[11px]">
              <input type="checkbox" checked={playback.activeGroup === 'favorites'} disabled={!favoriteSpecs.length}
                onChange={e => update({ activeGroup: e.target.checked ? 'favorites' : 'reverent' })} />
              في كل قراءة بهذا الترتيب
            </label>
          </div>
          {favoriteSpecs.length
            ? <ul className="space-y-1">{favoriteSpecs.map((r, i) => row(r, i))}</ul>
            : <p className="text-[11px] text-[#686259] dark:text-[#A69E91]">الضغط على القلب بجوار القارئ لإضافته، ثم الترتيب بالسحب.</p>}
        </section>
        <section className="space-y-1.5">
          <h3 className="text-xs font-bold">كل القرّاء</h3>
          <p className="text-[10px] text-[#8A857C]">الضغط على القارئ لسماع عيّنة من صوته.</p>
          <ul className="space-y-1">{ALL_FLOW_RECITERS.filter(r => !favorites.includes(r.id)).map(r => row(r))}</ul>
        </section>
      </div>
    </div>
  );
}
