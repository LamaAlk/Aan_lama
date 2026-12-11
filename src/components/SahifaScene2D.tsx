/**
 * مسطور — the 2D view: shows a 2D scene (the picture) exported from Lama's studio (mas6or.html, «تصدير إلى مسطور»
 * with «ثنائي الأبعاد»).
 *
 * Ways a picture arrives:
 *  1. «استيراد صورة» — pick an image (or drop one here).
 *  2. From the studio: open https://lamaalk.github.io/Aan_lama/?page=mas6or&view=2d with window.open, wait for
 *     { type: 'aan:mas6or-ready' }, then send
 *       win.postMessage({ type: 'aan:scene2d', name: 'اسم المشهد', png: <ArrayBuffer of a PNG> }, 'https://lamaalk.github.io', [png])
 *     The page answers { type: 'aan:scene-received', name }.
 * The last picture is kept on this device (IndexedDB).
 */
import React, { useEffect, useState } from 'react';
import { Upload } from 'lucide-react';

const DB = 'aan-mas6or-2d', STORE = 'scenes', KEY = 'last';
type Saved = { name: string; img: ArrayBuffer; mime: string };
const idb = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function save(v: Saved) {
  const db = await idb();
  await new Promise<void>((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(v, KEY); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
async function load(): Promise<Saved | null> {
  const db = await idb();
  return new Promise((res) => { const r = db.transaction(STORE).objectStore(STORE).get(KEY); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); });
}

export function SahifaScene2D() {
  const [url, setUrl] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const show = (img: ArrayBuffer, mime: string, n: string) => {
    setUrl((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(new Blob([img], { type: mime })); });
    setName(n);
  };
  useEffect(() => { void load().then((v) => { if (v) show(v.img, v.mime, v.name); }).catch(() => undefined); }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const receive = async (img: ArrayBuffer, mime: string, n: string) => {
    setStatus('');
    show(img.slice(0), mime, n);
    try { await save({ name: n, img, mime }); } catch { setStatus('تعذّر حفظ الصورة على الجهاز'); }
  };

  // pictures sent from the studio
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { type?: string; name?: string; png?: ArrayBuffer } | null;
      if (!d || d.type !== 'aan:scene2d' || !(d.png instanceof ArrayBuffer)) return;
      void receive(d.png, 'image/png', d.name || 'مشهد').then(() => (e.source as Window | null)?.postMessage({ type: 'aan:scene-received', name: d.name }, { targetOrigin: e.origin }));
    };
    window.addEventListener('message', onMsg);
    try { window.opener?.postMessage({ type: 'aan:mas6or-ready' }, '*'); } catch { /* no opener */ }
    return () => window.removeEventListener('message', onMsg);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { setStatus('الملف ليس صورة'); return; }
    void f.arrayBuffer().then((b) => receive(b, f.type, f.name.replace(/\.[^.]+$/, '')));
  };

  return (
    <div className="relative flex-1 min-h-0" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}>
      {url && <img src={url} alt={name ? `المشهد: ${name}` : 'المشهد ثنائي الأبعاد'} className="absolute inset-0 w-full h-full object-contain" draggable={false} />}
      <div dir="rtl" className="absolute top-12 right-4 flex items-center gap-2">
        <label className="inline-flex items-center gap-1.5 rounded-full bg-[#161513] text-white px-3 py-1.5 text-xs font-bold cursor-pointer">
          <Upload size={13} /> استيراد صورة
          <input type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {name && <span className="rounded-full bg-white/80 dark:bg-black/40 px-3 py-1 text-xs">{name}</span>}
        {status && <span role="status" className="text-xs text-[#8A857C]">{status}</span>}
      </div>
      {!url && !status && <p dir="rtl" className="absolute inset-x-0 top-1/2 text-center text-sm text-[#8A857C] pointer-events-none">صدّري المشهد ثنائي الأبعاد من الاستديو، أو اسحبي صورة هنا</p>}
    </div>
  );
}
