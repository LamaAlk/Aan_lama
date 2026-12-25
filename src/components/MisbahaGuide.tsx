import React from 'react';
import { createPortal } from 'react-dom';
import { Bookmark, ChevronsUpDown, Mic, Plus, RotateCcw, X } from 'lucide-react';
import leafStages from '../assets/leaf-stages.jpg';

const ar = (n: number) => n.toLocaleString('ar-SA');

/** شرح المسبحة: عدد الأوراق، والقائمة وإضافاتها، والعدد والصوت */
export const MisbahaGuide: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const icon = 'inline-block w-4 h-4 align-[-3px] mx-0.5';
  const rows: Array<[string, React.ReactNode]> = [
    ['المجموعات', <>النقر على «الأذكار» يفتح القائمة أو يطويها كلها. <Plus className={icon} />بجانب «الأذكار» لإضافة مجموعة، و<Plus className={icon} />بجانب كل مجموعة لإضافة ذكر داخلها. رمز <ChevronsUpDown className={icon} />يفتح الكل أو يطويه.</>],
    ['العدد', <>الخانة بجانب اسم الذكر تحدد عدد التكرار. الضغط على الدائرة يزيد تسبيحة.</>],
    ['التصفير', <><RotateCcw className={icon} />يعيد عدّاد الدائرة إلى الصفر، وتبقى الشجرة كما هي. لكل ذكر شجرته.</>],
    ['الحفظ', <><Bookmark className={icon} />في الشريط العلوي يضيف الذكر الحالي إلى «المحفوظات» لإكماله لاحقًا.</>],
    ['التسبيح بالصوت', <><Mic className={icon} />بجانب الدائرة: تسجيل صوت الخلفية دقيقة، ثم مطابقة النطق مع النص، ثم العد بالصوت.</>],
  ];
  return createPortal(
    <div dir="rtl" role="dialog" aria-modal="true" aria-label="شرح المسبحة" onClick={onClose} className="fixed inset-0 z-[70] bg-black/45 flex items-center justify-center p-2.5">
      <div onClick={(e) => e.stopPropagation()} className="relative w-full max-w-[460px] max-h-full overflow-y-auto rounded-md bg-white dark:bg-[#1B1916] text-[#1A1917] dark:text-[#F3EFE7] p-4 space-y-3 text-right">
        <button type="button" onClick={onClose} aria-label="إغلاق" title="إغلاق" className="absolute top-2 left-2 w-10 h-10 rounded-md flex items-center justify-center cursor-pointer"><X className="w-5 h-5" /></button>
        <h2 className="text-lg font-bold leading-8">الشجرة تكبر بالتسبيح</h2>
        <p className="text-sm leading-6">كل ضغطة تضيف مئة ورقة على الأقل، ومع الورق يمتد الظل. كل شجرة فيها عشرة أضعاف أوراق التي قبلها.</p>
        <div dir="ltr">
          <img src={leafStages} alt="أربع أشجار تزداد أوراقها من مئة إلى مئة ألف" className="block w-full rounded-md" />
          <div className="grid grid-cols-[17fr_23fr_28fr_32fr] pt-1.5 text-center tabular-nums">
            {[1, 10, 100, 1000].map((n) => (
              <div key={n} dir="rtl">
                <b className="block text-base leading-6">{ar(n)}</b>
                <span className="block text-xs leading-4">{ar(n * 100)} ورقة</span>
              </div>
            ))}
          </div>
        </div>
        <p className="text-sm leading-6">بعد {ar(100000)} ورقة تبدأ الثمار، حتى تكتمل {ar(90)} ثمرة.</p>
        <dl className="space-y-2">
          {rows.map(([name, text]) => (
            <div key={name}><dt className="text-sm font-bold leading-6">{name}</dt><dd className="text-sm leading-6">{text}</dd></div>
          ))}
        </dl>
      </div>
    </div>,
    document.body,
  );
};
