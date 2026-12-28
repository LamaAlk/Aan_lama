import React from 'react';

/** زر نسخة التصوير: يبدأ حركة القراءة ويوقفها */
export const DemoVoiceButton: React.FC<{ on: boolean; onToggle: () => void }> = ({ on, onToggle }) => (
  <button type="button" aria-pressed={on} onClick={onToggle}
    className="shrink-0 h-9 w-[78px] rounded-full bg-[#15803D] text-white text-[11.5px] font-bold whitespace-nowrap inline-flex items-center justify-center gap-1.5 cursor-pointer">
    {on ? (
      <>
        <span aria-hidden="true" className="flex items-center gap-[2px] h-4">
          {[0, 1, 2, 3].map((i) => <i key={i} className="demo-bar" style={{ animationDelay: `${i * -0.23}s` }} />)}
        </span>
        إيقاف
      </>
    ) : 'ابدأ بصوتي'}
  </button>
);
