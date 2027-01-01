/** القراءة بالمايك: ما قُرئ من الصفحة يصير رماديًا. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeArabicWord } from './kaleemAudio';
import { OPENERS, sessionWords, similar, spelled } from './recite';

/**
 * أين وصلت القراءة: عدد كلمات الصفحة التي قُرئت بعد سماع said ابتداءً من from.
 * يُغتفر سقوط كلمتين من التعرف الصوتي، وثلاث كلمات متتالية من أي موضع تنقل المتابعة إليه.
 */
export function follow(words: string[], said: string[], from: number): number {
  const real = words.flatMap((w, i) => (normalizeArabicWord(w) ? [i] : []));
  const heard = said.filter((w) => normalizeArabicWord(w));
  let at = real.findIndex((i) => i >= from);
  if (at < 0) return words.length;
  for (let i = 0; i < heard.length && at < real.length; i++) {
    const bare = normalizeArabicWord(words[real[at]]);
    const letters = OPENERS.has(bare) ? spelled(heard, i, bare) : 0;
    if (letters) { at += 1; i += letters - 1; continue; }
    const step = [0, 1, 2].find((k) => at + k < real.length && similar(heard[i], words[real[at + k]]));
    if (step !== undefined) { at += step + 1; continue; }
    if (i < 2) continue;
    const jump = real.findIndex((_, j) => j + 2 < real.length && [0, 1, 2].every((k) => similar(heard[i - 2 + k], words[real[j + k]])));
    if (jump >= 0) at = jump + 3;
  }
  return at >= real.length ? words.length : real[at - 1] !== undefined ? real[at - 1] + 1 : 0;
}

/** وتيرة القراءة المقاسة بالمايك: كلمات وزمنها. السكوت الطويل والقفز داخل الصفحة لا يُحتسبان. */
export interface Pace { words: number; ms: number }

export function addPace(pace: Pace, words: number, ms: number): Pace {
  if (words <= 0 || words > 15 || ms <= 0 || ms > 10000) return pace;
  return { words: pace.words + words, ms: pace.ms + ms };
}

const PACE_KEY = 'mushaf_mic_pace_v1';
const loadPace = (): Pace => {
  try {
    const p = JSON.parse(localStorage.getItem(PACE_KEY) || '');
    if (p.words > 0 && p.ms > 0) return { words: p.words, ms: p.ms };
  } catch { /* لا قياس بعد */ }
  return { words: 0, ms: 0 };
};

export function useReadAloud(words: string[], pageKey: string, onPageDone: () => void, onProblem: (message: string) => void) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState(0);
  const rec = useRef<any>(null);
  const [pace, setPace] = useState<Pace>(loadPace);
  const lastWordAt = useRef(0);
  useEffect(() => {
    try { localStorage.setItem(PACE_KEY, JSON.stringify(pace)); } catch { /* ignore */ }
  }, [pace]);
  const resetPace = useCallback(() => setPace({ words: 0, ms: 0 }), []);
  const live = useRef({ words, onPageDone, onProblem, heard: 0, from: 0, skip: 0, total: 0, done: false });
  live.current.words = words;
  live.current.onPageDone = onPageDone;
  live.current.onProblem = onProblem;

  const stop = useCallback(() => {
    const r = rec.current;
    rec.current = null;
    lastWordAt.current = 0;
    r?.abort();
    setListening(false);
  }, []);

  const clear = useCallback(() => {
    const l = live.current;
    l.heard = 0; l.from = 0; l.skip = l.total; l.done = false;
    lastWordAt.current = 0;
    setHeard(0);
  }, []);
  useEffect(clear, [pageKey, clear]);
  useEffect(() => stop, [stop]);

  const start = useCallback(() => {
    const w = window as any;
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) return live.current.onProblem('القراءة بالصوت غير متاحة في هذا المتصفح');
    const r = new Rec();
    r.lang = 'ar-SA';
    r.continuous = true;
    r.interimResults = true;
    const fresh = () => { const l = live.current; l.from = l.heard; l.skip = 0; l.total = 0; };
    r.onresult = (event: any) => {
      const l = live.current;
      const said = sessionWords(event.results);
      l.total = said.length;
      if (!l.words.length || l.done) return;
      const at = follow(l.words, said.slice(l.skip), l.from);
      if (at > l.heard) {
        const now = Date.now();
        const words = at - l.heard;
        const ms = lastWordAt.current ? now - lastWordAt.current : 0;
        lastWordAt.current = now;
        setPace((p) => addPace(p, words, ms));
      }
      l.heard = at;
      setHeard(at);
      if (at >= l.words.length) {
        l.done = true;
        window.setTimeout(() => { if (rec.current === r) l.onPageDone(); }, 700);
      }
    };
    r.onerror = (e: any) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      live.current.onProblem(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'المايك يحتاج إذنًا من المتصفح' : 'تعذر التقاط الصوت');
      stop();
    };
    // المتصفح ينهي الجلسة بعد سكوت: تُستأنف ما دام المايك مفتوحًا
    r.onend = () => {
      if (rec.current !== r) return;
      fresh();
      try { r.start(); } catch { stop(); }
    };
    fresh();
    rec.current = r;
    setListening(true);
    try { r.start(); } catch { stop(); }
  }, [stop]);

  return { listening, heard, start, stop, clear, pace, resetPace };
}
