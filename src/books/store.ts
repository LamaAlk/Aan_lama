/** «الكتب والدفاتر» — kept on this device (IndexedDB): the list, the PDF files and what is drawn on each page. */
import type { Shape, Pt } from './shapes';

export type PaperKind = 'lines' | 'grid' | 'dots' | 'blank';
export interface BookMeta {
  id: string;
  kind: 'pdf' | 'notebook';
  title: string;
  createdAt: number;
  pages: number;
  lastPage: number;
  paper?: PaperKind;
  /** First page of a PDF, small. */
  thumb?: string;
}
export type PenKind = 'pen' | 'pencil' | 'brush' | 'marker';
/** Page coordinates: the page is 1000 units wide. */
export type Item =
  | { id: string; t: 'stroke'; pen: PenKind; color: string; w: number; pts: Pt[] }
  | { id: string; t: 'shape'; color: string; w: number; shape: Shape }
  | { id: string; t: 'note'; x: number; y: number; color: string; text: string }
  | { id: string; t: 'hl'; color: string; rects: Array<[number, number, number, number]> };

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let opening: Promise<IDBDatabase> | null = null;
const db = () =>
  (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('AAN_BOOKS', 1);
    req.onupgradeneeded = () => ['meta', 'files', 'marks'].forEach((s) => req.result.createObjectStore(s));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = null;
      reject(req.error);
    };
  }));

async function run<T>(store: string, mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = act(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result as T);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const listBooks = async () =>
  (await run<BookMeta[]>('meta', 'readonly', (s) => s.getAll())).sort((a, b) => b.createdAt - a.createdAt);
export const saveMeta = (m: BookMeta) => run('meta', 'readwrite', (s) => s.put(m, m.id));
export const saveFile = (id: string, data: ArrayBuffer) => run('files', 'readwrite', (s) => s.put(data, id));
export const loadFile = (id: string) => run<ArrayBuffer | undefined>('files', 'readonly', (s) => s.get(id));
export const saveMarks = (id: string, page: number, items: Item[]) =>
  run('marks', 'readwrite', (s) => s.put(items, `${id}:${page}`));
export const loadMarks = async (id: string, page: number) =>
  (await run<Item[] | undefined>('marks', 'readonly', (s) => s.get(`${id}:${page}`))) || [];

export async function removeBook(id: string) {
  await run('meta', 'readwrite', (s) => s.delete(id));
  await run('files', 'readwrite', (s) => s.delete(id));
  await run('marks', 'readwrite', (s) => s.delete(IDBKeyRange.bound(`${id}:`, `${id}:\uffff`)));
}
