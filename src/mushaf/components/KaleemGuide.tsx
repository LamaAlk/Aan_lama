import React from 'react';
import { createPortal } from 'react-dom';
import { AlarmClock, CalendarClock, FileText, Headphones, Mic, RotateCcw, UserCheck } from 'lucide-react';
import { TESTS } from '../../components/TestIcons';
import { EarIcon, EyeIcon, MouthIcon } from '../../components/SenseIcons';

/** شرح شاشة ذاكرة النطق والاختبارات: كل خيار وأيقونة */
export const KaleemGuide: React.FC<{ title: string; how: string; echo: boolean; onClose: () => void }> = ({ title, how, echo, onClose }) => {
  const i = 'w-5 h-5';
  const parts: Array<[string, Array<[React.ReactNode, string, string]>]> = [
    ['أعلى الشاشة', [
      [<EarIcon className={i} />, 'الذاكرة الصوتية', 'الاستماع إلى القارئ مع التكرار'],
      [<EyeIcon className={i} />, 'الذاكرة البصرية', 'لكل آية لونها'],
      [<MouthIcon className={i} />, 'ذاكرة النطق', 'يقرأ القارئ الآية مرة، ثم تُقرأ بعده'],
      [<span className="text-[10px]">المتابعة</span>, 'المتابعة', 'النقر على الكلمة يعرض ثلاث أدوات تشمل كل أقسام كليم، والنقر عليها مرة ثانية يرجع إلى أنماط الحفظ'],
      [<FileText className={i} />, 'التقرير', 'وقت التمرين وجلساته في كل قسم، ونتائج التلاوات'],
      [<UserCheck className={i} />, 'المشرف', 'مشرف واحد من المضافين لكل الأقسام، ويصله التقرير عند إرساله'],
      [<CalendarClock className={i} />, 'الجدول', 'موعد لتمرين مقطع محدد: السورة ومن آية إلى آية'],
      [<span className="text-[11px]">إختبار</span>, 'الاختبارات', 'النقر على الكلمة يعرض الاختبارات، والنقر عليها مرة ثانية يرجع إلى أنماط الحفظ. أربعة اختبارات، ولا يقرأ القارئ فيها إلا عند الخطأ أو التوقف'],
    ]],
    ['الاختبارات', TESTS.map(({ kind, label, icon }): [React.ReactNode, string, string] => [
      <img key={kind} src={icon} alt="" className="block w-8 h-6" />, label, {
        full: 'كل الكلمات مخفية، وتُقرأ من الحفظ',
        partial: 'كلمة ظاهرة وكلمة مخفية',
        'partial-visual': 'كلمة ظاهرة وكلمة مخفية، ولكل آية لونها',
        'full-visual': 'كل الكلمات مغطاة بلون آيتها، وأرقام الآيات ظاهرة',
      }[kind],
    ])],
    ['صف الخيارات', [
      [null, 'التهيئة', 'تسجيل صوت الخلفية، ثم تجربة القراءة لضبط الصوت. تظهر وحدها أول مرة فقط، وبعدها من كلمتها أعلى الشاشة'],
      [<b className="text-[13px]">1–6</b>, 'المقطع', 'السورة، ثم رقم أول آية وآخر آية'],
      [<Headphones className={i} />, 'القارئ', 'صوت القارئ، وأول خيار في قائمته يشغّل التصحيح الصوتي التلقائي أو يوقفه'],
      [<AlarmClock className={i} />, 'مدة الانتظار', 'السكوت المسموح قبل أن يصحح القارئ'],
    ]],
    ['أثناء التلاوة', [
      [<Mic className={i} />, 'أنا مستعد', echo ? 'بدء التمرين: الاستماع ثم القراءة' : 'بدء الاختبار'],
      [<span className="w-3 h-3 rounded-full bg-[#DC2626]" />, 'الكلمات الحمراء', 'كلمات حدث عندها توقف'],
      [<span className="w-3 h-3 rounded-full bg-[#EA580C]" />, 'الكلمات البرتقالية', 'كلمات حدث عندها تعثر'],
      [<RotateCcw className={i} />, 'إعادة', 'البدء من أول المقطع'],
    ]],
    ['تحت المصحف', [
      [null, 'أنماط الحفظ', 'كل طرق الحفظ والاختبارات وشرحها'],
    ]],
  ];
  return createPortal(
    <div dir="rtl" role="dialog" aria-modal="true" aria-label={`شرح ${title}`} onClick={onClose} className="fixed inset-0 z-[80] bg-black/45 flex items-center justify-center p-2.5">
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[440px] max-h-full flex flex-col rounded-md bg-white dark:bg-[#1B1916] text-[#1C1917] dark:text-[#F5EFE2] text-right">
        <div className="min-h-0 overflow-y-auto p-4 space-y-3">
          <div>
            <h2 className="text-base font-bold leading-7">{title}</h2>
            <p className="text-sm leading-6">{how}</p>
          </div>
          {parts.map(([name, rows]) => (
            <section key={name}>
              <h3 className="text-[13px] font-bold leading-7 text-[#2F6F6A] dark:text-[#8FC7BF]">{name}</h3>
              {rows.map(([icon, label, text]) => (
                <div key={label} className="flex items-start gap-2.5 py-1">
                  {icon && <span className="shrink-0 w-8 h-6 flex items-center justify-center">{icon}</span>}
                  <p className="min-w-0 text-[13px] leading-6"><b>{label}:</b> {text}</p>
                </div>
              ))}
            </section>
          ))}
        </div>
        <button type="button" onClick={onClose} className="shrink-0 m-3 mt-0 h-11 rounded-md bg-[#2F6F6A] text-white text-sm font-semibold cursor-pointer">إغلاق</button>
      </div>
    </div>,
    document.body,
  );
};
