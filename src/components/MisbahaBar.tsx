/** الشريط العلوي للمسبحة: أيقونات فقط في مستطيلين بيضاويين؛ (دائرة | شجرة) و(النقر | الصوت) */
import React from 'react';
import { Circle, Mic, Pointer, TreeDeciduous } from 'lucide-react';

function Pair({ label, first, second }: { label: string; first: [string, boolean, React.ReactNode, () => void]; second: [string, boolean, React.ReactNode, () => void] }) {
  const btn = ([name, on, icon, pick]: typeof first) => (
    <button type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={pick}
      className={`w-6 h-6 flex items-center justify-center cursor-pointer active:text-[#2F6F6A] ${on ? 'text-[#2F6F6A]' : 'opacity-30'}`}>{icon}</button>
  );
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center h-8 px-3 rounded-full bg-black/5 dark:bg-white/10">
      {btn(first)}
      {/* خط بين الأيقونتين: ١٠ بكسل قبله و١٠ بعده */}
      <span aria-hidden="true" className="bg-current opacity-25" style={{ width: 1, height: 16, margin: '0 10px' }} />
      {btn(second)}
    </div>
  );
}

export const MisbahaBar: React.FC<{ voice: boolean; onVoice: (on: boolean) => void; tree: boolean; onTree: (on: boolean) => void }> = ({ voice, onVoice, tree, onTree }) => (
  <div dir="rtl" className="relative z-20 shrink-0 w-full flex items-center justify-center gap-2 px-2 pt-2.5 md:pt-[56px]">
    <Pair label="نمط التسبيح"
      first={['دائرة', !tree, <Circle key="c" className="w-5 h-5" />, () => onTree(false)]}
      second={['شجرة', tree, <TreeDeciduous key="t" className="w-5 h-5" />, () => onTree(true)]} />
    <Pair label="طريقة التسبيح"
      first={['التسبيح بالنقر', !voice, <Pointer key="p" className="w-5 h-5" />, () => onVoice(false)]}
      second={['التسبيح بالصوت', voice, <Mic key="m" className="w-5 h-5" />, () => onVoice(true)]} />
  </div>
);
