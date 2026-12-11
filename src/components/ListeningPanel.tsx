import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Heart, Pause, Play } from 'lucide-react';
import type { AppState } from '../types';
import { ALL_FLOW_RECITERS, createDefaultAyahFlowState, getAyahAudioUrls, type FlowReciterSpec } from '../data/reciterGroups';
import { SURAHS_META } from '../utils/quranData';

/** Short surahs to hear each reciter on. */
const SAMPLE_SURAHS = [112, 113, 114, 1, 108, 103];
const toAr = (n: number) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** «استماع»: hear a short surah by each reciter, keep the ones you like in order.
 *  The same favourites list drives Ayah Flow, and «في كل قراءة» makes it the reciter order everywhere. */
export function ListeningPanel({ state, onUpdateState }: {
  state: AppState; onUpdateState: (updater: (prev: AppState) => AppState) => void;
}) {
  const playback = (state.ayahFlow || createDefaultAyahFlowState()).playback;
  const favorites = playback.favoriteReciterIds;
  const [sample, setSample] = useState(112);
  const [playing, setPlaying] = useState<{ id: string; ayah: number } | null>(null);
  const [notice, setNotice] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  const run = useRef(0);

  const stop = () => { run.current++; audio.current?.pause(); setPlaying(null); };
  useEffect(() => () => { run.current++; audio.current?.pause(); }, []);

  const playSample = async (reciter: FlowReciterSpec) => {
    if (playing?.id === reciter.id) { stop(); return; }
    stop();
    const token = ++run.current;
    const meta = SURAHS_META.find(s => s.number === sample)!;
    setNotice('');
    for (let ayah = 1; ayah <= meta.versesCount; ayah++) {
      if (token !== run.current) return;
      setPlaying({ id: reciter.id, ayah });
      let played = false;
      for (const url of getAyahAudioUrls(sample, ayah, reciter)) {
        if (token !== run.current) return;
        const el = audio.current ?? (audio.current = new Audio());
        el.src = url;
        el.playbackRate = reciter.playbackRate;
        try {
          await el.play();
          await new Promise<void>((resolve, reject) => { el.onended = () => resolve(); el.onerror = () => reject(Error('audio')); });
          played = true;
          break;
        } catch { /* try the next folder */ }
      }
      if (!played) { if (token === run.current) { setNotice('تعذر تشغيل صوت هذا القارئ الآن.'); setPlaying(null); } return; }
    }
    if (token === run.current) setPlaying(null);
  };

  const update = (patch: Partial<typeof playback>) => onUpdateState(prev => {
    const flow = prev.ayahFlow || createDefaultAyahFlowState();
    return { ...prev, ayahFlow: { ...flow, playback: { ...flow.playback, ...patch } } };
  });
  const toggle = (id: string) => update({ favoriteReciterIds: favorites.includes(id) ? favorites.filter(f => f !== id) : [...favorites, id] });
  const move = (id: string, by: number) => {
    const list = [...favorites], i = list.indexOf(id), j = i + by;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    update({ favoriteReciterIds: list });
  };
  const favoriteSpecs = favorites.map(id => ALL_FLOW_RECITERS.find(r => r.id === id)).filter((r): r is FlowReciterSpec => !!r);

  const row = (r: FlowReciterSpec, ordered?: number) => (
    <li key={r.id} className="flex items-center gap-2 rounded-xl bg-white dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] px-3 py-2">
      <button type="button" onClick={() => void playSample(r)} aria-label={(playing?.id === r.id ? 'إيقاف ' : 'استماع إلى ') + r.nameAr}
        className="w-9 h-9 shrink-0 rounded-full grid place-items-center bg-[#1A1917] text-[#FAF9F6] dark:bg-[#C5A572] dark:text-[#141311]">
        {playing?.id === r.id ? <Pause size={15} /> : <Play size={15} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-alexandria font-medium truncate">{ordered != null && <span className="opacity-60">{toAr(ordered + 1)}. </span>}{r.nameAr}</p>
        <p className="text-[11px] text-[#686259] dark:text-[#A69E91]">
          {r.styleLabelAr}{playing?.id === r.id && ` · الآية ${toAr(playing.ayah)}`}
        </p>
      </div>
      {ordered != null && <>
        <button type="button" aria-label={'رفع ' + r.nameAr} disabled={ordered === 0} onClick={() => move(r.id, -1)} className="p-1.5 disabled:opacity-25"><ChevronUp size={16} /></button>
        <button type="button" aria-label={'إنزال ' + r.nameAr} disabled={ordered === favoriteSpecs.length - 1} onClick={() => move(r.id, 1)} className="p-1.5 disabled:opacity-25"><ChevronDown size={16} /></button>
      </>}
      <button type="button" aria-pressed={favorites.includes(r.id)} aria-label={(favorites.includes(r.id) ? 'إزالة ' : 'إضافة ') + r.nameAr + ' للمفضلين'}
        onClick={() => toggle(r.id)} className="p-1.5 text-[#964112] dark:text-[#D48A5A]">
        <Heart size={17} fill={favorites.includes(r.id) ? 'currentColor' : 'none'} />
      </button>
    </li>
  );

  return (
    <div className="space-y-5 pb-16">
      <section className="space-y-2">
        <h2 className="text-sm font-alexandria font-semibold">استمعي إلى عيّنة</h2>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="سورة العيّنة">
          {SAMPLE_SURAHS.map(n => <button key={n} type="button" aria-pressed={sample === n}
            onClick={() => { stop(); setSample(n); }}
            className={'rounded-full px-3 py-1.5 text-xs border ' + (sample === n ? 'bg-[#1A1917] text-[#FAF9F6] border-transparent dark:bg-[#C5A572] dark:text-[#141311]' : 'border-[#E5E1D8] dark:border-[#2C2A26]')}>
            {SURAHS_META.find(s => s.number === n)?.name}</button>)}
        </div>
        {notice && <p role="status" className="text-xs text-[#B42318]">{notice}</p>}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-alexandria font-semibold">قرّائي المفضلون ({toAr(favoriteSpecs.length)})</h2>
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={playback.activeGroup === 'favorites'} disabled={!favoriteSpecs.length}
              onChange={e => update({ activeGroup: e.target.checked ? 'favorites' : 'reverent' })} />
            في كل قراءة، بهذا الترتيب
          </label>
        </div>
        {favoriteSpecs.length
          ? <ul className="space-y-1.5">{favoriteSpecs.map((r, i) => row(r, i))}</ul>
          : <p className="text-xs text-[#686259] dark:text-[#A69E91]">اضغطي القلب بجوار القارئ لإضافته، ثم رتّبيهم بالأسهم.</p>}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-alexandria font-semibold">كل القرّاء</h2>
        <ul className="space-y-1.5">{ALL_FLOW_RECITERS.filter(r => !favorites.includes(r.id)).map(r => row(r))}</ul>
      </section>
    </div>
  );
}
