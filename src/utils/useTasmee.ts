import { useCallback, useEffect, useRef, useState } from 'react';
import { arabicWords, isSameWord, normalizeArabic } from './arabicMatch';

/** One word of the open pages, in reading order. */
export type TasmeeWord = { key: string; text: string; surah: number; ayah: number; position: number; page: number };
/** hidden: not said yet · late: you paused on it (orange slot) · prompted: the reciter said it for you, repeat it ·
 *  shown: said · helped: said after the reciter's help · missed: skipped over */
export type WordState = 'hidden' | 'late' | 'prompted' | 'shown' | 'helped' | 'missed';
export type TasmeeStatus = 'idle' | 'listening' | 'unsupported' | 'denied' | 'error' | 'done';
export type TasmeeReport = {
  total: number; shown: number; late: number; helped: number; missed: number;
  seconds: number; wordsPerMinute: number; memorization: number; fluency: number;
  trouble: { text: string; surah: number; ayah: number; state: WordState }[];
};

const LATE_AFTER = 2500, PROMPT_AFTER = 5000, LOOKAHEAD = 2;
const wordAudio = (w: TasmeeWord) =>
  `https://audio.qurancdn.com/wbw/${String(w.surah).padStart(3, '0')}_${String(w.ayah).padStart(3, '0')}_${String(w.position).padStart(3, '0')}.mp3`;

type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const recognitionClass = () => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const tasmeeSupported = () => typeof window !== 'undefined' && !!recognitionClass();

/** Voice recitation (تسميع): words appear only once you say them. */
export function useTasmee(words: TasmeeWord[]) {
  const [states, setStates] = useState<Record<string, WordState>>({});
  const [status, setStatus] = useState<TasmeeStatus>('idle');
  const [report, setReport] = useState<TasmeeReport | null>(null);
  const [prompting, setPrompting] = useState(false);
  const live = useRef({
    states: {} as Record<string, WordState>, cursor: 0, consumed: new Map<number, number>(),
    lastProgress: 0, startedAt: 0, everLate: new Set<string>(), helped: new Set<string>(),
    prompting: false, muteUntil: 0, listening: false, recognition: null as Recognition | null,
    audio: null as HTMLAudioElement | null, norms: [] as string[],
  });
  const wordsRef = useRef(words);
  wordsRef.current = words;

  const publish = () => setStates({ ...live.current.states });

  const finish = useCallback(() => {
    const L = live.current, list = wordsRef.current;
    L.listening = false;
    L.recognition?.abort();
    L.audio?.pause();
    const count = (s: WordState) => list.filter(w => L.states[w.key] === s).length;
    const shownClean = list.filter(w => L.states[w.key] === 'shown' && !L.everLate.has(w.key)).length;
    const late = list.filter(w => L.states[w.key] === 'shown' && L.everLate.has(w.key)).length;
    const helped = count('helped') + count('prompted');
    const missed = count('missed') + count('hidden') + count('late');
    const seconds = Math.max(1, (Date.now() - L.startedAt) / 1000);
    const said = shownClean + late + helped;
    const memorization = Math.round(100 * (shownClean + .7 * late + .25 * count('helped')) / Math.max(1, list.length));
    // fluency: steady pace without long stops — a first, rough measure while the trained version is prepared
    const pauses = L.everLate.size;
    const fluency = Math.max(0, Math.min(100, Math.round(100 - 100 * pauses / Math.max(1, said) - (helped * 4))));
    setReport({
      total: list.length, shown: shownClean, late, helped, missed, seconds,
      wordsPerMinute: Math.round(said / (seconds / 60)), memorization, fluency,
      trouble: list.filter(w => L.states[w.key] !== 'shown' || L.everLate.has(w.key))
        .map(w => ({ text: w.text, surah: w.surah, ayah: w.ayah, state: L.everLate.has(w.key) && L.states[w.key] === 'shown' ? 'late' : L.states[w.key] ?? 'hidden' })),
    });
    setStatus('done');
    publish();
  }, []);

  const advanceTo = (index: number, kind: 'match') => {
    const L = live.current, list = wordsRef.current;
    for (let i = L.cursor; i < index; i++) L.states[list[i].key] = 'missed';
    const w = list[index];
    if (kind === 'match') L.states[w.key] = L.helped.has(w.key) ? 'helped' : 'shown';
    L.cursor = index + 1;
    L.lastProgress = Date.now();
    if (L.cursor >= list.length) finish();
  };

  /** Match newly heard words against the next expected words; a heard word may skip up to two expected words. */
  const hear = (tokens: string[], final: boolean, from: number) => {
    const L = live.current;
    let used = from;
    for (let t = from; t < tokens.length && L.listening; t++) {
      const token = tokens[t];
      let matched = -1;
      for (let k = 0; k <= LOOKAHEAD && L.cursor + k < L.norms.length; k++) {
        if (isSameWord(token, L.norms[L.cursor + k])) { matched = L.cursor + k; break; }
      }
      if (matched >= 0) { advanceTo(matched, 'match'); used = t + 1; continue; }
      // the last word of an unfinished phrase may still be changing: wait for more before discarding it
      if (!final && t === tokens.length - 1) break;
      used = t + 1;
    }
    return used;
  };

  const prompt = async () => {
    const L = live.current, list = wordsRef.current;
    const next = list.slice(L.cursor, L.cursor + 2);
    if (!next.length || L.prompting) return;
    L.prompting = true; setPrompting(true);
    for (const w of next) { L.states[w.key] = 'prompted'; L.helped.add(w.key); }
    publish();
    const el = L.audio ?? (L.audio = new Audio());
    for (const w of next) {
      if (!L.listening) break;
      el.src = wordAudio(w);
      L.muteUntil = Infinity;
      try {
        await el.play();
        await new Promise<void>(resolve => { el.onended = () => resolve(); el.onerror = () => resolve(); });
      } catch { /* no audio: the words stay shown in orange to repeat */ }
    }
    L.muteUntil = Date.now() + 400; // ignore the tail of the reciter's voice picked up by the microphone
    L.lastProgress = Date.now();
    L.consumed.clear();
    L.prompting = false; setPrompting(false);
  };

  useEffect(() => {
    if (status !== 'listening') return;
    const timer = window.setInterval(() => {
      const L = live.current, list = wordsRef.current;
      if (!L.listening || L.prompting || L.cursor >= list.length) return;
      const idle = Date.now() - L.lastProgress, w = list[L.cursor];
      if (idle > PROMPT_AFTER) void prompt();
      else if (idle > LATE_AFTER && L.states[w.key] === 'hidden') { L.states[w.key] = 'late'; L.everLate.add(w.key); publish(); }
    }, 200);
    return () => window.clearInterval(timer);
  }, [status]);

  const start = useCallback(() => {
    const Klass = recognitionClass();
    if (!Klass) { setStatus('unsupported'); return; }
    const L = live.current, list = wordsRef.current;
    L.states = Object.fromEntries(list.map(w => [w.key, 'hidden' as WordState]));
    L.norms = list.map(w => normalizeArabic(w.text).replace(/\s+/g, ''));
    L.cursor = 0; L.consumed.clear(); L.everLate.clear(); L.helped.clear();
    L.startedAt = L.lastProgress = Date.now(); L.muteUntil = 0; L.listening = true;
    setReport(null); publish();
    const rec = new Klass();
    rec.lang = 'ar-SA'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    rec.onresult = e => {
      if (Date.now() < L.muteUntil) return;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        const tokens = arabicWords(result[0].transcript);
        const used = hear(tokens, result.isFinal, Math.min(L.consumed.get(i) ?? 0, tokens.length));
        if (result.isFinal) L.consumed.delete(i); else L.consumed.set(i, used);
      }
      publish();
    };
    rec.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { L.listening = false; setStatus('denied'); }
      else if (e.error !== 'no-speech' && e.error !== 'aborted') { L.listening = false; setStatus('error'); }
    };
    // browsers end recognition after a silence: start again while the recitation is still going
    rec.onend = () => { if (L.listening) { L.consumed.clear(); try { rec.start(); } catch { /* already starting */ } } };
    L.recognition = rec;
    try { rec.start(); setStatus('listening'); } catch { setStatus('error'); }
  }, []);

  const stop = useCallback(() => { if (live.current.listening) finish(); }, [finish]);
  const reset = useCallback(() => {
    const L = live.current;
    L.listening = false; L.recognition?.abort(); L.audio?.pause();
    L.states = {}; setStates({}); setReport(null); setStatus('idle');
  }, []);
  useEffect(() => () => { const L = live.current; L.listening = false; L.recognition?.abort(); L.audio?.pause(); }, []);

  return { states, status, report, prompting, start, stop, reset };
}
