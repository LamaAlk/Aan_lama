/** PDF.js, loaded only when a PDF is imported or opened (the legacy build also runs on older iPads). */
const CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.2.108/';

export async function openPdf(data: ArrayBuffer) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  // a copy: PDF.js hands the buffer to its worker. The extra files are for scanned pages and rare fonts.
  const doc = await pdfjs.getDocument({
    data: data.slice(0),
    wasmUrl: CDN + 'wasm/',
    cMapUrl: CDN + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: CDN + 'standard_fonts/',
  }).promise;
  return { pdfjs, doc };
}
export type OpenPdf = Awaited<ReturnType<typeof openPdf>>;
