/**
 * «التحصين ١» و«ذكر ١–٣»: البطاقات التي تأتي لكل مستخدم في «محفوظ». كل مستخدم يأخذ نسخته، وتعديله لا يغيّر الأصل.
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

const refs = (text: string, labels: string[]) => labels.map((label) => ({ label, query: `${label} ${text.slice(0, 60)}` }));

const dua = (id: string, text: string, ...labels: string[]): AyahFlowItem => ({
  id,
  kind: 'dua',
  surahNumber: 0,
  surahName: 'دعاء',
  ayahNumber: 0,
  text,
  repetitions: 1,
  refs: refs(text, labels),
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
    dua('tahsin_dua_1', 'باسم الله ارقي نفسي، من كل شيء يؤذيني، من شر كل نفس او عين حاسد، الله يشفيني، باسم الله ارقي نفسي', 'صحيح مسلم (٢١٨٦)'),
    dua('tahsin_dua_2', 'باسم الله يبريني، ومن كل داء يشفيني، ومن شر حاسد اذا حسد، وشر كل ذي عين', 'صحيح مسلم (٢١٨٥)'),
    dua('tahsin_dua_3', 'اذهب الباس رب الناس، واشفني انت الشافي، لا شفاء الا شفاؤك، شفاء لا يغادر سقما', 'صحيح البخاري ومسلم'),
    dua('tahsin_dua_4', 'اعوذ بكلمات الله التامات التي لا يجاوزهن بر ولا فاجر، من شر ما خلق وذرا وبرا، ومن شر ما ينزل من السماء، ومن شر ما يعرج فيها، ومن شر ما ذرا في الارض، ومن شر ما يخرج منها، ومن شر فتن الليل والنهار، ومن شر كل طارق الا طارقا يطرق بخير يا رحمن', 'مسند أحمد (١٥٤٦٠)'),
    dua('tahsin_dua_5', 'اعوذ بكلمات الله التامة، من كل شيطان وهامة، ومن كل عين لامة', 'صحيح البخاري (٣٣٧١)'),
  ],
});

const group = (id: string, title: string, items: AyahFlowItem[]): AyahFlowNode => ({ id, kind: 'group', parentId: null, title, x: 80, y: 44, items });

/** «ذكر ١»: التوكل والتيسير والحفظ وتفريج الهم */
const dhikr1 = () => group('flow_dhikr_1', 'ذكر ١', [
  verse('musa', 20, 'طه', 25, 28, 1),
  verse('sidq', 17, 'الإسراء', 80, 80, 1),
  verse('tawakkul', 9, 'التوبة', 129, 129, 1),
  verse('sadd', 36, 'يس', 9, 9, 1),
  dua('dhikr_abduka', 'اللهم اني عبدك وابن عبدك وابن امتك، ناصيتي بيدك، ماض في حكمك، عدل في قضاؤك، اسالك بكل اسم هو لك سميت به نفسك، او علمته احدا من خلقك، او انزلته في كتابك، او استاثرت به في علم الغيب عندك، ان تجعل القران ربيع قلبي، ونور صدري، وجلاء حزني، وذهاب همي', 'مسند أحمد (٣٧١٢)', 'صحيح ابن حبان (٩٧٢)، من حديث عبد الله بن مسعود'),
  dua('dhikr_wadud', 'اللهم يا ودود، يا ذا العرش المجيد، يا فعالا لما تريد، اسالك بعزك الذي لا يرام، وملكك الذي لا يضام، وبنورك الذي ملا اركان عرشك، ان تكفيني شر هذا اللص، يا مغيث اغثني، يا مغيث اغثني، يا مغيث اغثني', 'مجابو الدعوة لابن أبي الدنيا (٦٤) — إسناده ضعيف'),
]);

/** «ذكر ٢»: تعظيم الله وتوحيده */
const dhikr2 = () => group('flow_dhikr_2', 'ذكر ٢', [
  verse('mulk', 3, 'آل عمران', 26, 27, 1),
  { ...verse('hashr', 59, 'الحشر', 21, 24, 1), refs: refs('أواخر سورة الحشر', ['فضل آخر ثلاث آيات: الترمذي (٢٩٢٢) وأحمد (٢٠٣٠٦) — إسناده ضعيف']) },
  dua('dhikr_taarr', 'لا اله الا الله وحده لا شريك له، له الملك وله الحمد، وهو على كل شيء قدير، الحمد لله، وسبحان الله، ولا اله الا الله، والله اكبر، ولا حول ولا قوة الا بالله، اللهم اغفر لي', 'صحيح البخاري (١١٥٤) — ذكر من تعار من الليل'),
]);

/** «ذكر ٣»: أدعية جامعة: الخير والهداية وحب الله */
const dhikr3 = () => group('flow_dhikr_3', 'ذكر ٣', [
  dua('dhikr_khayr', 'اللهم اني اسالك من الخير كله، عاجله واجله، ما علمت منه وما لم اعلم، واعوذ بك من الشر كله، عاجله واجله، ما علمت منه وما لم اعلم، اللهم اني اسالك من خير ما سالك عبدك ونبيك، واعوذ بك من شر ما عاذ به عبدك ونبيك، اللهم اني اسالك الجنة وما قرب اليها من قول او عمل، واعوذ بك من النار وما قرب اليها من قول او عمل، واسالك ان تجعل كل قضاء قضيته لي خيرا', 'سنن ابن ماجه (٣٨٤٦)', 'مسند أحمد (٢٥١٨٠)، من حديث عائشة'),
  dua('dhikr_ihdini', 'اللهم اهدني فيمن هديت، وعافني فيمن عافيت، وتولني فيمن توليت، وبارك لي فيما اعطيت، وقني شر ما قضيت، انك تقضي ولا يقضى عليك، وانه لا يذل من واليت، ولا يعز من عاديت، تباركت ربنا وتعاليت', 'سنن أبي داود (١٤٢٥)', 'سنن الترمذي (٤٦٤)', 'سنن النسائي (١٧٤٥)', 'سنن ابن ماجه (١١٧٨)، من حديث الحسن بن علي'),
  dua('dhikr_hubb', 'اللهم اني اسالك حبك وحب من يحبك، وحب عمل يقرب الى حبك', 'سنن الترمذي (٣٢٣٥)', 'مسند أحمد (٢٢١٦٢)، من حديث معاذ بن جبل، وصححه الألباني'),
]);

/** البطاقات الجاهزة، متجاورة */
export const readyCards = (): AyahFlowNode[] => [tahsinNode(), dhikr1(), dhikr2(), dhikr3()].map((n, i) => ({ ...n, x: 80 + i * 390 }));

/** مرة واحدة: تزول البطاقات الجاهزة القديمة وتأتي «التحصين ١». فإن حذفها المستخدم بعدها لا تعود */
export function renewCards(flow: AyahFlowState): AyahFlowState {
  if ((flow.cardsVersion ?? 0) >= CARDS_VERSION) return flow;
  const kept = flow.nodes
    .filter((n) => !OLD_BUILT_IN.includes(n.id))
    .map((n) => (n.parentId && OLD_BUILT_IN.includes(n.parentId) ? { ...n, parentId: null } : n));
  return { ...flow, cardsVersion: CARDS_VERSION, nodes: [...readyCards(), ...kept] };
}

// ── مشاركة بطاقة منشورًا، وإضافتها عند من يزور البروفايل ──

export const CARD_POST = 'card:';

/** بيانات البطاقة داخل المنشور: الآيات بأرقامها فقط */
export const packCard = (node: AyahFlowNode) =>
  JSON.stringify(node.items.filter((it) => it.kind !== 'note').map((it) =>
    it.kind === 'dua'
      ? { d: it.text, r: it.repetitions, f: it.refs }
      : { s: it.surahNumber, n: it.surahName, a: it.ayahNumber, e: it.ayahEnd, r: it.repetitions, f: it.refs }));

export function unpackCard(data: string | undefined, id: string): AyahFlowItem[] {
  try {
    const rows = JSON.parse(data || '[]');
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, 200).map((it: any, i: number): AyahFlowItem => {
      const repetitions = Math.min(99, Math.max(1, Number(it.r) || 1));
      return typeof it.d === 'string'
        ? { id: `${id}_${i}`, kind: 'dua', surahNumber: 0, surahName: 'دعاء', ayahNumber: 0, text: it.d, repetitions, refs: Array.isArray(it.f) ? it.f : undefined }
        : { id: `${id}_${i}`, kind: 'ayah', surahNumber: Number(it.s), surahName: String(it.n || ''), ayahNumber: Number(it.a), ayahEnd: it.e ? Number(it.e) : undefined, text: '', repetitions, refs: Array.isArray(it.f) ? it.f : undefined };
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
