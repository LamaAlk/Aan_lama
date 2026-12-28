/**
 * «تجربة المستخدم»: نسخة للتصوير على الرابط ?demo. تُستورد قبل أي ملف آخر.
 * زر «ابدأ بصوتي» يحرّك القراءة وحدها، بلا مايك ولا صوت. وكل ما يتغير فيها يبقى في الذاكرة
 * ولا يُحفظ، فلا تختلط بحساب لمى ولا بإحصائياتها.
 */
type Store = { data: Map<string, string>; windows: Set<Window> };
type DemoWindow = Window & { aanDemo?: Store };

const inherited = (): Store | null => {
  let w: Window = window;
  while (w.parent !== w) {
    w = w.parent;
    try { const s = (w as DemoWindow).aanDemo; if (s) return s; } catch { return null; }
  }
  return null;
};

const shared = inherited();
export const isDemo = !!shared || new URLSearchParams(window.location.search).has('demo');

/** كلمات الآية المطلوبة من التعرف الصوتي الوهمي، كلمةً في كل نداء */
let feed: () => string | undefined = () => undefined;
export const setDemoFeed = (next: () => string | undefined) => { feed = next; };

/** زمن نطق الكلمة بقراءة عادية، على قدر حروفها */
export const wordMs = (word: string) =>
  200 + 75 * (word.match(/[\u0621-\u064A\u0670\u0671]/g)?.length ?? 1) + (/[\u0653]/.test(word) ? 260 : 0);

/** يحرّك الكلمات بالتتابع من الموضع from، ويرجع ما يوقفها */
export function playWords(words: string[], from: number, onWord: (read: number, ms: number) => void, onDone: () => void, wait = 500) {
  let timer = 0;
  const step = (i: number) => {
    if (i >= words.length) { onDone(); return; }
    const ms = wordMs(words[i]);
    onWord(i + 1, ms);
    timer = window.setTimeout(() => step(i + 1), ms);
  };
  timer = window.setTimeout(() => step(from), wait);
  return () => window.clearTimeout(timer);
}

if (isDemo) {
  const store: Store = shared ?? { data: new Map(), windows: new Set() };
  if (!shared) {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)!;
        // جلسة الدخول لا تُنسخ: تجديدها هنا يخرج الحساب من الموقع الأصلي
        if (k !== 'raqim-auth' && !k.startsWith('sb-')) store.data.set(k, localStorage.getItem(k) ?? '');
      }
    } catch { /* private window */ }
    store.data.set('kaleem_intro_v1', '1');
  }
  (window as DemoWindow).aanDemo = store;
  store.windows.add(window);
  const changed = (key: string | null, newValue: string | null) => store.windows.forEach((w) => {
    if (w === window) return;
    try { w.dispatchEvent(new StorageEvent('storage', { key, newValue })); } catch { store.windows.delete(w); }
  });
  const memory: Storage = {
    get length() { return store.data.size; },
    key: (i) => [...store.data.keys()][i] ?? null,
    getItem: (k) => store.data.get(String(k)) ?? null,
    setItem: (k, v) => { store.data.set(String(k), String(v)); changed(String(k), String(v)); },
    removeItem: (k) => { store.data.delete(String(k)); changed(String(k), null); },
    clear: () => { store.data.clear(); changed(null, null); },
  };
  Object.defineProperty(window, 'localStorage', { configurable: true, value: memory });
  document.title = 'تجربة المستخدم';

  // الاختبارات وأنماط الصوت تعمل كما هي، لكن الكلمات تأتي من نص الآية نفسها
  class DemoSpeech {
    onresult: ((e: unknown) => void) | null = null;
    onend: (() => void) | null = null;
    private timer = 0;
    private said: string[] = [];
    start() {
      this.said = [];
      const next = () => {
        const word = feed();
        if (!word) { this.timer = window.setTimeout(next, 300); return; }
        this.timer = window.setTimeout(() => {
          this.said.push(word);
          this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: this.said.join(' ') }], { isFinal: true })] });
          next();
        }, wordMs(word));
      };
      this.timer = window.setTimeout(next, 500);
    }
    stop() { window.clearTimeout(this.timer); window.setTimeout(() => this.onend?.(), 0); }
    abort() { window.clearTimeout(this.timer); }
  }
  Object.assign(window, { SpeechRecognition: DemoSpeech, webkitSpeechRecognition: DemoSpeech });
}
