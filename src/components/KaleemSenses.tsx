/** صف الحواس على الجوال كما رسمته لمى: رسمة واحدة تتمدد بعرض الشريط فتبقى النسب كما هي */
import React from 'react';
import type { ReadOpts } from '../utils/readOpts';
import * as art from './kaleemSensesArt';

const Hit: React.FC<{ x: number; w: number; label: string; checked?: boolean; onClick: () => void; children: React.ReactNode }> = ({ x, w, label, checked, onClick, children }) => (
  <g role={checked === undefined ? 'button' : 'checkbox'} aria-checked={checked} aria-label={label} tabIndex={0} onClick={onClick}
    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }} style={{ cursor: 'pointer' }}>
    <title>{label}</title>
    <rect x={x} y={0} width={w} height={297} fill="transparent" />
    {children}
  </g>
);

/** أين تقع علامة الصح تحت كل أيقونة، نسبةً إلى موضعها الأصلي تحت العين البيضاء */
const Check: React.FC<{ dx: number; dy?: number }> = ({ dx, dy = 0 }) => <path d={art.check} transform={`translate(${dx} ${dy})`} fill="#00B050" />;
const INK = '#1A1917', GREY = '#55524D';

export const KaleemSenses: React.FC<{ opts: ReadOpts; onToggle: (key: keyof ReadOpts) => void; onHelp: () => void; onFollow: () => void; onTest: () => void }> = ({ opts, onToggle, onHelp, onFollow, onTest }) => (
  <svg viewBox="0 0 1590 297" className="kaleem-senses" style={{ display: 'block', width: '100%', height: 'auto' }} fillRule="evenodd">
    <Hit x={1530} w={60} label="نتيجة الاختيارات" onClick={onHelp}><path d={art.bang} fill="#A04040" /></Hit>
    <Hit x={1370} w={160} label="استماع" checked={opts.listen} onClick={() => onToggle('listen')}>
      <path d={art.ear} fill={INK} />{opts.listen && <Check dx={423} dy={5} />}
    </Hit>
    <Hit x={1160} w={210} label="صوتي" checked={opts.mic} onClick={() => onToggle('mic')}>
      <path d={art.mouth} fill={INK} />{opts.mic && <Check dx={224} />}
    </Hit>
    <Hit x={916} w={236} label="ض ملوّنة" checked={opts.ink} onClick={() => onToggle('ink')}>
      <circle cx={1033} cy={153} r={38} fill="#FFFFFF" />
      <path d={art.inkEye} fill={INK} /><path d={art.inkDad} fill="#0000FF" />{opts.ink && <Check dx={0} />}
    </Hit>
    <Hit x={668} w={248} label="ض بخلفية ملوّنة" checked={opts.mark} onClick={() => onToggle('mark')}>
      <circle cx={797} cy={150} r={38} fill="#FFFFFF" />
      <path d={art.markBlue} fill="#0000FF" /><path d={art.markEye} fill={INK} />{opts.mark && <Check dx={-236} />}
    </Hit>
    <Hit x={340} w={310} label="المتابعة" onClick={onFollow}><path d={art.follow} fill={GREY} /></Hit>
    <Hit x={60} w={270} label="الاختبارات" onClick={onTest}><path d={art.test} fill={GREY} /></Hit>
  </svg>
);
