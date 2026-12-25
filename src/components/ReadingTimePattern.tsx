/* مؤشر تتبع سلوك النمط الزمني للقراءة — من ملف لمى، بترتيب صورتها. النقاط هي نقاط المثال. */
import React, { useState } from 'react';

export const PATTERN_W = 832, PATTERN_H = 915;
const CX = 478, CY = 508, R = 270, MAX_MIN = 90;
/* الدائرة مكبّرة حول مركز جديد */
const K = 325 / R, NX = 545, NY = 508;

/* ألوان RGB و CMY الصريحة، والبرتقالي لليوم السابع */
const DAYS = [
  ['الأحد', '#0000FF'], ['الإثنين', '#FF0000'], ['الثلاثاء', '#00FF00'], ['الأربعاء', '#FF8000'],
  ['الخميس', '#FFFF00'], ['الجمعة', '#FF00FF'], ['السبت', '#00FFFF'],
];

/* [اليوم، الساعة، الدقائق، الملاحظة] */
export const SESSIONS: [number, number, number, string][] = [
  [0, 0.25, 45, 'وقت الوتر - قراءة سورة البقرة'], [1, 0.75, 42, 'قيام الليل والوتر'],
  [2, 1.5, 45, 'وقت الوتر - قراءة سورة البقرة'], [3, 2.0, 35, 'تلاوة هادئة في الثلث الأخير'],
  [4, 2.5, 50, 'وقت الوتر - قراءة مطولة'], [5, 1.0, 45, 'ليلة الجمعة - سورة البقرة'],
  [6, 2.25, 12, 'أذكار وتلاوة سريعة قبل النوم'], [0, 1.75, 10, 'قراءة قصيرة قبل الفجر'],
  [5, 10.0, 30, 'يوم إجازة - غالباً سورة الكهف'],
  [0, 16.25, 45, 'بعد العصر - قراءة سورة البقرة'], [1, 16.75, 30, 'ورد العصر اليومي'],
  [2, 17.0, 45, 'قبل المغرب - سورة البقرة'], [3, 17.5, 48, 'وقت العصر والمغرب'],
  [4, 16.5, 25, 'قراءة متفرقة بعد العصر'], [5, 17.25, 40, 'ساعة استجابة يوم الجمعة'],
  [6, 17.75, 45, 'بعد العصر - قراءة سورة البقرة'],
  [1, 12.5, 14, 'قراءة سريعة بعد الظهر'], [3, 20.5, 15, 'ورد بعد العشاء'],
  [4, 6.5, 20, 'قراءة خفيفة بعد الفجر'], [6, 21.0, 30, 'تلاوة مسائية'],
];

const STARS = [[360,597,4],[479,570,4],[566,592,5],[614,563,3],[672,657,5],[283,657,5],[342,709,3],[614,709,3],[462,566,1.5],[492,573,1.5],[456,586,2],[487,594,2],[461,609,1.5],[398,619,1.5],[392,640,2],[548,632,1.5],[605,668,1],[565,653,1]];

const point = (hour: number, radius: number) => {
  const a = (((hour - 12) * 15 - 90) * Math.PI) / 180;
  return [CX + radius * Math.cos(a), CY + radius * Math.sin(a)];
};
const clock = (h: number) => {
  const hh = Math.floor(h) % 24;
  return `${hh % 12 || 12}:${String(Math.round((h % 1) * 60)).padStart(2, '0')} ${hh >= 12 ? 'م' : 'ص'}`;
};

export const ReadingTimePattern: React.FC = () => {
  const [day, setDay] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const tip = open === null ? null : SESSIONS[open];
  const [px, py] = tip ? point(tip[1], (tip[2] / MAX_MIN) * R) : [CX, CY];
  const tipAt = [NX + (px - CX) * K, NY + (py - CY) * K];
  const tipX = Math.min(965 - 250, Math.max(140, tipAt[0] - 120));
  const tipY = tipAt[1] > 320 ? tipAt[1] - 112 : tipAt[1] + 16;

  return (
    <svg viewBox={`133 40 ${PATTERN_W} ${PATTERN_H}`} className="block w-full h-full select-none" direction="ltr"
      role="img" aria-label="مؤشر تتبع سلوك النمط الزمني للقراءة" onClick={() => setOpen(null)}>
      <defs>
        <clipPath id="rtp-clip"><circle cx={CX} cy={CY} r={R} /></clipPath>
        <linearGradient id="rtp-day" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c3e0e6" /><stop offset=".3" stopColor="#d9ebee" />
          <stop offset=".5" stopColor="#f3efe8" /><stop offset=".56" stopColor="#d9cfdd" />
        </linearGradient>
        <radialGradient id="rtp-sun"><stop offset="0" stopColor="#fffdf0" /><stop offset=".25" stopColor="#fff6d8" stopOpacity=".95" /><stop offset="1" stopColor="#fff1c4" stopOpacity="0" /></radialGradient>
        <radialGradient id="rtp-dusk"><stop offset="0" stopColor="#efd08a" stopOpacity=".95" /><stop offset="1" stopColor="#efd08a" stopOpacity="0" /></radialGradient>
        <radialGradient id="rtp-night" cx=".5" cy=".2" r=".8"><stop offset="0" stopColor="#10172b" /><stop offset=".55" stopColor="#242c41" /><stop offset="1" stopColor="#555b68" /></radialGradient>
        <radialGradient id="rtp-moon" cx=".4" cy=".4" r=".7"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#cfd6dd" /></radialGradient>
        <filter id="rtp-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9" /></filter>
        <filter id="rtp-shadow" x="-30%" y="-30%" width="170%" height="170%"><feDropShadow dx="6" dy="10" stdDeviation="16" floodOpacity=".35" /></filter>
      </defs>

      <g fill="#111" direction="rtl" textAnchor="start">
        <text x="952" y="82" fontSize="32" fontWeight="600">مؤشر تتبع سلوك النمط الزمني للقراءة</text>
        <text x="952" y="113" fontSize="19">وقت الجلسة و مدة الجلسة خلال أسبوع</text>
        <text x="620" y="113" fontSize="19">كل حلقه = 15د</text>
        <text x="460" y="113" fontSize="14" fill="#999">بيانات توضيحية</text>
      </g>

      <g transform={`translate(${NX} ${NY}) scale(${K}) translate(${-CX} ${-CY})`}>
      <circle cx={CX} cy={CY} r={R} fill="#dbe9ec" filter="url(#rtp-shadow)" />
      <g clipPath="url(#rtp-clip)">
        <rect x={CX - R} y={CY - R} width={R * 2} height={R * 2} fill="url(#rtp-day)" />
        <ellipse cx={CX} cy={CY - 215} rx="120" ry="105" fill="url(#rtp-sun)" />
        <ellipse cx={CX + 250} cy={CY + 5} rx="180" ry="65" fill="url(#rtp-dusk)" />
        <path d={`M${CX - R - 30} ${CY + 40}Q${CX} ${CY - 30} ${CX + R + 30} ${CY + 40}`} fill="none" stroke="#6f93b8" strokeWidth="30" filter="url(#rtp-soft)" />
        <path d={`M${CX - R - 30} ${CY + 66}Q${CX} ${CY - 22} ${CX + R + 30} ${CY + 66}V${CY + R + 30}H${CX - R - 30}Z`} fill="url(#rtp-night)" filter="url(#rtp-soft)" />
        {STARS.map(([x, y, s]) => <path key={`${x}-${y}`} d={`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`} fill="#fff" opacity=".85" />)}
        <circle cx={CX} cy={CY + 236} r="36" fill="#fff" opacity=".35" filter="url(#rtp-soft)" />
        <circle cx={CX} cy={CY + 236} r="30" fill="url(#rtp-moon)" />
        {[[-9,-6,7],[8,5,9],[-4,12,4],[11,-11,3]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={CX + x} cy={CY + 236 + y} r={r} fill="#b9c2cc" opacity=".35" />)}
      </g>

      <g fill="none" stroke="#3b475a" strokeOpacity=".5" strokeWidth="1.1">
        {[1, 2, 3, 4, 5, 6].map((i) => <circle key={i} cx={CX} cy={CY} r={(R * i) / 6} />)}
        {Array.from({ length: 24 }, (_, h) => { const [x, y] = point(h, R); return <line key={h} x1={CX} y1={CY} x2={x} y2={y} />; })}
      </g>
      <circle cx={CX} cy={CY} r="5.5" fill="#2b3447" />

      <g fontSize="14.5" fill="#222" textAnchor="middle">
        {Array.from({ length: 24 }, (_, h) => { const [x, y] = point(h, R + 33); return <text key={h} x={x} y={y + 5}>{`${h % 12 || 12} ${h >= 12 ? 'PM' : 'AM'}`}</text>; })}
      </g>

      {SESSIONS.map(([d, hour, min], i) => {
        const [x, y] = point(hour, (min / MAX_MIN) * R);
        return (
          <circle key={i} cx={x} cy={y} r="8" fill={DAYS[d][1]} className="cursor-pointer"
            opacity={day === null || day === d ? 1 : 0.14}
            onClick={(e) => { e.stopPropagation(); setOpen(i); }} onMouseEnter={() => setOpen(i)} onMouseLeave={() => setOpen(null)} />
        );
      })}
      </g>

      {/* مقياس المدة: صغير جدًا في الزاوية */}
      <g transform="translate(925 890) scale(.36) translate(-881 -868)">
      <g stroke="#3a4252" strokeWidth="2.4" fill="none">
        <path d="M881 480V498M881 527V540M881 565V572M881 597V606M881 632V646M881 671V694M881 723V825" />
        <path d="M881 465L873 482H889Z" fill="#3a4252" stroke="none" />
        <path d="M843 515L855 513M908 513L924 515M843 535Q883 528 924 535M843 557L853 555M909 555L924 558M843 589L853 587M909 587L924 590M843 623L855 620M907 620L924 624M843 663L854 660M908 660L924 664M847 709L852 708M909 708L915 710" />
      </g>
      <g fontSize="21" fill="#111" textAnchor="middle">
        {[['1:30', 520], ['1:15', 561], ['1:00', 593], ['0:45', 627], ['0:30', 666], ['0:15', 715]].map(([t, y]) => <text key={t} x="881" y={y as number}>{t}</text>)}
        <text x="881" y="868" fontSize="32">0</text>
      </g>
      </g>

      {/* مفتاح الأيام: الضغط على يوم يعرض نقاطه فقط */}
      {DAYS.map(([name, color], d) => {
        const x = 143 + (6 - d) * (668 / 7);
        return (
          <g key={name} className="cursor-pointer" opacity={day === null || day === d ? 1 : 0.35}
            onClick={() => setDay(day === d ? null : d)}>
            <rect x={x} y="905" width={668 / 7} height="42" fill="transparent" />
            <text x={x + 668 / 7 - 8} y="926" fontSize="15" fill="#111" direction="rtl" textAnchor="start">{name}</text>
            <rect x={x} y="933" width={668 / 7} height="14" fill={color} />
          </g>
        );
      })}

      {tip && (
        <g pointerEvents="none" direction="rtl">
          <rect x={tipX} y={tipY} width="240" height="96" rx="14" fill="#fff" fillOpacity=".95" filter="url(#rtp-shadow)" />
          <text x={tipX + 224} y={tipY + 30} fontSize="17" fontWeight="700" fill="#111">{DAYS[tip[0]][0]}</text>
          <text x={tipX + 224} y={tipY + 56} fontSize="15" fill="#333">{`${clock(tip[1])} · ${tip[2]} دقيقة`}</text>
          <text x={tipX + 224} y={tipY + 80} fontSize="13.5" fill="#555">{tip[3]}</text>
        </g>
      )}
    </svg>
  );
};
