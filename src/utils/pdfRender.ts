/**
 * PDF reading for the summaries (الملخصات). pdf.js is loaded on first use from cdnjs, so the app
 * itself stays the same size for everyone who never opens a PDF.
 */
const PDFJS_VERSION = '4.4.168';
const BASE = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}`;

export interface PdfPage { width: number; height: number; render: (canvas: HTMLCanvasElement, cssWidth: number) => Promise<void> }
export interface PdfDoc { pages: number; page: (n: number) => Promise<PdfPage>; destroy: () => void }

let lib: Promise<any> | null = null;
function pdfjs(): Promise<any> {
  if (!lib) {
    lib = import(/* @vite-ignore */ `${BASE}/pdf.min.mjs`).then((mod: any) => {
      mod.GlobalWorkerOptions.workerSrc = `${BASE}/pdf.worker.min.mjs`;
      return mod;
    }).catch((err: unknown) => {
      lib = null;
      throw err;
    });
  }
  return lib;
}

export async function openPdf(bytes: ArrayBuffer): Promise<PdfDoc> {
  const mod = await pdfjs();
  const doc = await mod.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
  return {
    pages: doc.numPages as number,
    destroy: () => { void doc.destroy(); },
    page: async (n: number) => {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      let task: { cancel: () => void } | null = null;
      return {
        width: base.width,
        height: base.height,
        render: async (canvas: HTMLCanvasElement, cssWidth: number) => {
          task?.cancel();
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          const scale = Math.min(2.4, (cssWidth * dpr) / base.width);
          const viewport = page.getViewport({ scale });
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const run = page.render({ canvasContext: ctx, viewport });
          task = run;
          try { await run.promise; } catch { /* cancelled by a newer render */ }
        },
      };
    },
  };
}
