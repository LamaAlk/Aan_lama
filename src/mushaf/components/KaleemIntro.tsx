/** مقدمة كليم: أنماط الحفظ بالحواس (من جدول لمى «أنماط الحفظ»). النمط الجاهز يفتح قسمه بالنقر. */
import React, { useState } from 'react';
import { EarIcon, EyeIcon, MouthIcon, TouchIcon } from '../../components/SenseIcons';

export const INTRO_KEY = 'kaleem_intro_v1';
export type IntroTarget = 'memory' | 'touch' | 'recitation' | 'visual-listen' | 'visual-voice' | 'visual-swipe' | 'test:full' | 'test:partial' | 'test:partial-visual' | 'test:full-visual';

const SENSE = {
  ear: { Icon: EarIcon, name: 'الذاكرة الصوتية' },
  eye: { Icon: EyeIcon, name: 'الذاكرة البصرية' },
  touch: { Icon: TouchIcon, name: 'الذاكرة التفاعلية' },
  mouth: { Icon: MouthIcon, name: 'ذاكرة النطق' },
} as const;
type Sense = keyof typeof SENSE;
interface Mode { title: string; senses: Sense[]; text: string; open?: IntroTarget }

const GROUPS: Array<{ name: string; modes: Mode[] }> = [
  { name: 'حاسة واحدة', modes: [
    { title: 'الذاكرة الصوتية', senses: ['ear'], text: 'قارئ لكل سورة، وقارئ مختلف لكل آية، مع التكرار', open: 'memory' },
    { title: 'الذاكرة التفاعلية', senses: ['touch'], text: 'تبقى الآيات خافتة ولا تنكشف إلا بتمرير الإصبع أو النقر المباشر عليها', open: 'touch' },
    { title: 'ذاكرة النطق', senses: ['mouth'], text: 'تحويل التلاوة الصوتية المباشرة إلى نص وإظهار الكلمات تدريجياً، مع تمييز التوقف بالأحمر والتعثر بالبرتقالي وتدخل القارئ المساعد', open: 'recitation' },
  ] },
  { name: 'دمج ثنائي', modes: [
    { title: 'البصرية + الصوتية', senses: ['eye', 'ear'], text: 'تمييز الآية بألوان عالية التباين مختلفة عند قراءة استماع القارئ وهو ينطقها', open: 'visual-listen' },
    { title: 'البصرية + النطق', senses: ['eye', 'mouth'], text: 'تمييز الآية بألوان عالية التباين مختلفة عند قراءتك لها مع رصد التوقف بالأحمر والتعثر بالبرتقالي وتدخل القارئ المساعد', open: 'visual-voice' },
    { title: 'البصرية + التفاعلية', senses: ['eye', 'touch'], text: 'التمييز عند تمرير إصبعك للآيات بألوان مميزة عالية التباين', open: 'visual-swipe' },
    { title: 'الصوتية + النطق', senses: ['ear', 'mouth'], text: 'يتلو القارئ مرة واحدة ثم يكرر المستخدم من ورائه مع رصد الأحمر والبرتقالي وتدخل القارئ المساعد', open: 'recitation' },
  ] },
  { name: 'دمج ثلاثي', modes: [
    { title: 'البصرية + الصوتية + النطق', senses: ['eye', 'ear', 'mouth'], text: 'نهج من التمييز اللوني للآية وقراءة صوت القارئ لها ثم ترديدها بصوتك' },
  ] },
  { name: 'دمج رباعي', modes: [
    { title: 'إدخال ثم تلاوة', senses: ['ear', 'eye', 'touch', 'mouth'], text: 'انتقال مباشر من الكشف والاستماع إلى التلاوة المباشرة مع رصد الأحمر والبرتقالي وتدخل القارئ المساعد' },
    { title: 'ترديد متتابع', senses: ['ear', 'eye', 'touch', 'mouth'], text: 'تنكشف الآية الخافتة باللمس بلونها، فيتلوها القارئ مرة واحدة ثم يكرر المستخدم من ورائه مع رصد الأحمر والبرتقالي وتدخل القارئ المساعد' },
  ] },
];

/** جدول الاختبارات: لا يقرأ القارئ إلا عند الخطأ */
const TESTS: typeof GROUPS = [
  { name: 'حاسة واحدة', modes: [
    { title: 'إخفاء كامل', senses: ['mouth'], text: 'تُخفى جميع كلمات الآيات دون تلوين الآيات، ويسمّع المستخدم النص كاملاً بصوته مع رصد التوقف بالأحمر والتعثر بالبرتقالي وتدخل القارئ المساعد', open: 'test:full' },
    { title: 'إخفاء جزئي', senses: ['mouth'], text: 'تظهر بعض كلمات الآيات وتُخفى بقية الكلمات دون تلوين الآيات، ويكمل المستخدم المواضع المخفية بصوته', open: 'test:partial' },
  ] },
  { name: 'حاستان', modes: [
    { title: 'إخفاء جزئي بصري', senses: ['eye', 'mouth'], text: 'تبقى الآيات ملوّنة بلون مستقل عالي التباين لكل آية، وتظهر بعض الكلمات بينما تُغطّى بقيتها بكتل بنفس لون الآية، ويكمل المستخدم المواضع المخفية بصوته', open: 'test:partial-visual' },
    { title: 'إخفاء كامل بصري', senses: ['eye', 'mouth'], text: 'تُغطّى جميع كلمات الآيات بكتل بنفس لون كل آية مع بقاء أرقام الآيات ظاهرة فقط، ويسمّع المستخدم الآيات كاملة بصوته', open: 'test:full-visual' },
  ] },
];
const TABLES = [{ name: 'أنماط الحفظ', groups: GROUPS }, { name: 'الاختبارات', groups: TESTS }];

export const KaleemIntro: React.FC<{ onClose: () => void; onOpen: (t: IntroTarget) => void }> = ({ onClose, onOpen }) => {
  const [table, setTable] = useState(0);
  return (
  <div dir="rtl" role="dialog" aria-modal="true" aria-label="مقدمة كليم" className="fixed inset-0 z-[60] bg-[#F1F1F1] dark:bg-[#11100D] text-[#1C1917] dark:text-[#F5EFE2] flex flex-col md:pt-[46px]">
    <header className="shrink-0 px-3 pt-2.5 pb-1.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
      <div role="tablist" aria-label="جداول كليم" className="flex gap-1.5">
        {TABLES.map((t, i) => (
          <button key={t.name} type="button" role="tab" aria-selected={table === i} onClick={() => setTable(i)}
            className={`h-9 px-5 rounded-md text-sm font-bold cursor-pointer ${table === i ? 'bg-[#2F6F6A] text-white' : 'bg-white dark:bg-[#1B1916]'}`}>{t.name}</button>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-[11px] text-[#5F6562] dark:text-[#A39A8B]">
        {(Object.keys(SENSE) as Sense[]).map((s) => {
          const { Icon, name } = SENSE[s];
          return <span key={s} className="inline-flex items-center gap-1"><Icon className="w-4 h-4 text-[#2F6F6A] dark:text-[#8FC7BF]" />{name}</span>;
        })}
      </div>
    </header>
    <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-2">
      <div className="min-h-full max-w-[1100px] mx-auto flex flex-col justify-center gap-1.5">
        {TABLES[table].groups.map((g) => (
          <section key={g.name}>
            <h3 className="px-1 pb-1 text-[12px] font-bold text-[#2F6F6A] dark:text-[#8FC7BF]">{g.name}</h3>
            <div className="flex flex-col md:flex-row gap-1.5 md:gap-2.5">
              {g.modes.map((m) => (
                <button key={m.title} type="button" disabled={!m.open} onClick={() => m.open && onOpen(m.open)}
                  className={`md:flex-1 min-w-0 rounded-md bg-white dark:bg-[#1B1916] px-3 py-2 md:p-2.5 text-right flex md:flex-col items-start gap-3 md:gap-1 ${m.open ? 'cursor-pointer' : 'cursor-default'}`}>
                  <span className={`shrink-0 text-[#2F6F6A] dark:text-[#8FC7BF] md:w-auto md:flex ${m.senses.length > 1 ? 'grid grid-cols-2 w-[46px]' : 'grid w-[46px] place-items-center'} gap-1`}>
                    {m.senses.map((s) => { const { Icon } = SENSE[s]; return <Icon key={s} className="w-5 h-5 md:w-6 md:h-6" />; })}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[13px] font-bold">{m.title}
                      {!m.open && <span className="rounded bg-[#F1F1F1] dark:bg-[#23201B] px-1.5 text-[10px] font-semibold text-[#767B78]">قريبًا</span>}
                    </span>
                    <span className="block text-[11px] md:text-[12px] leading-[17px] md:leading-[18px] text-[#5F6562] dark:text-[#A39A8B]">{m.text}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
    <div className="shrink-0 p-2 pt-0 flex justify-center">
      <button type="button" onClick={onClose} className="w-full max-w-[340px] h-11 rounded-md bg-[#2F6F6A] text-white text-sm font-semibold cursor-pointer">بدء</button>
    </div>
  </div>
  );
};
