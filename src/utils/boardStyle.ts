/** How she dressed the wall board (from the element dial's «الصبورة» tab): colour, picture, picture size, board size. */
import { useEffect, useState } from 'react';

export interface BoardStyle {
  hex?: string;
  url?: string;
  /** size of the felt/picture texture, % of the default 1100px */
  scalePct: number;
  /** size of the whole board, % of the biggest 6:4 board that fits the wall */
  sizePct: number;
  /** her own size in px (wins over sizePct); the lock keeps the 6:4 ratio between the two */
  wPx?: number;
  hPx?: number;
  lock: boolean;
  marginTop?: number;
  marginBottom?: number;
  /** Horizontal margins in percent of wall width. */
  marginLeft?: number;
  marginRight?: number;
}
const KEY = 'RAQIM_BOARD_STYLE_V1';
const EVT = 'raqim:board-style';
const DEFAULT: BoardStyle = { scalePct: 100, sizePct: 100, lock: true, marginTop: 10, marginBottom: 10, marginLeft: 10, marginRight: 10 };

// read once per change: the saved style can carry a picture, and parsing it on every draw made the board sluggish
let memoRaw: string | null | undefined;
let memoVal: BoardStyle = DEFAULT;
export const getBoardStyle = (): BoardStyle => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== memoRaw) {
      memoRaw = raw;
      const saved=JSON.parse(raw || '{}') as Partial<BoardStyle> & {equalMarginsV2?:boolean;percentMarginsV3?:boolean};
      const m=saved.marginBottom??10;
      memoVal = { ...DEFAULT, ...saved, ...(!saved.equalMarginsV2?{marginTop:m,marginBottom:m}:{}), ...(!saved.percentMarginsV3?{marginLeft:10,marginRight:10}:{}) };
    }
    return memoVal;
  } catch {
    return DEFAULT;
  }
};
export const setBoardStyle = (patch: Partial<BoardStyle>) => {
  const next = { ...getBoardStyle(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify({...next,equalMarginsV2:true,percentMarginsV3:true}));
  } catch {
    /* storage may be full or blocked */
  }
  window.dispatchEvent(new CustomEvent(EVT));
};
export const useBoardStyle = (): BoardStyle => {
  const [s, set] = useState<BoardStyle>(getBoardStyle);
  useEffect(() => {
    const f = () => set(getBoardStyle());
    window.addEventListener(EVT, f);
    return () => window.removeEventListener(EVT, f);
  }, []);
  return s;
};
