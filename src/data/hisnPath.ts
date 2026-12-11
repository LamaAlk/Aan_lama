/**
 * «التحصين»: a ready path in Ayah Flow, in this order:
 *   الفاتحة ×7 · أول خمس آيات من البقرة ×1 · آية الكرسي ×7 · خواتيم البقرة (٢٨٤–٢٨٦) ×1 ·
 *   الإخلاص ×3 · الناس ×3 · الفلق ×3 · ثم دعاء الرقية مكتوبًا ×7.
 * The verses' words are never typed here: they are left empty and filled from the mushaf itself (see flowVerify),
 * so what is recited and read is exactly the Quran's text, with its reciters.
 */
import type { AyahFlowItem, AyahFlowNode } from '../types';
import { KNOWN_DUAS } from '../utils/flowVerify';

export const HISN_NODE_ID = 'flow_hisn';

const verse = (id: string, surahNumber: number, surahName: string, from: number, to: number, repetitions: number): AyahFlowItem => ({
  id: `hisn_${id}`,
  kind: 'ayah',
  surahNumber,
  surahName,
  ayahNumber: from,
  ...(to !== from ? { ayahEnd: to } : {}),
  text: '',
  repetitions,
});

const RUQYA = KNOWN_DUAS[0];

export const hisnItems = (): AyahFlowItem[] => [
  verse('fatiha', 1, 'الفاتحة', 1, 7, 7),
  verse('baqarah_1_5', 2, 'البقرة', 1, 5, 1),
  verse('kursi', 2, 'البقرة', 255, 255, 7),
  verse('baqarah_284_286', 2, 'البقرة', 284, 286, 1),
  verse('ikhlas', 112, 'الإخلاص', 1, 4, 3),
  verse('nas', 114, 'الناس', 1, 6, 3),
  verse('falaq', 113, 'الفلق', 1, 5, 3),
  {
    id: 'hisn_ruqya',
    kind: 'dua',
    surahNumber: 0,
    surahName: 'دعاء',
    ayahNumber: 0,
    text: RUQYA.text,
    repetitions: 7,
    refs: RUQYA.refs,
  },
];

export const createHisnNode = (x: number, y: number): AyahFlowNode => ({
  id: HISN_NODE_ID,
  kind: 'group',
  parentId: null,
  title: 'التحصين',
  x,
  y,
  items: hisnItems(),
});

/** Added once by itself; after that it comes back only from the «التحصين» button. */
const SEEDED_KEY = 'RAQIM_HISN_SEEDED_V1';
export const hisnSeeded = () => {
  try {
    return localStorage.getItem(SEEDED_KEY) === '1';
  } catch {
    return true;
  }
};
export const markHisnSeeded = () => {
  try {
    localStorage.setItem(SEEDED_KEY, '1');
  } catch {
    /* storage blocked */
  }
};
