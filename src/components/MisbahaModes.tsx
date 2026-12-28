/** اختيارات المسبحة في الشريط العلوي (الجانبي على الشاشات الكبيرة): (دائرة | شجرة) و(النقر | الصوت)، أيقونات فقط */
import React from 'react';
import { Circle, Mic, Pointer, TreeDeciduous } from 'lucide-react';

type Choice = [name: string, on: boolean, icon: React.ReactNode, pick: () => void];

const Pair: React.FC<{ label: string; choices: [Choice, Choice] }> = ({ label, choices }) => (
  <div role="radiogroup" aria-label={label} className="shrink-0 flex flex-col max-md:flex-row items-center gap-0.5">
    {choices.map(([name, on, icon, pick]) => (
      <button key={name} type="button" role="radio" aria-checked={on} aria-label={name} title={name} onClick={pick}
        className={`w-7 h-7 max-md:w-6 max-md:h-8 rounded-md flex items-center justify-center cursor-pointer text-[#1A1917] ${on ? 'md:!bg-[#1A1917] md:!text-white' : 'opacity-35'}`}>{icon}</button>
    ))}
  </div>
);

export const MisbahaModes: React.FC<{ voice: boolean; onVoice: (on: boolean) => void; tree: boolean; onTree: (on: boolean) => void }> = ({ voice, onVoice, tree, onTree }) => (
  <>
    <Pair label="نمط السبحة" choices={[
      ['دائرة', !tree, <Circle className="w-[18px] h-[18px]" />, () => onTree(false)],
      ['شجرة', tree, <TreeDeciduous className="w-[18px] h-[18px]" />, () => onTree(true)],
    ]} />
    <span aria-hidden="true" className="rail-fixed-line" />
    <Pair label="طريقة العد" choices={[
      ['العد بالنقر', !voice, <Pointer className="w-[18px] h-[18px]" />, () => onVoice(false)],
      ['العد بالصوت', voice, <Mic className="w-[18px] h-[18px]" />, () => onVoice(true)],
    ]} />
  </>
);
