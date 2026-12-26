/**
 * «التحصين ١»: البطاقة التي تأتي لكل مستخدم في «محفوظ». كل مستخدم يأخذ نسخته، وتعديله لا يغيّر الأصل.
 * نص الآيات لا يُكتب هنا: يُملأ من المصحف نفسه (انظر flowVerify)، ومعه تلاوة القراء.
 */
import type { AyahFlowItem, AyahFlowNode, AyahFlowState } from '../types';
import { AZKAR_SABAH_NODE_ID } from './azkarSabah';

export const TAHSIN_NODE_ID = 'flow_tahsin_1';
/** البطاقات الجاهزة السابقة: تُزال مرة واحدة. ما صنعه المستخدم بنفسه يبقى */
const OLD_BUILT_IN = ['flow_grp_1', 'flow_grp_2', 'flow_hisn', AZKAR_SABAH_NODE_ID];
export const CARDS_VERSION = 1;

const verse = (id: string, surahNumber: number, surahName: string, from: number, to: number, repetitions: number): AyahFlowItem => ({
  id: `tahsin_${id}`,
  kind: 'ayah',
  surahNumber,
  surahName,
  ayahNumber: from,
  ...(to !== from ? { ayahEnd: to } : {}),
  text: '',
  repetitions,
});

const dua = (n: number, text: string, label: string): AyahFlowItem => ({
  id: `tahsin_dua_${n}`,
  kind: 'dua',
  surahNumber: 0,
  surahName: 'دعاء',
  ayahNumber: 0,
  text,
  repetitions: 1,
  refs: [{ label, query: text.slice(0, 40) }],
});

export const tahsinNode = (x = 80, y = 44): AyahFlowNode => ({
  id: TAHSIN_NODE_ID,
  kind: 'group',
  parentId: null,
  title: 'التحصين ١',
  x,
  y,
  items: [
    verse('baqarah_1_5', 2, 'البقرة', 1, 5, 1),
    verse('kursi', 2, 'البقرة', 255, 255, 1),
    verse('baqarah_284_286', 2, 'البقرة', 284, 286, 1),
    verse('falaq', 113, 'الفلق', 1, 5, 3),
    verse('nas', 114, 'الناس', 1, 6, 3),
    verse('ikhlas', 112, 'الإخلاص', 1, 4, 3),
    verse('fatiha', 1, 'الفاتحة', 1, 7, 7),
    dua(1, 'باسم الله ارقي نفسي، من كل شيء يؤذيني، من شر كل نفس او عين حاسد، الله يشفيني، باسم الله ارقي نفسي', 'صحيح مسلم (٢١٨٦)'),
    dua(2, 'باسم الله يبريني، ومن كل داء يشفيني، ومن شر حاسد اذا حسد، وشر كل ذي عين', 'صحيح مسلم (٢١٨٥)'),
    dua(3, 'اذهب الباس رب الناس، واشفني انت الشافي، لا شفاء الا شفاؤك، شفاء لا يغادر سقما', 'صحيح البخاري ومسلم'),
    dua(4, 'اعوذ بكلمات الله التامات التي لا يجاوزهن بر ولا فاجر، من شر ما خلق وذرا وبرا، ومن شر ما ينزل من السماء، ومن شر ما يعرج فيها، ومن شر ما ذرا في الارض، ومن شر ما يخرج منها، ومن شر فتن الليل والنهار، ومن شر كل طارق الا طارقا يطرق بخير يا رحمن', 'مسند أحمد (١٥٤٦٠)'),
    dua(5, 'اعوذ بكلمات الله التامة، من كل شيطان وهامة، ومن كل عين لامة', 'صحيح البخاري (٣٣٧١)'),
  ],
});

/** مرة واحدة: تزول البطاقات الجاهزة القديمة وتأتي «التحصين ١». فإن حذفها المستخدم بعدها لا تعود */
export function renewCards(flow: AyahFlowState): AyahFlowState {
  if ((flow.cardsVersion ?? 0) >= CARDS_VERSION) return flow;
  const kept = flow.nodes
    .filter((n) => !OLD_BUILT_IN.includes(n.id))
    .map((n) => (n.parentId && OLD_BUILT_IN.includes(n.parentId) ? { ...n, parentId: null } : n));
  return { ...flow, cardsVersion: CARDS_VERSION, nodes: [tahsinNode(), ...kept] };
}

// ── مشاركة بطاقة منشورًا، وإضافتها عند من يزور البروفايل ──

export const CARD_POST = 'card:';

/** بيانات البطاقة داخل المنشور: الآيات بأرقامها فقط */
export const packCard = (node: AyahFlowNode) =>
  JSON.stringify(node.items.filter((it) => it.kind !== 'note').map((it) =>
    it.kind === 'dua'
      ? { d: it.text, r: it.repetitions, f: it.refs }
      : { s: it.surahNumber, n: it.surahName, a: it.ayahNumber, e: it.ayahEnd, r: it.repetitions }));

export function unpackCard(data: string | undefined, id: string): AyahFlowItem[] {
  try {
    const rows = JSON.parse(data || '[]');
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, 200).map((it: any, i: number): AyahFlowItem => {
      const repetitions = Math.min(99, Math.max(1, Number(it.r) || 1));
      return typeof it.d === 'string'
        ? { id: `${id}_${i}`, kind: 'dua', surahNumber: 0, surahName: 'دعاء', ayahNumber: 0, text: it.d, repetitions, refs: Array.isArray(it.f) ? it.f : undefined }
        : { id: `${id}_${i}`, kind: 'ayah', surahNumber: Number(it.s), surahName: String(it.n || ''), ayahNumber: Number(it.a), ayahEnd: it.e ? Number(it.e) : undefined, text: '', repetitions };
    }).filter((it) => it.kind === 'dua' || (it.surahNumber >= 1 && it.surahNumber <= 114 && it.ayahNumber >= 1));
  } catch {
    return [];
  }
}

/** نص المنشور المقروء */
export const cardText = (node: AyahFlowNode) =>
  node.items.filter((it) => it.kind !== 'note').map((it) => {
    const times = it.repetitions > 1 ? ` ×${it.repetitions}` : '';
    if (it.kind === 'dua') return `${it.text}${times}${it.refs?.length ? `\n[${it.refs.map((r) => r.label).join('، ')}]` : ''}`;
    return `﴿ سورة ${it.surahName} ${it.ayahNumber}${it.ayahEnd ? `–${it.ayahEnd}` : ''} ﴾${times}`;
  }).join('\n\n');
