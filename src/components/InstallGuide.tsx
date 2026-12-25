import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { isInstalledApp } from '../utils/fullscreen';
import { canPromptInstall, installPlatform, markInstallGuideSeen, onInstallChange, promptInstall, type InstallPlatform } from '../utils/installApp';

/** «ثبّتي آن على الشاشة الرئيسية»: why, and how — the steps for this very device. */

const BENEFITS: Array<[string, string]> = [
  ['🖥️', 'ملء شاشة حقيقي: بدون شريط العنوان وأزرار المتصفح، فالشاشة كلها لك.'],
  ['👆', 'لمس ثابت: ما تتحرك الصفحة ولا تنسحب للتحديث أثناء الكتابة أو السحب.'],
  ['🚀', 'يفتح من أيقونته مثل أي تطبيق، أسرع، ويكمل من حيث وقفتِ.'],
  ['📴', 'يشتغل حتى بدون إنترنت، وبياناتك محفوظة على جهازك.'],
  ['↩️', 'تخرجين منه بإيماءة الجهاز المعتادة (السحب من أسفل الشاشة) مثل أي تطبيق.'],
];

const STEPS: Record<InstallPlatform, string[]> = {
  ipad: [
    'فتح آن في متصفح Safari (التثبيت على الآيباد من Safari فقط).',
    'الضغط على زر المشاركة ⬆︎ أعلى الشاشة بجانب شريط العنوان.',
    'اختيار «إضافة إلى الشاشة الرئيسية».',
    'الضغط على «إضافة»، ثم فتح آن من أيقونته على الشاشة الرئيسية.',
  ],
  iphone: [
    'فتح آن في متصفح Safari.',
    'الضغط على زر المشاركة ⬆︎ أسفل الشاشة.',
    'التمرير للأسفل واختيار «إضافة إلى الشاشة الرئيسية».',
    'الضغط على «إضافة»، ثم فتح آن من أيقونته.',
  ],
  android: [
    'فتح آن في Chrome.',
    'الضغط على القائمة ⋮ أعلى الشاشة.',
    'اختيار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',
    'الموافقة، ثم فتح آن من أيقونته.',
  ],
  'mac-safari': ['من قائمة «ملف» في Safari: اختيار «إضافة إلى Dock».', 'فتح آن من أيقونته في الـ Dock.'],
  desktop: [
    'في Chrome أو Edge: الضغط على أيقونة التثبيت ⊕ في آخر شريط العنوان.',
    'أو من القائمة ⋮ اختيار «تثبيت آن».',
    'يفتح بعدها في نافذته الخاصة بدون شرائط المتصفح.',
  ],
  other: ['من قائمة المتصفح اختيار «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».'],
};

const PLATFORM_LABEL: Record<InstallPlatform, string> = {
  ipad: 'الآيباد',
  iphone: 'الآيفون',
  android: 'أندرويد',
  'mac-safari': 'الماك',
  desktop: 'الكمبيوتر',
  other: 'جهازك',
};

export const InstallGuide: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const [platform, setPlatform] = useState<InstallPlatform>(installPlatform);
  const [, bump] = useState(0);
  useEffect(() => onInstallChange(() => bump((n) => n + 1)), []);
  if (!open || typeof document === 'undefined') return null;
  const installed = isInstalledApp();
  const close = () => {
    markInstallGuideSeen();
    onClose();
  };

  return createPortal(
    <div dir="rtl" className="fixed inset-0 z-[9000] flex items-center justify-center p-4 bg-black/45" onClick={close}>
      <div
        role="dialog"
        aria-label="تثبيت آن على الشاشة الرئيسية"
        onClick={(e) => e.stopPropagation()}
        className="w-[min(460px,100%)] max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#FAF9F6] dark:bg-[#191816] text-[#1A1917] dark:text-[#F3EFE7] shadow-2xl p-5 font-alexandria"
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <img src="./icons/icon-192.png" alt="" className="w-12 h-12 rounded-xl shadow" />
            <div>
              <h2 className="text-[15px] font-bold">ثبّتي آن على الشاشة الرئيسية</h2>
              <p className="text-[11px] opacity-70">يصير تطبيقًا كاملًا على {PLATFORM_LABEL[platform]}</p>
            </div>
          </div>
          <button type="button" onClick={close} aria-label="إغلاق" className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {installed ? (
          <p className="text-[12.5px] rounded-xl bg-[#ecfdf5] text-[#047857] px-3 py-2.5">آن مثبّت ويعمل الآن كتطبيق ✓</p>
        ) : (
          <>
            <ul className="space-y-1.5 mb-4">
              {BENEFITS.map(([icon, text]) => (
                <li key={text} className="flex gap-2 text-[12px] leading-relaxed">
                  <span aria-hidden="true">{icon}</span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>

            {canPromptInstall() ? (
              <button
                type="button"
                onClick={() => void promptInstall().then((ok) => ok && close())}
                className="w-full mb-3 py-2.5 rounded-xl bg-[#964112] text-white text-[13px] font-bold cursor-pointer"
              >
                تثبيت آن الآن
              </button>
            ) : (
              <div className="rounded-xl bg-white dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] p-3 mb-3">
                <div className="text-[12px] font-bold mb-2">الخطوات على {PLATFORM_LABEL[platform]}:</div>
                <ol className="space-y-1.5">
                  {STEPS[platform].map((s, i) => (
                    <li key={s} className="flex gap-2 text-[12px] leading-relaxed">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-[#964112] text-white text-[10.5px] flex items-center justify-center">{i + 1}</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="flex flex-wrap gap-1 mb-3">
              {(Object.keys(PLATFORM_LABEL) as InstallPlatform[])
                .filter((p) => p !== 'other')
                .map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlatform(p)}
                    className={`text-[10.5px] px-2 py-1 rounded-full border cursor-pointer ${
                      p === platform ? 'bg-[#964112] text-white border-[#964112]' : 'border-[#D6CFC5] dark:border-[#3A3631]'
                    }`}
                  >
                    {PLATFORM_LABEL[p]}
                  </button>
                ))}
            </div>
          </>
        )}

        <button type="button" onClick={close} className="w-full py-2 rounded-xl bg-black/5 dark:bg-white/10 text-[12px] cursor-pointer">
          {installed ? 'تمام' : 'لاحقاً'}
        </button>
      </div>
    </div>,
    document.body,
  );
};
