// تتبّع تحميل عناصر المشهد لصفحة التحميل (نسبة مئوية حقيقية لا تقديرية).
// كل مهمة تُعدّ منتهية بعد أن تُنفَّذ معالجتها (setTimeout يأتي بعد سلاسل then المتزامنة).

type Listener = (done: number, total: number) => void;

let total = 0;
let done = 0;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((l) => l(done, total));
}

export function trackLoad(): () => void {
  total++;
  emit();
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    setTimeout(() => {
      done++;
      emit();
    }, 0);
  };
}

export function trackPromise<T>(p: Promise<T>): Promise<T> {
  const end = trackLoad();
  p.then(end, end);
  return p;
}

export function onLoadProgress(l: Listener): () => void {
  listeners.add(l);
  l(done, total);
  return () => {
    listeners.delete(l);
  };
}
