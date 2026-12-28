/**
 * «تجربة المستخدم» (زر مؤقت للمى فوق الجوال): حين يطلب كليم القراءة بالصوت يُتجاوز المايك،
 * وتمر كلمات الآية نفسها بالتتابع كأنها قُرئت. ملفات القراءة الصوتية نفسها لا تتغير:
 * يُستبدل التعرف الصوتي في نافذة المصحف ما دام الزر مفعّلًا، ويرجع عند إيقافه.
 */
const WORD_MS = 450;
/** بين تكرار وتكرار، لتبقى آخر كلمة ملوّنة قبل بدء التالي */
const PASS_MS = 900;

type Win = Window & typeof globalThis & Record<string, any>;
/** نافذة الإطار تبقى الكائن نفسه بعد إعادة تحميلها، فالعلامة على الصنف المركّب فيها */
const undo = new Map<Win, () => void>();
const spoken = (w?: string) => !!w && /[\u0621-\u064A]/.test(w);

/** الكلمة المطلوبة الآن على الشاشة: من الاختبار (data-recite)، أو من الآية التي عليها التركيز */
function nextWord(doc: Document, said: number): { word?: string; lastOfPass: boolean } {
  const test = doc.querySelector<HTMLElement>('[data-recite]');
  if (test) {
    const words = (test.dataset.recite || '').split(' ');
    let at = Number(test.dataset.at);
    while (at < words.length && !spoken(words[at])) at += 1;
    return { word: words[at], lastOfPass: false };
  }
  const words = [...doc.querySelectorAll('[data-focus] [data-word]')].map((e) => e.textContent || '').filter(spoken);
  return { word: words[said % (words.length || 1)], lastOfPass: (said + 1) % (words.length || 1) === 0 };
}

function install(w: Win) {
  class Passing {
    static aanPassing = true;
    onresult: ((e: unknown) => void) | null = null;
    onend: (() => void) | null = null;
    private timer = 0;
    private said: string[] = [];
    start() {
      this.said = [];
      const step = () => {
        const { word, lastOfPass } = nextWord(w.document, this.said.length);
        this.timer = w.setTimeout(step, WORD_MS + (word && lastOfPass ? PASS_MS : 0));
        if (!word) return;
        this.said.push(word);
        this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: this.said.join(' ') }], { isFinal: true })] });
      };
      w.clearTimeout(this.timer);
      this.timer = w.setTimeout(step, WORD_MS);
    }
    stop() { w.clearTimeout(this.timer); w.setTimeout(() => this.onend?.(), 0); }
    abort() { w.clearTimeout(this.timer); }
  }
  const before = { a: w.SpeechRecognition, b: w.webkitSpeechRecognition };
  const media = w.navigator.mediaDevices, realMedia = media?.getUserMedia;
  w.SpeechRecognition = Passing;
  w.webkitSpeechRecognition = Passing;
  // مقياس الصوت في الاختبارات يأخذ صوتًا ساكنًا، فلا يُفتح المايك
  if (media) media.getUserMedia = async () => new w.AudioContext().createMediaStreamDestination().stream;
  undo.set(w, () => {
    w.SpeechRecognition = before.a;
    w.webkitSpeechRecognition = before.b;
    if (media) media.getUserMedia = realMedia;
  });
}

let watching = 0;
/** يفعّل التجاوز أو يوقفه في المصحف المعروض داخل إطار الجوال */
export function setVoiceBypass(frame: HTMLIFrameElement, on: boolean) {
  window.clearInterval(watching);
  if (!on) {
    undo.forEach((back) => { try { back(); } catch { /* أُغلقت النافذة */ } });
    undo.clear();
    return;
  }
  // المصحف يُحمَّل عند فتحه أول مرة، ويُعاد تحميله مع تحديث الصفحة
  const look = () => {
    const mushaf = frame.contentDocument?.querySelector<HTMLIFrameElement>('iframe[data-mushaf-section]')?.contentWindow as Win | null | undefined;
    if (mushaf && !mushaf.SpeechRecognition?.aanPassing) install(mushaf);
  };
  look();
  watching = window.setInterval(look, 300);
}
