/** فازات الورد على رفوف الذكر: لكل باب من أذكار المسبحة فازة، يكثر وردها بما قيل منه، وما لم يُقل يبقى برعمًا صغيرًا. */
import React from 'react';
import type { CustomDhikrGroup, MisbahaItem } from '../../types';
import { pressesOf, sameDhikr, withCustomGroups } from '../../data/dhikrGroups';

export interface Vase { name: string; said: number; text: string; target: number }

const plain = (t: string) => t.replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا');
/** باب الذكر المكتوب بصيغة ليست في القائمة، من أول كلماته */
const guess = (t: string): string => {
  const p = plain(t);
  if (/استغفر/.test(p)) return 'الاستغفار';
  if (/صل/.test(p) && /محمد/.test(p)) return 'الصلاة على النبي';
  if (/^\s*لا اله/.test(p)) return 'التهليل';
  if (/لا حول/.test(p)) return 'الحوقلة';
  if (/سبحان/.test(p)) return 'التسبيح';
  if (/الحمد|اكبر/.test(p)) return 'التحميد والتكبير';
  return '';
};

export function vasesOf(misbahas: MisbahaItem[] = [], custom?: CustomDhikrGroup[]): Vase[] {
  const groups = withCustomGroups(custom);
  const homes = misbahas.map((m) => groups.find((g) => g.items.some((d) => sameDhikr(d.text, m.title)))?.name ?? guess(m.title));
  return groups.filter((g) => g.items.length).map((g) => {
    const mine = misbahas.filter((_, i) => homes[i] === g.name);
    const most = [...mine].sort((a, b) => pressesOf(b) - pressesOf(a))[0];
    return {
      name: g.name,
      said: mine.reduce((n, m) => n + pressesOf(m), 0),
      text: most?.title ?? g.items[0].text,
      target: most?.goal ?? g.items[0].target,
    };
  });
}

const toAr = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const ROSES = [['#e77f97', '#c74e6b', '#f6b3c1'], ['#f0a06a', '#d97a3e', '#fbd0ac'], ['#c9a0dc', '#9a6cb4', '#e6cff0'], ['#f3efe6', '#d9cfba', '#ffffff'], ['#d8475a', '#a52a3c', '#ee8b97'], ['#f2c94c', '#d8a51d', '#fae49b']];
const POTS = ['#f4f0e8', '#8fa9a4', '#c9876a', '#5f7f9a', '#d9b9a0', '#7c8a6b'];
/** سيقان الباقة: ميلها وارتفاعها، بترتيب ظهورها */
const STEMS = [[0, 52], [-13, 45], [13, 46], [-22, 34], [22, 35], [-7, 38], [8, 36], [-16, 27], [17, 26]] as const;

const Rose: React.FC<{ x: number; y: number; r: number; c: string[] }> = ({ x, y, r, c }) => (
  <g transform={`translate(${x} ${y}) scale(${r / 8})`}>
    {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-4.4" rx="4.6" ry="4.2" fill={a % 144 ? c[0] : c[2]} transform={`rotate(${a})`} />)}
    <circle r="4.3" fill={c[0]} />
    <path d="M-2.6 0.6a2.7 2.7 0 1 1 5 -1M-1.3 0.9a1.4 1.4 0 0 0 2.6-.5" fill="none" stroke={c[1]} strokeWidth="1.1" strokeLinecap="round" />
  </g>
);

export const FlowVase: React.FC<{ vase: Vase; index: number; h: number; onOpen?: () => void; bare?: boolean }> = ({ vase, index, h, onOpen, bare }) => {
  const { said, name } = vase, c = ROSES[index % ROSES.length], pot = POTS[index % POTS.length];
  const count = said === 0 ? 0 : said < 10 ? 1 : said < 33 ? 2 : said < 100 ? 3 : said < 300 ? 5 : said < 1000 ? 7 : 9;
  // ما لم يُقل صغير كله، وما قيل يكبر حتى يملأ ارتفاع الرف
  const scale = said === 0 ? 0.52 : 0.68 + 0.32 * Math.min(1, Math.log10(1 + said) / 3);
  const label = said ? `${name}: ${toAr(said)}` : `${name}: لم يُقل بعد`;
  return (
    <button type="button" onClick={onOpen} title={`${label} — فتح في المسبحة`} aria-label={`فازة ${label}، فتح في المسبحة`}
      className="shrink-0 flex flex-col items-center justify-end cursor-pointer font-alexandria" style={{ width: 60, height: h }}>
      <svg viewBox="0 0 64 104" aria-hidden="true" style={{ height: Math.round((h - 22) * scale), transition: 'height .6s' }}>
        <g fill="none" stroke="#5f7d4e" strokeWidth="1.7" strokeLinecap="round">
          {count === 0 && <path d="M32 66C32 58 31 52 33 45" />}
          {STEMS.slice(0, count).map(([dx, up], i) => <path key={i} d={`M${32 + dx * 0.12} 68Q${32 + dx * 0.3} ${68 - up * 0.6} ${32 + dx} ${68 - up}`} />)}
        </g>
        {count === 0 ? (
          <><path d="M32 57c-6-1-8-5-8-8 5 0 8 3 8 8z" fill="#7d9c68" /><path d="M33 46c-3.4-2-3.6-6.500 0-10 3.600 3.500 3.400 8 0 10z" fill={c[0]} /><path d="M30.200 45.500c1.500 2 4.100 2 5.600 0l-1-3.200h-3.600z" fill="#6b8a58" /></>
        ) : (
          <>
            {STEMS.slice(0, count).map(([dx, up], i) => <ellipse key={i} cx={32 + dx * 0.5 + (i % 2 ? 4 : -4)} cy={68 - up * 0.45} rx="5" ry="2.300" fill={i % 2 ? '#7d9c68' : '#6b8a58'} transform={`rotate(${i % 2 ? -35 : 35} ${32 + dx * 0.5} ${68 - up * 0.45})`} />)}
            {STEMS.slice(0, count).map(([dx, up], i) => <Rose key={i} x={32 + dx} y={68 - up} r={count === 1 ? 7 : i < 3 ? 9 : 7.600} c={c} />).reverse()}
          </>
        )}
        <path d="M25 65h14c-.6 6 5.500 9 5.500 19 0 9-4.500 18-7 18h-11c-2.500 0-7-9-7-18 0-10 6.100-13 5.500-19z" fill={pot} />
        <path d="M27.500 68c0 6-5 9-5 17 0 6 2 11 3.500 14" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="2.200" strokeLinecap="round" />
        <path d="M37 65h2c-.6 6 5.500 9 5.500 19 0 9-4.500 18-7 18h-4c4-5 6-12 6-18 0-9-3-12-2.500-19z" fill="#000" opacity=".14" />
        <rect x="23.500" y="63" width="17" height="3.600" rx="1.800" fill={pot} /><rect x="23.500" y="65" width="17" height="1.600" rx=".8" fill="#000" opacity=".16" />
      </svg>
      {!bare && <span className="max-w-full rounded-[2px] px-1 bg-white/90 text-[#3B362D] text-center" style={{ fontSize: 9, lineHeight: '11px' }}>{name}</span>}
    </button>
  );
};
