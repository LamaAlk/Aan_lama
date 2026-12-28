/**
 * الذاكرة الصوتية: hearing the passage again and again before reciting it, by one reciter or several,
 * changing the voice with every ayah and/or every round.
 */
import { playAyah } from '../../utils/ayahAudio';
import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Headphones, Loader2, Pause, Play, RotateCcw } from 'lucide-react';
import { AyahItem } from '../types/quran';
import { SURAHS, toArabicDigits } from '../data/surahs';
import { fetchSurahAyahRange } from '../services/quranApi';
import { option, optionIcon, OptionsRow, OptionsTitle, PassageFields } from './KaleemOptions';
import { usePracticeClock } from '../utils/practiceLog';

/** id, name, and the bitrate the sound server really has for him. */
export const VOICES: Array<[string, string, number]> = [
  ['ar.alafasy', 'مشاري العفاسي', 128],
  ['ar.husary', 'محمود خليل الحصري', 128],
  ['ar.minshawi', 'محمد صديق المنشاوي', 128],
  ['ar.abdulbasitmurattal', 'عبد الباسط عبد الصمد', 64],
  ['ar.mahermuaiqly', 'ماهر المعيقلي', 128],
  ['ar.abdurrahmaansudais', 'عبد الرحمن السديس', 64],
  ['ar.saoodshuraym', 'سعود الشريم', 64],
  ['ar.shaatree', 'أبو بكر الشاطري', 128],
  ['ar.hudhaify', 'علي الحذيفي', 128],
  ['ar.ahmedajamy', 'أحمد العجمي', 128],
  ['ar.muhammadayyoub', 'محمد أيوب', 128],
  ['ar.hanirifai', 'هاني الرفاعي', 64],
];

export const PASSAGE_KEY = 'kaleem_passage_v1';
const PREFS_KEY = 'kaleem_memory_prefs_v1';

export function loadPassage(): { surah: number; from: number; to: number } {
  try {
    const p = JSON.parse(localStorage.getItem(PASSAGE_KEY) || 'null');
    if (p?.surah >= 1 && p.surah <= 114 && p.from >= 1 && p.to >= p.from) return p;
  } catch {
    // nothing kept yet
  }
  return { surah: 114, from: 1, to: 6 };
}

function loadPrefs(): { voices: string[]; perAyah: boolean; perRound: boolean } {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    const voices = (p?.voices ?? []).filter((v: string) => VOICES.some((x) => x[0] === v));
    if (voices.length) return { voices, perAyah: !!p.perAyah, perRound: !!p.perRound };
  } catch {
    // nothing kept yet
  }
  return { voices: ['ar.alafasy'], perAyah: false, perRound: false };
}

const save = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window */ }
};

export function VoiceMemoryPanel() {
  const [passage, setPassage] = useState(loadPassage);
  const [prefs, setPrefs] = useState(loadPrefs);
  const [ayahs, setAyahs] = useState<AyahItem[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState({ ayah: 0, round: 0 });
  const [picking, setPicking] = useState(false);
  usePracticeClock('memory', playing);
  const [notice, setNotice] = useState('');

  // one audio element for the whole session: a phone lets it keep playing after the first tap
  const audio = useRef<HTMLAudioElement | null>(null);
  const state = useRef({ ayah: 0, round: 0, playing: false, failures: 0 });
  const live = useRef({ ayahs, prefs });
  live.current = { ayahs, prefs };
  const activeRef = useRef<HTMLSpanElement | null>(null);

  const voiceFor = (ayah: number, round: number) => {
    const { voices, perAyah, perRound } = live.current.prefs;
    const k = (perAyah ? ayah : 0) + (perRound ? round : 0);
    const id = voices[k % voices.length];
    return VOICES.find((v) => v[0] === id) ?? VOICES[0];
  };

  const stop = () => {
    state.current.playing = false;
    setPlaying(false);
    audio.current?.pause();
  };

  const playFrom = (ayah: number, round: number) => {
    const list = live.current.ayahs;
    if (!list.length) return;
    const el = (audio.current ??= new Audio());
    state.current = { ...state.current, ayah, round, playing: true };
    setAt({ ayah, round });
    setPlaying(true);
    const [id, , rate] = voiceFor(ayah, round);
    const next = () => {
      const s = state.current;
      if (!s.playing) return;
      const last = s.ayah + 1 >= live.current.ayahs.length;
      playFrom(last ? 0 : s.ayah + 1, last ? s.round + 1 : s.round);
    };
    el.onended = () => { state.current.failures = 0; setNotice(''); next(); };
    el.onerror = () => {
      state.current.failures += 1;
      setNotice('تعذّر تشغيل هذا الصوت، أتخطاه.');
      if (state.current.failures >= 3) { stop(); setNotice('تعذّر تشغيل الصوت، يلزم التحقق من الاتصال.'); } else next();
    };
    playAyah(el, `https://cdn.islamic.network/quran/audio/${rate}/${id}/${list[ayah].number}.mp3`).catch((e) => {
      if (e?.name === 'NotAllowedError') { stop(); setNotice('يلزم الضغط على تشغيل للسماح بالصوت.'); }
    });
  };

  useEffect(() => {
    let gone = false;
    stop();
    setAt({ ayah: 0, round: 0 });
    state.current = { ayah: 0, round: 0, playing: false, failures: 0 };
    setStatus('loading');
    save(PASSAGE_KEY, passage);
    fetchSurahAyahRange(passage.surah, passage.from, passage.to, [])
      .then((list) => {
        if (gone) return;
        setAyahs(list);
        setStatus(list.length ? 'ready' : 'error');
      })
      .catch(() => !gone && setStatus('error'));
    return () => { gone = true; };
  }, [passage]);

  useEffect(() => stop, []);
  useEffect(() => { activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [at.ayah]);

  const change = (next: Partial<typeof prefs>) => {
    const p = { ...prefs, ...next };
    live.current.prefs = p;
    setPrefs(p);
    save(PREFS_KEY, p);
  };
  const toggleVoice = (id: string) => {
    const has = prefs.voices.includes(id);
    if (has && prefs.voices.length === 1) return;
    change({ voices: has ? prefs.voices.filter((v) => v !== id) : [...prefs.voices, id] });
  };

  const toggle = (on: boolean) => `rounded-md text-[13px] font-semibold cursor-pointer ${on ? 'bg-[#2F6F6A] text-white' : 'bg-[#F1F1F1] dark:bg-[#23201B]'}`;

  return (
    <div dir="rtl" className="flex-1 min-h-0 w-full flex flex-col gap-2 p-2 overflow-hidden bg-[#F1F1F1] dark:bg-[#11100D]">
      <OptionsRow>
        <PassageFields passage={passage} onChange={setPassage} />
        <Headphones aria-hidden="true" className={optionIcon} />
        <button type="button" aria-label="صوت القرّاء" title="صوت القرّاء والتبديل بينهم" onClick={() => setPicking(true)}
          className={`${option} flex-1 sm:flex-none sm:w-[150px] px-2 flex items-center justify-between gap-1`}>
          <span className="truncate">{prefs.voices.length === 1 ? voiceFor(0, 0)[1] : `${toArabicDigits(prefs.voices.length)} قرّاء`}</span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0" strokeWidth={2.75} />
        </button>
      </OptionsRow>
      <OptionsTitle title="الذاكرة الصوتية · الاستماع إلى القارئ مع التكرار" />

      {/* شاشة ظهور السورة */}
      <main className="relative flex-1 min-h-0 rounded-md mushaf-paper flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-9 pt-4 pb-20 flex">
          <div className="max-w-3xl w-full m-auto">
            {status === 'loading' && <Loader2 className="w-6 h-6 animate-spin mx-auto" />}
            {status === 'error' && <p className="text-center text-sm text-[#B91C1C]">تعذّر تحميل الآيات، يلزم التحقق من الاتصال.</p>}
            {status === 'ready' && (
              <div dir="rtl" className="font-quran text-[26px] sm:text-[31px] leading-[2.4] text-center select-none">
                {ayahs.map((a, i) => (
                  <React.Fragment key={a.number}>
                    <span
                      ref={i === at.ayah ? activeRef : undefined}
                      onClick={() => playFrom(i, at.round)}
                      className={`cursor-pointer rounded-md px-1 transition-colors ${i === at.ayah && playing ? 'bg-[#16A34A]/20' : ''}`}
                    >
                      {a.text} ﴿{toArabicDigits(a.numberInSurah)}﴾
                    </span>{' '}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>
        {notice && <p className="absolute top-2 inset-x-3 text-center text-xs text-[#B91C1C]">{notice}</p>}
        {(playing || at.round > 0 || at.ayah > 0) && (
          <p className="absolute bottom-4 right-3 text-[11px] text-[#767B78] max-w-[30%] leading-4">
            الكرة {toArabicDigits(at.round + 1)}<br />{voiceFor(at.ayah, at.round)[1]}
          </p>
        )}
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-2">
          <button
            type="button"
            disabled={status !== 'ready'}
            onClick={() => (playing ? stop() : playFrom(at.ayah, at.round))}
            className="h-11 px-5 rounded-full shadow-lg text-sm font-semibold inline-flex items-center gap-2 text-white bg-[#2F6F6A] cursor-pointer disabled:opacity-40"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{playing ? 'إيقاف مؤقت' : 'استماع'}</span>
          </button>
          <button
            type="button"
            aria-label="من البداية"
            title="من البداية"
            onClick={() => { stop(); state.current.failures = 0; setAt({ ayah: 0, round: 0 }); }}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#23201B] shadow inline-flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </main>

      {picking && (
        <div dir="rtl" role="dialog" aria-modal="true" aria-label="اختيار القرّاء" onClick={() => setPicking(false)} className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[420px] max-h-full overflow-y-auto rounded-md bg-white dark:bg-[#1B1916] p-4 flex flex-col gap-3 shadow-2xl">
            <h2 className="text-base font-bold text-center">اختيار قارئ أو أكثر</h2>
            <div className="grid grid-cols-2 gap-1.5">
              {VOICES.map(([id, name]) => {
                const on = prefs.voices.includes(id);
                return (
                  <button key={id} type="button" aria-pressed={on} onClick={() => toggleVoice(id)} className={`h-10 px-2 text-[12px] inline-flex items-center justify-center gap-1 ${toggle(on)}`}>
                    {on && <Check className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{name}</span>
                  </button>
                );
              })}
            </div>
            {/* التبديل بين القرّاء، ويلزمه قارئان أو أكثر */}
            <div className="grid grid-cols-2 gap-1.5">
              {([['perAyah', 'قارئ مختلف كل آية'], ['perRound', 'قارئ مختلف كل كرة']] as const).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={prefs[key]} disabled={prefs.voices.length < 2} onClick={() => change({ [key]: !prefs[key] })}
                  className={`h-10 disabled:opacity-40 disabled:cursor-default ${toggle(prefs[key])}`}>{label}</button>
              ))}
            </div>
            {prefs.voices.length < 2 && <p className="text-[11px] text-center text-[#767B78]">التبديل يتاح عند اختيار قارئين أو أكثر.</p>}
            <button type="button" onClick={() => setPicking(false)} className="h-10 rounded-md bg-[#1C1917] text-white text-sm font-semibold cursor-pointer">تم</button>
          </div>
        </div>
      )}
    </div>
  );
}
