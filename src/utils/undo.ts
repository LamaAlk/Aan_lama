/** «تراجع»: the app keeps the last changes so the undo button (or Ctrl/⌘+Z) can take them back. */
export const UNDO_EVENT = 'raqim:undo';
export const UNDO_STATE_EVENT = 'raqim:undo-state';
export const requestUndo = () => window.dispatchEvent(new Event(UNDO_EVENT));
export type UndoStateDetail = { canUndo: boolean };
/** آخر حالة، ليعرفها زر «تراجع» حين يُنشأ بعد الإعلان عنها (داخل بطاقة البروفايل) */
let undoable = false;
if (typeof window !== 'undefined') window.addEventListener(UNDO_STATE_EVENT, (e) => { undoable = Boolean((e as CustomEvent<UndoStateDetail>).detail?.canUndo); });
export const canUndoNow = () => undoable;
